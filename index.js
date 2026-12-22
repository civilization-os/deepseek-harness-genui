import { randomUUID } from 'node:crypto';
import { createReadStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stat, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, normalize, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const name = 'deepseek-genui';
export const PLUGIN_ID = '@civilization/deepseek-genui';
export const inject = {
  webServer: { optional: true },
  skills: { optional: true },
  systemPrompt: { optional: true },
  tools: { optional: true },
  connection: { optional: true },
};

const vendorRoot = fileURLToPath(new URL('./vendor/', import.meta.url));

/**
 * 兼容 pnpm/symlink/Junction 场景加载宿主可选包
 */
async function importHostPackage(pkgName) {
  try {
    return await import(pkgName);
  } catch {
    const bases = [
      join(process.cwd(), 'package.json'),
      join(homedir(), '.dsh', 'profiles', 'base', 'package.json'),
      join(homedir(), '.dsh', 'profiles', 'package.json'),
    ];
    for (const base of bases) {
      try {
        const req = createRequire(base);
        const resolved = req.resolve(pkgName);
        return await import(pathToFileURL(resolved).href);
      } catch {}
    }
    return null;
  }
}

/**
 * 在兼容 Cordis `ctx.inject(['svc'], fn)` 与测试 Mock `ctx` 的前提下安全绑定可选服务
 */
function bindOptionalService(ctx, serviceName, handler) {
  if (typeof ctx.inject === 'function') {
    ctx.inject([serviceName], (scope) => {
      if (scope?.[serviceName]) {
        handler(scope, scope[serviceName]);
      }
    });
    return;
  }
  if (ctx?.[serviceName]) {
    handler(ctx, ctx[serviceName]);
  }
}

/**
 * 当宿主未暴露 @deepseek-ai/dsh-tools 时的轻量 defineTool 兼容构造器
 */
function fallbackDefineTool(options) {
  const properties = {};
  const required = [];
  for (const [key, spec] of Object.entries(options.parameters || {})) {
    const { required: isReq, ...rest } = spec || {};
    properties[key] = rest;
    if (isReq) required.push(key);
  }
  const parameters = { type: 'object', properties, ...(required.length ? { required } : {}), additionalProperties: false };
  return {
    name: options.name,
    description: options.description,
    parameters,
    output: options.output,
    validate: (args) => ({ valid: true, value: args }),
    execute: options.execute,
  };
}

/**
 * 在不破坏字符串字面量的前提下，去除 JSON 对象/数组中的尾部多余逗号
 */
function stripTrailingCommasOutsideStrings(text) {
  let out = '';
  let inString = false;
  let escape = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (escape) {
      out += ch;
      escape = false;
      continue;
    }
    if (ch === '\\' && inString) {
      out += ch;
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      out += ch;
      continue;
    }
    if (!inString && ch === ',') {
      let j = i + 1;
      while (j < text.length && /\s/.test(text[j])) j++;
      if (text[j] === '}' || text[j] === ']') {
        continue;
      }
    }
    out += ch;
  }
  return out;
}

/**
 * 校验模型输入的 GenUI DSL 数据结构
 */
export function validateGenuiDSL(raw) {
  if (!raw) {
    return { valid: false, error: '输入内容为空', errorType: 'EMPTY_INPUT', path: 'root' };
  }
  let dsl = raw;
  if (typeof raw === 'string') {
    let text = raw.trim();
    if (text.startsWith('```')) {
      text = text.replace(/^```[a-zA-Z0-9_-]*\r?\n/, '').replace(/\r?\n```\s*$/, '').trim();
    }
    text = stripTrailingCommasOutsideStrings(text);
    try {
      dsl = JSON.parse(text);
    } catch (err) {
      return {
        valid: false,
        error: 'JSON 语法解析错误: ' + err.message,
        errorType: 'JSON_SYNTAX_ERROR',
        path: 'JSON 语法'
      };
    }
  }

  if (typeof dsl !== 'object' || dsl === null || Array.isArray(dsl)) {
    return { valid: false, error: 'DSL 顶层必须为一个 Object 对象', errorType: 'INVALID_ROOT', path: 'root' };
  }
  if (dsl.protocol && dsl.protocol !== 'agent-genui') {
    return { valid: false, error: `不支持的协议标识 "${dsl.protocol}"，必须为 "agent-genui"`, errorType: 'UNSUPPORTED_PROTOCOL', path: 'protocol' };
  }
  if (!Array.isArray(dsl.children) || dsl.children.length === 0) {
    return { valid: false, error: '缺失关键字段 children 或 children 数组为空', errorType: 'MISSING_CHILDREN', path: 'children' };
  }

  for (let i = 0; i < dsl.children.length; i++) {
    const node = dsl.children[i];
    const path = `children[${i}]`;
    if (!node || typeof node !== 'object') {
      return { valid: false, error: `节点 #${i} 格式非法，必须为 Object`, errorType: 'INVALID_NODE', path };
    }
    if (!node.type) {
      return { valid: false, error: `节点 #${i} 缺少组件类型 type`, errorType: 'MISSING_NODE_TYPE', path: `${path}.type` };
    }
    if (node.type === 'form') {
      const fields = node.props?.fields;
      const names = new Set();
      if (!Array.isArray(fields) || !fields.length || fields.some(f => {
        if (typeof f?.name !== 'string' || !f.name.trim() || names.has(f.name)) return true;
        names.add(f.name);
        return ['radio', 'select'].includes(f.type) && (!Array.isArray(f.options) || !f.options.length);
      })) return { valid: false, error: '表单需要唯一的字段 name，单选和下拉字段需要 options', errorType: 'INVALID_FORM_FIELDS', path: path + '.props.fields' };
    }
    if (node.type === 'chart') {
      const p = node.props || {};
      const hasChartData = Boolean(p.series || p.data || p.dataset || p.points || typeof p.value === 'number');
      if (!hasChartData) {
        return { valid: false, error: `chart 组件 (${node.id || i}) 缺少必要的数据配置（series/data/dataset/points/value）`, errorType: 'CHART_MISSING_DATA', path: `${path}.props.series` };
      }
    }
    if (node.type === 'diagram') {
      const p = node.props || {};
      if (!p.dsl && !p.nodes && !p.code && !p.content && !p.mermaidCode && !p.diagramType) {
        return { valid: false, error: `diagram 组件 (${node.id || i}) 缺少拓扑或图表描述数据`, errorType: 'DIAGRAM_MISSING_CONTENT', path: `${path}.props.dsl` };
      }
    }
    if (node.type === 'choice') {
      const p = node.props || {};
      if (!Array.isArray(p.options) || p.options.length === 0) {
        return { valid: false, error: `choice 组件 (${node.id || i}) 缺少非空 options 选项数组`, errorType: 'CHOICE_MISSING_OPTIONS', path: `${path}.props.options` };
      }
    }
    if (node.type === 'canvas' || node.type === 'html' || node.type === 'widget') {
      const p = node.props || {};
      if (typeof p.html !== 'string' || !p.html.trim()) {
        return { valid: false, error: `canvas 组件 (${node.id || i}) 缺少非空 html 字符串`, errorType: 'CANVAS_MISSING_HTML', path: `${path}.props.html` };
      }
    }
  }

  return { valid: true, error: null, dsl };
}

const OPT_OUT_PATTERN = /只要纯?文字|不要卡片|别用图表|纯文本|markdown\s*表格即可|no\s*(chart|card|genui)/i;
const COMPARISON_GUIDANCE = '比较方案、分析优缺点、询问哪个更好或请你推荐时，用只读 comparison 给出结论，不要附加 choice。只有用户明确要求亲自选择或下一步必须等待用户决定时才使用 choice；需要先比较再让用户选时，分成两张卡。';
const EXPLICIT_VISUAL_PATTERN = /(区别|差异|哪个更好|哪个更适合|compare\b|对比|比较|趋势|走势|占比|分布|比例|排行|排名|统计|指标|看板|大屏|汇总|流程图?|架构图?|拓扑|时序图?|状态机|时间线|路线图|选型|优缺点|清单|核验|审批|表单|单选|多选|选项|投票|选哪种|dashboard|chart|diagram|architecture|flowchart|sequence|timeline|comparison|benchmark|choice)/i;
const NUMERIC_METRIC_PATTERN = /\b\d+(?:[.,]\d+)?(?:\s*(?:%|ms|s|MB|GB|KB|TB|req\/s|qps|tps|元|万|亿|倍|个|条|次|人|天|小时|分钟))?\b/gi;

/**
 * 从消息或工具结果的 content 中提取纯文本
 */
function extractTextFromContent(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  const parts = [];
  for (const block of content) {
    if (block && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string') {
      parts.push(block.text);
    }
  }
  return parts.join('\n');
}

/**
 * 判断文本是否包含明确拒绝或适合可视化展示的信号
 * @returns {{ remind: boolean, explicit: boolean, optOut: boolean }}
 */
export function evaluateGenuiTrigger(text) {
  if (!text || typeof text !== 'string') {
    return { remind: false, explicit: false, optOut: false };
  }
  if (OPT_OUT_PATTERN.test(text)) {
    return { remind: false, explicit: false, optOut: true };
  }
  if (EXPLICIT_VISUAL_PATTERN.test(text)) {
    return { remind: true, explicit: true, optOut: false };
  }
  const numericMatches = text.match(NUMERIC_METRIC_PATTERN);
  if (numericMatches && new Set(numericMatches).size >= 3) {
    return { remind: true, explicit: false, optOut: false };
  }
  return { remind: false, explicit: false, optOut: false };
}

// Apply each operation to a private copy. Commit only after the entire batch validates.
function applyBoardUpdate(tab, update) {
  const fail = error => ({ valid: false, error, errorType: 'INVALID_BOARD_UPDATE', path: 'operations' });
  if (!tab || update.baseVersion !== tab.version) return fail('页签不存在或版本已变化，请先调用 genui_board_get');
  if (!Array.isArray(update.operations) || !update.operations.length || update.operations.length > 50) return fail('需要 1–50 个操作');
  const dsl = structuredClone(tab.dsl);
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  for (const op of update.operations) {
    if (!record(op) || typeof op.id !== 'string' || !op.id) return fail('需要目标组件 id');
    const matches = dsl.children.filter(n => n.id === op.id);
    if (matches.length !== 1) return fail('组件 id 不存在或不唯一：' + op.id);
    const node = matches[0];
    const index = dsl.children.indexOf(node);
    if (op.op === 'remove') dsl.children.splice(index, 1);
    else if (op.op === 'replace' && record(op.node) && op.node.id === op.id) dsl.children[index] = op.node;
    else if (op.op === 'patch' && record(op.props)) node.props = { ...node.props, ...op.props };
    else if (op.op === 'append' && ['rows','data','logs','series','points','items','events'].includes(op.field)
        && Array.isArray(node.props?.[op.field]) && Array.isArray(op.values)) {
      node.props[op.field] = node.props[op.field].concat(op.values);
    } else return fail('无效的操作或字段：' + op.id);
    if (Buffer.byteLength(JSON.stringify(dsl)) > 131072) return fail('更新后卡片超过 128 KiB');
  }
  return validateGenuiDSL(dsl);
}

/**
 * 创建按会话隔离的右侧实时面板存储（支持多页签、版本号、LRU 上限与可选本地持久化）
 */
export function createLiveBoardStore(options = {}) {
  const maxSessions = typeof options.maxSessions === 'number' ? options.maxSessions : 50;
  const storageDir = options.storageDir === undefined
    ? join(homedir(), '.dsh', 'genui-boards')
    : options.storageDir;
  const boards = new Map();

  function resolveKey(sessionId) {
    return sessionId ? String(sessionId) : 'default';
  }

  function boardFilePath(key) {
    if (!storageDir) return null;
    const safeName = key.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'default';
    return join(storageDir, `${safeName}.json`);
  }

  function persistBoard(key, board) {
    const file = boardFilePath(key);
    if (!file) return;
    try {
      mkdirSync(storageDir, { recursive: true });
      writeFileSync(file, JSON.stringify(board), 'utf8');
    } catch {}
  }

  function loadPersistedBoard(key) {
    const file = boardFilePath(key);
    if (!file) return null;
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      if (parsed && Array.isArray(parsed.tabs)) {
        return {
          sessionId: key,
          activeTabId: parsed.activeTabId ?? null,
          tabs: parsed.tabs,
          revision: typeof parsed.revision === 'number' ? parsed.revision : 1,
        };
      }
    } catch {}
    return null;
  }

  function getLoadedBoard(sessionId) {
    const key = resolveKey(sessionId);
    let board = boards.get(key);
    if (!board) {
      board = loadPersistedBoard(key);
      if (board) {
        if (boards.size >= maxSessions) {
          const oldestKey = boards.keys().next().value;
          if (oldestKey !== undefined) boards.delete(oldestKey);
        }
        boards.set(key, board);
      }
    }
    return board;
  }

  function ensureBoard(sessionId) {
    const key = resolveKey(sessionId);
    let board = getLoadedBoard(key);
    if (!board) {
      if (boards.size >= maxSessions) {
        const oldestKey = boards.keys().next().value;
        if (oldestKey !== undefined) boards.delete(oldestKey);
      }
      board = { sessionId: key, activeTabId: null, tabs: [], revision: 0 };
      boards.set(key, board);
    }
    return board;
  }

  return {
    getBoard(sessionId) {
      const key = resolveKey(sessionId);
      const board = getLoadedBoard(key);
      if (!board) {
        return { sessionId: key, activeTabId: null, tabs: [], revision: 0 };
      }
      return {
        sessionId: board.sessionId,
        activeTabId: board.activeTabId,
        revision: board.revision,
        tabs: board.tabs.map((t) => ({ ...t })),
      };
    },

    getBoardSummary(sessionId) {
      const board = getLoadedBoard(sessionId);
      if (!board || board.tabs.length === 0) return [];
      return board.tabs.map((t) => ({ tabId: t.tabId, title: t.title, version: t.version }));
    },

    upsertTab(sessionId, { tabId, title, icon, dsl }) {
      let input = dsl;
      if (typeof input === 'string') {
        try { input = JSON.parse(input); } catch { /* Normal validation reports syntax errors. */ }
      }
      const validation = input?.protocol === 'agent-genui-update'
        ? applyBoardUpdate(getLoadedBoard(sessionId)?.tabs.find(t => t.tabId === tabId), input)
        : validateGenuiDSL(dsl);
      if (!validation.valid) {
        return {
          ok: false,
          error: validation.error,
          errorType: validation.errorType,
          path: validation.path,
        };
      }
      const board = ensureBoard(sessionId);
      const safeId = String(tabId || validation.dsl.id || `tab_${board.tabs.length + 1}`).trim() || `tab_${board.tabs.length + 1}`;
      const safeTitle = String(title || validation.dsl.title || safeId).trim();
      const now = Date.now();
      const idx = board.tabs.findIndex((t) => t.tabId === safeId);
      let tab;
      if (idx >= 0) {
        tab = {
          ...board.tabs[idx],
          title: safeTitle,
          icon: icon !== undefined ? icon : board.tabs[idx].icon,
          dsl: validation.dsl,
          updatedAt: now,
          version: (board.tabs[idx].version || 1) + 1,
        };
        board.tabs[idx] = tab;
      } else {
        tab = {
          tabId: safeId,
          title: safeTitle,
          icon: icon || '',
          dsl: validation.dsl,
          updatedAt: now,
          version: 1,
        };
        board.tabs.push(tab);
      }
      board.activeTabId = safeId;
      board.revision += 1;
      persistBoard(board.sessionId, board);
      return {
        ok: true,
        tab: { ...tab },
        activeTabId: board.activeTabId,
        revision: board.revision,
        tabCount: board.tabs.length,
      };
    },

    updateLayout(sessionId, { tabId, targetId, widthPercent }) {
      const board = getLoadedBoard(sessionId);
      const from = board?.tabs.findIndex(t => t.tabId === tabId) ?? -1;
      if (from < 0) return { ok: false, error: '找不到要调整的页签' };
      const tab = board.tabs[from];
      if (targetId !== undefined) {
        const to = board.tabs.findIndex(t => t.tabId === targetId);
        if (to < 0) return { ok: false, error: '目标页签不存在' };
        board.tabs.splice(from, 1);
        board.tabs.splice(to, 0, tab);
      } else if (Number.isInteger(widthPercent) && widthPercent >= 50 && widthPercent <= 100) {
        tab.widthPercent = widthPercent;
      } else return { ok: false, error: '内容宽度应在 50% 到 100% 之间' };
      board.revision++;
      persistBoard(board.sessionId, board);
      return { ok: true, revision: board.revision };
    },

    setActiveTab(sessionId, tabId) {
      const board = getLoadedBoard(sessionId);
      if (!board) return { ok: false, error: '当前会话暂无实时面板' };
      const target = board.tabs.find((t) => t.tabId === String(tabId));
      if (!target) return { ok: false, error: `未找到页签: ${tabId}` };
      board.activeTabId = target.tabId;
      board.revision += 1;
      persistBoard(board.sessionId, board);
      return { ok: true, activeTabId: board.activeTabId, revision: board.revision };
    },

    removeTab(sessionId, tabId) {
      const board = getLoadedBoard(sessionId);
      if (!board) return { ok: true, removed: false, remainingTabs: 0, revision: 0 };
      const prevLen = board.tabs.length;
      board.tabs = board.tabs.filter((t) => t.tabId !== String(tabId));
      const removed = board.tabs.length !== prevLen;
      if (removed) {
        if (board.activeTabId === String(tabId)) {
          board.activeTabId = board.tabs[0]?.tabId ?? null;
        }
        board.revision += 1;
        persistBoard(board.sessionId, board);
      }
      return {
        ok: true,
        removed,
        activeTabId: board.activeTabId,
        remainingTabs: board.tabs.length,
        revision: board.revision,
      };
    },
  };
}

/**
 * 创建每轮动态可视化提醒控制器，负责触发判断、同轮去重与隐式触发冷却
 */
export function createGenuiReminderController(options = {}) {
  const {
    createUserMessageImpl,
    boundSummaryImpl = (s) => (s.length > 120 ? `${s.slice(0, 117)}...` : s),
    cooldownTurns = 1,
    getBoardSummaryImpl,
  } = options;

  const agentStates = new Map();

  function getState(agentId) {
    let state = agentStates.get(agentId);
    if (!state) {
      state = { cooldown: 0, lastRemindedTurn: -1, pendingToolHint: false };
      agentStates.set(agentId, state);
    }
    return state;
  }

  function buildReminderMessage(boardTabs = [], userText = "") {
    const guidance = /对比|比较|区别|差异|选型|优缺点|哪个更|选哪种|compare|comparison/i.test(userText) ? COMPARISON_GUIDANCE : '';
    const boardHint = boardTabs.length > 0
      ? ` 当前右侧实时面板已有页签：[${boardTabs.map((t) => `${t.tabId}(${t.title})`).join(', ')}]，持续演进的状态或看板优先调用 genui_board_upsert 原地更新。`
      : '';
    const payload = {
      content: [{
        type: 'text',
        text: `<system-reminder>本轮内容适合结构化可视化展示，请优先输出 \`\`\`agent-genui JSON 卡片（常用 metric/chart/comparison/choice/diagram 可直接按系统提示模板输出，复杂组件可先调用 agent-genui skill）。${guidance}${boardHint}</system-reminder>`,
      }],
      source: {
        kind: 'agent-genui',
        plugin: PLUGIN_ID,
        form: 'notice',
        summary: boundSummaryImpl('本轮适合使用 agent-genui 可视化卡片'),
      },
    };
    if (typeof createUserMessageImpl === 'function') {
      return createUserMessageImpl(payload);
    }
    return Object.freeze({ id: randomUUID(), role: 'user', ...payload });
  }

  return {
    async onToolPostExecute(exec, result, next) {
      const decision = await next();
      const agent = exec?.agent;
      if (!agent || agent.session?.header?.origin === 'subagent') return decision;
      if (exec?.toolName === 'genui_validate') return decision;

      const rawText = extractTextFromContent(result?.content ?? result?.output ?? result);
      const evaluation = evaluateGenuiTrigger(rawText);
      if (evaluation.remind) {
        getState(String(agent.id)).pendingToolHint = true;
      }
      return decision;
    },

    async onPreStep(payload, next) {
      const decision = await next();
      if (payload?.signal?.aborted || decision?.kind !== 'enter') return decision;

      const agent = payload.agent;
      if (!agent || agent.session?.header?.origin === 'subagent') return decision;

      const state = getState(String(agent.id));
      const humanTexts = [];
      for (const msg of decision.messages ?? []) {
        if (msg?.source?.kind === 'user') {
          const text = extractTextFromContent(msg.content);
          if (text) humanTexts.push(text);
        }
      }
      const userText = humanTexts.join('\n').trim();
      const evaluation = evaluateGenuiTrigger(userText);

      if (evaluation.optOut) {
        state.pendingToolHint = false;
        state.cooldown = cooldownTurns;
        return decision;
      }

      if (state.lastRemindedTurn === payload.turn) {
        return decision;
      }

      // 仅对隐式数值/工具结果触发施加冷却，避免漏掉用户连续显式要求图表的提问
      if (!evaluation.explicit && state.cooldown > 0) {
        if (payload.step === 0) state.cooldown -= 1;
        return decision;
      }

      const shouldRemind = evaluation.remind || (payload.step > 0 && state.pendingToolHint);
      if (!shouldRemind) return decision;

      state.pendingToolHint = false;
      state.lastRemindedTurn = payload.turn;
      state.cooldown = evaluation.explicit ? 0 : cooldownTurns;

      const boardTabs = typeof getBoardSummaryImpl === 'function'
        ? getBoardSummaryImpl(agent.session?.id ?? agent.id)
        : [];

      return {
        ...decision,
        messages: [...(decision.messages ?? []), buildReminderMessage(boardTabs, userText)],
      };
    },

    onDisposed(payload) {
      if (payload?.agent?.id !== undefined) {
        agentStates.delete(String(payload.agent.id));
      }
    },
  };
}

export async function apply(ctx) {
  const boardStore = createLiveBoardStore();
  let boardToolsRegistered = false;

  // 1. 注册 DSH Agent Skill 认知协议（完整组件契约按需加载）
  try {
    const skillPath = new URL('./skills/agent-genui/SKILL.md', import.meta.url);
    const skillText = await readFile(skillPath, 'utf8');
    const content = skillText.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
    bindOptionalService(ctx, 'skills', (scope, skills) => {
      scope.effect(() => skills.register({
        name: 'agent-genui',
        description: '图表可视化与交互组件引擎。生成基于 agent-genui 协议的交互式卡片、图表、架构拓扑、方案对比与交互表单，聊天对话流将自动就地渲染。',
        whenToUse: '当回答包含多组可比较数值(≥3个)、趋势变化、占比分布、步骤流程(≥3步)、架构拓扑、时序交互、多方案对比、事件时间线、核验清单或交互表单时使用。',
        source: 'bundled',
        content,
      }));
    });
  } catch {
    // 容错处理：即使读取 skill 异常也不影响其余服务
  }

  // 2. 向模型注入固定系统提示（保持静态以命中 prompt cache，内置常用组件速查减少调用门槛）
  bindOptionalService(ctx, 'systemPrompt', (scope, systemPrompt) => {
    scope.effect(() => systemPrompt.section({
      name: 'agent-genui-guidance',
      order: 4500,
      interpolate: false,
      text: [
        '## 可视化交互卡片（agent-genui）',
        '聊天界面支持将 ```agent-genui JSON 代码块就地渲染为交互式卡片、图表与拓扑图。',
        '交互卡片用稳定且唯一的组件 id。表单 fields 每项有 name、label、type、required；不要收集密码或令牌。普通选择卡确认后直接发送问题和选项文字。即时选择、表单和审批仅在本地预览，用户发送后才能继续，审批不会执行命令。',
        '已有看板先 genui_board_get 读版本，再用 genui_board_upsert 的 dsl 字符串传 {"protocol":"agent-genui-update","baseVersion":1,"operations":[{"op":"patch","id":"metric","props":{"value":42}}]}。局部更新支持 patch、append、replace、remove。不要把更新协议输出为聊天卡片。',
        '### 触发原则',
        '- 当回答涉及 **≥3 组可比较数值、趋势/占比数据、≥3 步流程、架构/时序拓扑、多方案对比或时间线** 时，**优先**输出 ```agent-genui 卡片（可先附 1-2 句结论）。',
        '- 流程图、时序图、架构图优先使用 `agent-genui`（`type: "diagram"`），而非纯 ```mermaid 代码块；纯代码片段或简短问答仍用标准 Markdown。',
        '### 高频组件速查（可直接输出，复杂组件如 approval/checklist/form/diffViewer/heatmap 可先加载 `agent-genui` skill）',
        '外层固定：`{"protocol":"agent-genui","version":"1.0","id":"ui_1","title":"标题","layout":{"type":"stack","gap":"md"},"children":[...]}`',
        '- 指标 `metric`：`{"id":"m1","type":"metric","props":{"title":"QPS","value":"12,480","unit":"req/s","change":"+18%","changeType":"up"}}`',
        '- 图表 `chart`（`line`/`bar`/`area`/`pie`/`donut`/`radar`）：`{"id":"c1","type":"chart","props":{"chartType":"line","title":"趋势","series":[{"label":"00:00","value":3200}]}}`',
        COMPARISON_GUIDANCE,
        '- 只读对比 `comparison`：`{"id":"cmp1","type":"comparison","props":{"options":[{"id":"a","name":"方案A","pros":["快"],"cons":["贵"]},{"id":"b","name":"方案B","pros":["便宜"],"cons":["慢"]}],"recommendedOptionId":"a","recommendationReason":"..."}}`',
        '- 选择 `choice`（单选/多选交互卡片）：`{"id":"ch1","type":"choice","props":{"title":"你要我为哪种部署方式生成配置？","multiple":false,"options":[{"id":"docker","label":"Docker 容器","badge":"推荐","description":"开箱即用"},{"id":"k8s","label":"Kubernetes","description":"适合集群编排"}]}}`',
        '- 架构/流程/时序 `diagram`：`diagramType: "architecture"` 用 `tiers: [{name, nodes}]`；`"flowchart"` 用 `nodes: [{id, label}], edges: [{from, to}]`；`"sequence"` 用 `actors, steps: [{from, to, msg}]`。',
        '- 自由交互画布 `canvas`（仅在需要强实时计算/模拟器/定制微交互且标准积木无法表达时使用；常规指标/图表优先用上面标准组件以保持极快生成速度）：`{"id":"cv1","type":"canvas","props":{"title":"标题","html":"..."}}`，或直接输出 ```genui-html 代码块。沙箱已完整注入 DSH 深/浅色主题变量（`var(--bg)`、`var(--surface)`、`var(--border)`、`var(--text)`、`var(--text-secondary)`、`var(--primary)`、`var(--success)`、`var(--warn)`、`var(--danger)` 以及宿主全部 `var(--dsw-alias-*)`）与内置原生样式类（`.g-card`/`.g-panel`/`.g-row`/`.g-between`/`.g-col`/`.g-grid`/`.g-btn`/`.g-btn-primary`/`.g-badge`/`.g-range`/`.g-input`），**严禁硬编码 `#fff`/`white`/`#f8fafc` 等固定浅色背景**，保持 HTML 精炼、优先复用 `.g-*` 与 CSS 变量，`body` 默认透明融入对话背景，交互可通过 `window.genui?.emit(actionId, payload)` 回传。',
        '### 右侧实时面板（Live Board，持久化多页签）',
        '- 对于需要**跨多轮持续查看或更新**的内容（任务进度、实时监控指标、演进中的架构图、待办清单），优先调用 `genui_board_upsert` 写入右侧实时面板的指定 `tabId` 页签（默认会自动在界面右侧弹出并切换显示该面板，传 `openPanel: false` 可静默后台更新）；可用 `genui_board_get` 查看当前页签，`genui_board_remove` 清理旧页签。',
      ].join('\n'),
    }));
  });

  // 3. 注册可选动态每轮提醒（agent/pre-step + tools/post-execute），不修改系统提示，保持 cache 稳定
  if (typeof ctx.on === 'function') {
    const llm = await importHostPackage('@deepseek-ai/dsh-llm');
    const createUserMessageImpl = llm?.createUserMessage;
    const boundSummaryImpl = llm?.boundContextSummary;
    const controller = createGenuiReminderController({
      createUserMessageImpl,
      boundSummaryImpl,
      getBoardSummaryImpl: (sessionId) => (boardToolsRegistered ? boardStore.getBoardSummary(sessionId) : []),
    });
    ctx.effect(() => ctx.on('agent/pre-step', controller.onPreStep), 'deepseek-genui: agent/pre-step');
    ctx.effect(() => ctx.on('tools/post-execute', controller.onToolPostExecute), 'deepseek-genui: tools/post-execute');
    ctx.effect(() => ctx.on('agent/disposed', controller.onDisposed), 'deepseek-genui: agent/disposed');
  }

  // 4. 注册模型工具：genui_validate + 实时面板维护工具（genui_board_upsert / get / remove）
  const dshTools = await importHostPackage('@deepseek-ai/dsh-tools');
  const defineTool = dshTools?.defineTool || fallbackDefineTool;
  const resolveToolSessionId = (exec) =>
    String(exec?.agent?.session?.header?.parentSession || exec?.agent?.session?.id || exec?.sessionId || exec?.agent?.id || 'default');

  bindOptionalService(ctx, 'tools', (scope, tools) => {
    try {
      scope.effect(() => tools.register(defineTool({
        name: 'genui_validate',
        description: '校验 agent-genui 可视化组件 JSON 描述数据是否符合协议与组件 props 契约。',
        parameters: {
          dsl: { type: 'string', required: true, description: '被校验的 agent-genui JSON 描述字符串' }
        },
        output: {
          schema: { type: 'object', additionalProperties: true, properties: {} },
          render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
        },
        async execute(args) {
          const res = validateGenuiDSL(args.dsl);
          if (res.valid) {
            return { valid: true, summary: 'GenUI DSL 校验通过，符合 agent-genui 1.0 协议规范。' };
          }
          return {
            valid: false,
            error: res.error,
            errorType: res.errorType,
            path: res.path,
            hint: '请根据 error 与 path 修复 JSON 语法或补充必填 props 后再输出 ```agent-genui 代码块。',
          };
        }
      })));

      scope.effect(() => tools.register(defineTool({
        name: 'genui_board_upsert',
        description: '在右侧「GenUI 实时面板」中创建或原地更新一个持久化页签并自动弹出右侧面板，适合多轮演进的看板、进度、架构图与指标监控。',
        parameters: {
          tabId: { type: 'string', required: true, description: '页签唯一 ID（如 "progress"、"arch"、"metrics"），相同 ID 将原地更新' },
          title: { type: 'string', required: true, description: '页签显示标题（简短清晰）' },
          dsl: { type: 'string', required: true, description: 'agent-genui 1.0 全量卡片或 agent-genui-update 增量更新 JSON 字符串' },
          icon: { type: 'string', description: '可选 emoji 图标，如 "📊"、"🚀"' },
          openPanel: { type: 'boolean', description: '可选；是否自动在界面右侧弹出并切换到实时面板（默认 true）' },
        },
        output: {
          schema: { type: 'object', additionalProperties: true, properties: {} },
          render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
        },
        async execute(args, exec) {
          const res = boardStore.upsertTab(resolveToolSessionId(exec), args);
          if (!res.ok) {
            return { ok: false, error: res.error, errorType: res.errorType, path: res.path };
          }
          return {
            ok: true,
            tabId: res.tab.tabId,
            title: res.tab.title,
            version: res.tab.version,
            tabCount: res.tabCount,
            updatedAt: res.tab.updatedAt,
            openPanel: args?.openPanel !== false,
            summary: `已更新右侧实时面板页签「${res.tab.title}」(v${res.tab.version})。`,
          };
        }
      })));

      scope.effect(() => tools.register(defineTool({
        name: 'genui_board_get',
        description: '读取当前会话右侧「GenUI 实时面板」中已维护的页签列表与 DSL 内容，便于增量更新。',
        parameters: {
          tabId: { type: 'string', description: '可选；指定则仅返回该页签，省略则返回全部页签' },
        },
        output: {
          schema: { type: 'object', additionalProperties: true, properties: {} },
          render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
        },
        async execute(args, exec) {
          const board = boardStore.getBoard(resolveToolSessionId(exec));
          if (args?.tabId) {
            const tab = board.tabs.find((t) => t.tabId === String(args.tabId));
            return tab ? { ok: true, tab } : { ok: false, error: `未找到页签: ${args.tabId}` };
          }
          return { ok: true, activeTabId: board.activeTabId, tabs: board.tabs };
        }
      })));

      scope.effect(() => tools.register(defineTool({
        name: 'genui_board_remove',
        description: '从右侧「GenUI 实时面板」中移除不再需要的页签。',
        parameters: {
          tabId: { type: 'string', required: true, description: '要移除的页签 ID' },
        },
        output: {
          schema: { type: 'object', additionalProperties: true, properties: {} },
          render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
        },
        async execute(args, exec) {
          return boardStore.removeTab(resolveToolSessionId(exec), args.tabId);
        }
      })), 'deepseek-genui: tool genui_board_remove');

      boardToolsRegistered = true;
    } catch (_) {}
  });

  // 5. 注册前后端实时同步 RPC（/deepseek-genui）与 HTTP 兜底（/deepseek-genui/api/board）
  const dispatchBoardAction = async (method, args = {}) => {
    const sid = args?.sessionId || 'default';
    let value;
    if (method === 'board.get') value = boardStore.getBoard(sid);
    else if (method === 'board.upsert') value = boardStore.upsertTab(sid, args);
    else if (method === 'board.remove') value = boardStore.removeTab(sid, args.tabId);
    else if (method === 'board.layout') value = boardStore.updateLayout(sid, args);
    else if (method === 'board.setActive') value = boardStore.setActiveTab(sid, args.tabId);
    else {
      return { ok: false, error: { code: 'genui/unknown-method', message: `Unknown RPC method: ${method}` } };
    }
    if (value && value.ok === false) {
      return { ok: false, error: { code: 'genui/invalid', message: value.error || '操作失败', details: value } };
    }
    return { ok: true, value };
  };

  bindOptionalService(ctx, 'connection', (scope, connection) => {
    if (!connection?.rpc?.handle) return;
    scope.effect(() => connection.rpc.handle('/deepseek-genui', dispatchBoardAction), 'deepseek-genui: rpc');
  });

  // 6. 托管本地 Mermaid 等离线静态 Vendor 资源及实时面板 HTTP 兜底接口
  bindOptionalService(ctx, 'webServer', (scope, webServer) => {
    scope.effect(() => webServer.register({
      kind: 'prefix',
      path: '/deepseek-genui/api/board',
      handler: async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          return res.end();
        }
        try {
          let method = 'board.get';
          let args = {};
          if (req.method === 'GET') {
            const url = new URL(req.url || '/', 'http://localhost');
            args = { sessionId: url.searchParams.get('sessionId') || 'default' };
          } else if (req.method === 'POST') {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            const raw = Buffer.concat(chunks).toString('utf8');
            const body = raw ? JSON.parse(raw) : {};
            method = body.method || 'board.get';
            args = body.args || {};
          }
          const result = await dispatchBoardAction(method, args);
          res.statusCode = 200;
          res.end(JSON.stringify(result));
        } catch (err) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: err?.message || 'Bad Request' }));
        }
      },
    }), 'deepseek-genui: board http');

    scope.effect(() => webServer.register({
      kind: 'prefix',
      path: '/deepseek-genui/vendor',
      handler: async (req, res) => {
        try {
          const url = new URL(req.url || '/', 'http://localhost');
          const prefix = '/deepseek-genui/vendor';
          const requested = decodeURIComponent(url.pathname.slice(prefix.length)).replace(/^[/\\]+/, '') || 'mermaid.min.js';
          const candidate = normalize(join(vendorRoot, requested));
          const rel = relative(vendorRoot, candidate);
          if (rel.startsWith('..') || rel.includes(`..${sep}`)) {
            res.statusCode = 403;
            return res.end('Forbidden');
          }
          const info = await stat(candidate);
          if (!info.isFile()) {
            res.statusCode = 404;
            return res.end('Not found');
          }
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Content-Length', info.size);
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          createReadStream(candidate).pipe(res);
        } catch {
          res.statusCode = 404;
          res.end('Not found');
        }
      },
    }));
  });
}
