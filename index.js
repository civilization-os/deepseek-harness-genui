import { createReadStream } from 'node:fs';
import { stat, readFile } from 'node:fs/promises';
import { join, normalize, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const name = 'deepseek-genui';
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
  }

  return { valid: true, error: null, dsl };
}

export async function apply(ctx) {
  // 1. 注册 DSH Agent Skill 认知协议（按需备用）
  try {
    const skillPath = new URL('./skills/agent-genui/SKILL.md', import.meta.url);
    const skillText = await readFile(skillPath, 'utf8');
    const content = skillText.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
    ctx.effect(() => ctx.skills?.register({
      name: 'agent-genui',
      description: '图表可视化与交互组件引擎。生成基于 agent-genui 协议的高保真、交互式卡片、图表与架构可视化界面组件（GenUI），聊天对话流将自动就地渲染。',
      whenToUse: '当需要生成数据大屏、指标看板、趋势图表、流程图、架构拓扑、时序图、生命周期状态机、交互表单、方案对比或需要以可视化界面呈现时使用。',
      source: 'bundled',
      content,
    }));
  } catch {
    // 容错处理：即使读取 skill 异常也不影响其余服务
  }

  // 2. 向模型注入轻量化引导（仅告知能力存在，优先按需加载 agent-genui Skill，不抢占常规 Markdown 输出）
  if (ctx.systemPrompt) {
    ctx.systemPrompt.section({
      name: 'agent-genui-guidance',
      order: 9050,
      interpolate: false,
      text: [
        '## 可视化交互卡片（agent-genui）',
        '当前聊天界面支持将 ```agent-genui JSON 代码块就地渲染为交互式图表、架构拓扑与卡片。',
        '- 常规代码、Diff、表格与文本问答仍优先使用标准 Markdown；仅在需要直观图表、拓扑图或交互组件且纯 Markdown 不足时使用 `agent-genui`。',
        '- 输出 ```agent-genui 代码块前，先通过 `skill` 工具加载 `agent-genui` 获取完整协议与组件 `props` 规范（复杂 DSL 可选调用 `genui_validate` 预校验）。',
      ].join('\n'),
    });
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
