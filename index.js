import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat, readFile } from 'node:fs/promises';
import { join, normalize, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const name = 'deepseek-genui';
export const PLUGIN_ID = '@civilization/deepseek-genui';
export const inject = {
  webServer: { optional: true },
  skills: { optional: true },
  systemPrompt: { optional: true },
  tools: { optional: true },
};

const vendorRoot = fileURLToPath(new URL('./vendor/', import.meta.url));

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
  }

  return { valid: true, error: null, dsl };
}

const OPT_OUT_PATTERN = /只要纯?文字|不要卡片|别用图表|纯文本|markdown\s*表格即可|no\s*(chart|card|genui)/i;
const EXPLICIT_VISUAL_PATTERN = /(对比|比较|趋势|走势|占比|分布|比例|排行|排名|统计|指标|看板|大屏|汇总|流程图?|架构图?|拓扑|时序图?|状态机|时间线|路线图|选型|优缺点|清单|核验|审批|表单|单选|多选|选项|投票|选哪种|dashboard|chart|diagram|architecture|flowchart|sequence|timeline|comparison|benchmark|choice)/i;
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

/**
 * 创建每轮动态可视化提醒控制器，负责触发判断、同轮去重与隐式触发冷却
 */
export function createGenuiReminderController(options = {}) {
  const {
    createUserMessageImpl,
    boundSummaryImpl = (s) => (s.length > 120 ? `${s.slice(0, 117)}...` : s),
    cooldownTurns = 1,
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

  function buildReminderMessage() {
    const payload = {
      content: [{
        type: 'text',
        text: '<system-reminder>本轮内容适合结构化可视化展示，请优先输出 ```agent-genui JSON 卡片（常用 metric/chart/comparison/diagram 可直接按系统提示模板输出，复杂组件可先调用 agent-genui skill）。</system-reminder>',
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

      return {
        ...decision,
        messages: [...(decision.messages ?? []), buildReminderMessage()],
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
  // 1. 注册 DSH Agent Skill 认知协议（完整组件契约按需加载）
  try {
    const skillPath = new URL('./skills/agent-genui/SKILL.md', import.meta.url);
    const skillText = await readFile(skillPath, 'utf8');
    const content = skillText.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
    ctx.effect(() => ctx.skills?.register({
      name: 'agent-genui',
      description: '图表可视化与交互组件引擎。生成基于 agent-genui 协议的交互式卡片、图表、架构拓扑、方案对比与交互表单，聊天对话流将自动就地渲染。',
      whenToUse: '当回答包含多组可比较数值(≥3个)、趋势变化、占比分布、步骤流程(≥3步)、架构拓扑、时序交互、多方案对比、事件时间线、核验清单或交互表单时使用。',
      source: 'bundled',
      content,
    }));
  } catch {
    // 容错处理：即使读取 skill 异常也不影响其余服务
  }

  // 2. 向模型注入固定系统提示（保持静态以命中 prompt cache，内置常用组件速查减少调用门槛）
  if (ctx.systemPrompt) {
    ctx.systemPrompt.section({
      name: 'agent-genui-guidance',
      order: 4500,
      interpolate: false,
      text: [
        '## 可视化交互卡片（agent-genui）',
        '聊天界面支持将 ```agent-genui JSON 代码块就地渲染为交互式卡片、图表与拓扑图。',
        '### 触发原则',
        '- 当回答涉及 **≥3 组可比较数值、趋势/占比数据、≥3 步流程、架构/时序拓扑、多方案对比或时间线** 时，**优先**输出 ```agent-genui 卡片（可先附 1-2 句结论）。',
        '- 流程图、时序图、架构图优先使用 `agent-genui`（`type: "diagram"`），而非纯 ```mermaid 代码块；纯代码片段或简短问答仍用标准 Markdown。',
        '### 高频组件速查（可直接输出，复杂组件如 approval/checklist/form/diffViewer/heatmap 可先加载 `agent-genui` skill）',
        '外层固定：`{"protocol":"agent-genui","version":"1.0","id":"ui_1","title":"标题","layout":{"type":"stack","gap":"md"},"children":[...]}`',
        '- 指标 `metric`：`{"id":"m1","type":"metric","props":{"title":"QPS","value":"12,480","unit":"req/s","change":"+18%","changeType":"up"}}`',
        '- 图表 `chart`（`line`/`bar`/`area`/`pie`/`donut`/`radar`）：`{"id":"c1","type":"chart","props":{"chartType":"line","title":"趋势","series":[{"label":"00:00","value":3200}]}}`',
        '- 对比 `comparison`：`{"id":"cmp1","type":"comparison","props":{"options":[{"id":"a","name":"方案A","score":92,"pros":["快"],"cons":["贵"]}],"recommendedOptionId":"a","recommendationReason":"..."}}`',
        '- 选择 `choice`（单选/多选交互卡片）：`{"id":"ch1","type":"choice","props":{"title":"请选择部署方式","multiple":false,"options":[{"id":"docker","label":"Docker 容器","badge":"推荐","description":"开箱即用"},{"id":"k8s","label":"Kubernetes","description":"适合集群编排"}]}}`',
        '- 架构/流程/时序 `diagram`：`diagramType: "architecture"` 用 `tiers: [{name, nodes}]`；`"flowchart"` 用 `nodes: [{id, label}], edges: [{from, to}]`；`"sequence"` 用 `actors, steps: [{from, to, msg}]`。',
      ].join('\n'),
    });
  }

  // 3. 注册可选动态每轮提醒（agent/pre-step + tools/post-execute），不修改系统提示，保持 cache 稳定
  if (typeof ctx.on === 'function') {
    let createUserMessageImpl;
    let boundSummaryImpl;
    try {
      const llm = await import('@deepseek-ai/dsh-llm');
      createUserMessageImpl = llm.createUserMessage;
      boundSummaryImpl = llm.boundContextSummary;
    } catch {
      // 宿主未提供 @deepseek-ai/dsh-llm 时回退到内置消息构造
    }
    const controller = createGenuiReminderController({ createUserMessageImpl, boundSummaryImpl });
    ctx.effect(() => ctx.on('agent/pre-step', controller.onPreStep), 'deepseek-genui: agent/pre-step');
    ctx.effect(() => ctx.on('tools/post-execute', controller.onToolPostExecute), 'deepseek-genui: tools/post-execute');
    ctx.effect(() => ctx.on('agent/disposed', controller.onDisposed), 'deepseek-genui: agent/disposed');
  }

  // 3. 注册可选模型工具 genui_validate（当宿主提供 tools 注入时，无状态纯校验）
  if (ctx.tools) {
    try {
      const { defineTool } = await import('@deepseek-ai/dsh-tools');
      ctx.effect(() => ctx.tools.register(defineTool({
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
    } catch (_) {}
  }

  // 2. 托管本地 Mermaid 等离线静态 Vendor 资源
  if (ctx.webServer) {
    ctx.effect(() => ctx.webServer.register({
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
  }
}
