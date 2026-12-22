import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { validateGenuiDSL, apply as applyHost, evaluateGenuiTrigger, createGenuiReminderController, createLiveBoardStore } from '../index.js';

test('validateGenuiDSL accepts all chart data shapes and rejects missing chart data', () => {
  const validLine = validateGenuiDSL({
    protocol: 'agent-genui',
    version: '1.0',
    id: 'c1',
    children: [{ id: 'n1', type: 'chart', props: { chartType: 'line', series: [{ label: 'A', value: 1 }] } }],
  });
  assert.equal(validLine.valid, true);

  const validScatter = validateGenuiDSL({
    protocol: 'agent-genui',
    children: [{ id: 'n2', type: 'chart', props: { chartType: 'scatter', points: [{ x: 1, y: 2 }] } }],
  });
  assert.equal(validScatter.valid, true);

  const validHeatmap = validateGenuiDSL({
    protocol: 'agent-genui',
    children: [{ id: 'n3', type: 'chart', props: { chartType: 'heatmap', dataset: [[1, 2]] } }],
  });
  assert.equal(validHeatmap.valid, true);

  const validGauge = validateGenuiDSL({
    protocol: 'agent-genui',
    children: [{ id: 'n4', type: 'chart', props: { chartType: 'gauge', value: 0 } }],
  });
  assert.equal(validGauge.valid, true);

  const missingChartData = validateGenuiDSL({
    protocol: 'agent-genui',
    children: [{ id: 'n5', type: 'chart', props: { chartType: 'bar' } }],
  });
  assert.equal(missingChartData.valid, false);
  assert.equal(missingChartData.errorType, 'CHART_MISSING_DATA');

  const validChoice = validateGenuiDSL({
    protocol: 'agent-genui',
    children: [{ id: 'ch1', type: 'choice', props: { title: 'Pick', options: [{ id: 'a', label: 'A' }] } }],
  });
  assert.equal(validChoice.valid, true);

  const missingChoiceOptions = validateGenuiDSL({
    protocol: 'agent-genui',
    children: [{ id: 'ch2', type: 'choice', props: { title: 'Empty', options: [] } }],
  });
  assert.equal(missingChoiceOptions.valid, false);
  assert.equal(missingChoiceOptions.errorType, 'CHOICE_MISSING_OPTIONS');

  const validCanvas = validateGenuiDSL({
    protocol: 'agent-genui',
    children: [{ id: 'cv1', type: 'canvas', props: { html: '<div>Hello</div>' } }],
  });
  assert.equal(validCanvas.valid, true);

  const missingCanvasHtml = validateGenuiDSL({
    protocol: 'agent-genui',
    children: [{ id: 'cv2', type: 'canvas', props: { title: 'Empty' } }],
  });
  assert.equal(missingCanvasHtml.valid, false);
  assert.equal(missingCanvasHtml.errorType, 'CANVAS_MISSING_HTML');
});

test('validateGenuiDSL preserves comments and trailing-comma-like text inside string literals', () => {
  const raw = `{
    "protocol": "agent-genui",
    "children": [
      {
        "id": "code1",
        "type": "code",
        "props": {
          "language": "js",
          "code": "// keep comment\\nconst obj = { a: 1, };",
        },
      },
    ],
  }`;
  const res = validateGenuiDSL(raw);
  assert.equal(res.valid, true);
  assert.equal(res.dsl.children[0].props.code, '// keep comment\nconst obj = { a: 1, };');
});

test('host apply registers skill, lightweight non-interpolated systemPrompt, and static vendor route', async () => {
  const disposers = [];
  const registered = { skills: [], sections: [], routes: [] };
  const ctx = {
    effect(fn) {
      const d = fn();
      if (typeof d === 'function') disposers.push(d);
    },
    skills: {
      register(s) { registered.skills.push(s); return () => {}; },
    },
    systemPrompt: {
      getSectionOrder() { return 9900; },
      section(sec) { registered.sections.push(sec); return () => {}; },
    },
    webServer: {
      register(route) { registered.routes.push(route); return () => {}; },
    },
  };

  await applyHost(ctx);
  assert.equal(registered.skills.length, 1);
  assert.equal(registered.skills[0].name, 'agent-genui');
  assert.equal(registered.sections.length, 1);
  assert.equal(registered.sections[0].name, 'agent-genui-guidance');
  assert.equal(registered.sections[0].order, 4500);
  assert.equal(registered.sections[0].interpolate, false);
  assert.ok(registered.sections[0].text.includes('skill'));
  assert.ok(registered.sections[0].text.includes('metric'));
  assert.ok(registered.sections[0].text.includes('chart'));
  assert.ok(!registered.sections[0].text.includes('严禁仅使用纯文本'));
  assert.ok(!registered.sections[0].text.includes('纯 Markdown 不足时'));
  assert.equal(registered.routes.length, 2);
  assert.ok(registered.routes.some((r) => r.path === '/deepseek-genui/vendor'));
  assert.ok(registered.routes.some((r) => r.path === '/deepseek-genui/api/board'));
});

test('client factory loads cleanly, registers chat/right-pane slots only, and renders responsive charts & canvas sandbox', async () => {
  const code = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8');

  // Verify dark theme & security fixes in source
  assert.ok(code.includes("hasAttribute('data-ds-dark-theme')"), 'should detect DSH data-ds-dark-theme');
  assert.ok(code.includes("securityLevel: 'strict'"), 'Mermaid must run in strict security mode');
  assert.ok(!code.includes("securityLevel: 'loose'"), 'Mermaid must not use loose security mode');
  assert.ok(!code.includes('--dsw-alias-brand-primary'), 'should use --dsw-alias-state-business-primary instead of white brand-primary');

  let loadedModule = null;
  const elements = [];
  const reactStub = {
    Fragment: Symbol('Fragment'),
    Component: class Component { constructor(props) { this.props = props; } },
    createElement(type, props, ...children) {
      const el = { type, props: { ...(props || {}), children } };
      elements.push(el);
      return el;
    },
    useState(init) { return [typeof init === 'function' ? init() : init, () => {}]; },
    useEffect() {},
    useMemo(fn) { return fn(); },
    useCallback(fn) { return fn; },
    useRef(init) { return { current: init }; },
  };

  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(entry) {
          loadedModule = entry.factory((id) => {
            if (id === 'react') return reactStub;
            throw new Error('Unexpected require: ' + id);
          });
        },
      },
      addEventListener() {},
      removeEventListener() {},
    },
    console,
    setTimeout,
    clearTimeout,
    Math,
    JSON,
    Object,
    Array,
    Map,
    Set,
    WeakMap,
    Promise,
    Error,
    Number,
    String,
    Boolean,
    RegExp,
    Date,
    Symbol,
    encodeURIComponent,
  };

  vm.runInNewContext(code, sandbox, { filename: 'client.js' });
  assert.ok(loadedModule && typeof loadedModule.apply === 'function');

  const registeredSlots = [];
  const dicts = {};
  const ctx = {
    effect(fn) { fn(); },
    locale: {
      register(ns, lang, dict) { dicts[`${ns}:${lang}`] = dict; return () => {}; },
      bind(ns) { return (k) => dicts[`${ns}:zh`]?.[k] ?? k; },
    },
    slots: {
      inject(slot, fn) { return fn(); },
      register(meta, comp) { registeredSlots.push({ meta, comp }); return () => {}; },
    },
  };

  loadedModule.apply(ctx);
  assert.equal(registeredSlots.length, 11);
  const mainSlot = registeredSlots.find((s) => s.meta.name === 'main');
  const sidebarNavSlot = registeredSlots.find((s) => s.meta.name === 'sidebar.panellist');
  const rightBodySlot = registeredSlots.find((s) => s.meta.name === 'sidebar.right.pane.tab');
  const rightTitleSlot = registeredSlots.find((s) => s.meta.name === 'sidebar.right.pane.tab.title');
  const fenceSlots = registeredSlots.filter((s) => s.meta.name === 'conversation.chat.markdown.fence');
  const toolSlots = registeredSlots.filter((s) => s.meta.name === 'tool.call.toolview');
  assert.equal(mainSlot, undefined, 'left workbench main slot should be removed');
  assert.equal(sidebarNavSlot, undefined, 'left sidebar.panellist slot should be removed');
  assert.ok(rightBodySlot);
  assert.ok(rightTitleSlot);
  assert.deepEqual(fenceSlots.map((s) => s.meta.key), ['agent-genui', 'genui', 'json', 'genui-html', 'agent-genui-html']);
  assert.deepEqual(toolSlots.map((s) => s.meta.key), ['genui_board_upsert', 'genui_board_get', 'genui_board_remove', 'genui_validate']);

  // Verify native architecture: no DOM MutationObserver hijacking, no demo/settings workbench left
  assert.ok(!/new\s+MutationObserver\b/.test(code), 'chat integration should use native fence slot instead of MutationObserver DOM hijacking');
  assert.ok(!code.includes('BOARD_STARTERS'), 'Live Board should not include demo starter templates');
  assert.ok(!code.includes('dgen-board-starter'), 'Live Board should not include demo starter cards');
  assert.ok(!code.includes('dgen-board-live-pill'), 'Live Board should not render redundant status pill chrome');
  assert.ok(!code.includes('PRESET_CATEGORIES'), 'demo preset catalog should be removed');
  assert.ok(!code.includes('GenuiSettingsView'), 'workbench settings view should be removed');
  assert.ok(!code.includes('GenuiPreviewView'), 'workbench preview view should be removed');
  assert.ok(code.includes('@container dgen-surface'), 'CSS should include container queries for narrow sidebar adaptation');

  // Verify LiveBoardTabTitle reserves trailing space before Dockkit's close button
  const titleEl = rightTitleSlot.comp();
  const titleChildren = Array.isArray(titleEl.props?.children) ? titleEl.props.children : [];
  assert.equal(titleChildren.length, 2);
  assert.deepEqual(titleChildren[1].props.children, ['实时面板']);
  assert.ok(parseInt(titleChildren[1].props.style?.paddingRight, 10) >= 24);

  // Verify LiveBoardTabBody empty state renders cleanly without outer double box
  const boardEmptyEl = rightBodySlot.comp({ sessionId: 'sess-empty' });
  assert.equal(boardEmptyEl.props.className, 'dgen-board-shell');

  // Verify GenuiFenceLayer passes normal JSON fences through and renders GenUI fences natively
  const jsonFenceSlot = fenceSlots.find((s) => s.meta.key === 'json');
  const genuiFenceSlot = fenceSlots.find((s) => s.meta.key === 'agent-genui');
  const fallbackChild = { type: 'pre', props: { children: ['{"hello":1}'] } };
  assert.equal(jsonFenceSlot.comp({ lang: 'json', code: '{"hello":1}', streaming: false, children: fallbackChild }), fallbackChild);
  const validGenuiJson = JSON.stringify({
    protocol: 'agent-genui',
    version: '1.0',
    id: 'g1',
    title: 'Native Test',
    layout: { type: 'stack', gap: 'md' },
    children: [{ id: 'm1', type: 'metric', props: { title: 'Latency', value: '12', unit: 'ms' } }],
  });
  const genuiCardWrapper = genuiFenceSlot.comp({ lang: 'agent-genui', code: validGenuiJson, streaming: false, sessionId: 's1', children: fallbackChild });
  assert.equal(typeof genuiCardWrapper.type, 'function');
  const genuiCardRendered = genuiCardWrapper.type(genuiCardWrapper.props);
  assert.equal(genuiCardRendered.props.className, 'dgen-chat-direct-wrap');

  // Verify genui-html fence renders isolated sandbox canvas iframe
  const htmlFenceSlot = fenceSlots.find((s) => s.meta.key === 'genui-html');
  const htmlCardEl = htmlFenceSlot.comp({ lang: 'genui-html', code: '<div>Canvas Widget</div>', streaming: false, sessionId: 's1' });
  assert.ok(htmlCardEl.props.className.includes('dgen-chat-direct-wrap'));
  assert.ok(htmlCardEl.props.className.includes('dgen-chat-canvas-wrap'));
  const canvasWrapperNode = htmlCardEl.props.children.flat().find((c) => c && c.type && c.type.name === 'ComponentErrorBoundary');
  const canvasInnerCall = canvasWrapperNode.props.children[0];
  const canvasRendered = canvasInnerCall.type(canvasInnerCall.props);
  const iframeNode = canvasRendered.props.children.flat().find((c) => c && c.type === 'iframe');
  assert.equal(iframeNode.props.sandbox, 'allow-scripts');
  assert.ok(iframeNode.props.srcDoc.includes('<div>Canvas Widget</div>'));
  assert.ok(iframeNode.props.srcDoc.includes('Content-Security-Policy'));

  // Verify GenuiToolRow handles both normal results and errors cleanly (no red "全部页签")
  const upsertToolSlot = toolSlots.find((s) => s.meta.key === 'genui_board_upsert');
  const getToolSlot = toolSlots.find((s) => s.meta.key === 'genui_board_get');
  const toolRowRendered = upsertToolSlot.comp({
    toolName: 'genui_board_upsert',
    phase: 'result',
    sessionId: 's1',
    useDisclosure: () => ({ expanded: false, toggle: () => {} }),
    block: {
      callId: 'c1',
      args: { tabId: 'progress', title: '任务进度' },
      content: [{ type: 'text', text: JSON.stringify({ ok: true, title: '任务进度', version: 2, summary: 'ok' }) }],
    },
  });
  assert.equal(toolRowRendered.props.className, 'dgen-tool-row');

  const getErrorRow = getToolSlot.comp({
    toolName: 'genui_board_get',
    phase: 'result',
    sessionId: 's1',
    useDisclosure: () => ({ expanded: false, toggle: () => {} }),
    block: {
      isError: true,
      content: [{ type: 'text', text: 'Failed to read session board' }],
    },
  });
  const getErrorText = getErrorRow.props.children.flat().map((n) => (typeof n === 'string' ? n : JSON.stringify(n))).join(' ');
  assert.ok(getErrorText.includes('Failed to read session board'));
  assert.ok(!getErrorText.includes('全部页签'), 'errored genui_board_get row must not show 全部页签');

  // Evaluate internal helpers in-memory
  const injected = code.replace(
    'return {\n      inject: [\'slots\', \'locale\'],',
    'window.__GENUI_TEST__ = { tryRepairJson, validateModelInput, validateDSL, callBoardApi, openLiveBoardPanel, Renderers, computeNiceScale, CartesianChart, GenuiCanvasWidget, ReactFlowArchitecture, GenuiCardTree, ModelRetryCard, insertRepairDraft, ChatGenuiCard, preparePlot, encodeSheet };\n    return {\n      inject: [\'slots\', \'locale\'],',
  );
  assert.notEqual(injected, code, 'test wrapper replacement should match');
  vm.runInNewContext(injected, sandbox, { filename: 'client-internals.js' });
  const { tryRepairJson, validateModelInput, validateDSL, callBoardApi, openLiveBoardPanel, Renderers, computeNiceScale, CartesianChart, GenuiCanvasWidget, ReactFlowArchitecture, GenuiCardTree, ModelRetryCard, insertRepairDraft, ChatGenuiCard, preparePlot, encodeSheet } = sandbox.window.__GENUI_TEST__;

  // Verify TableCard renders both array-of-arrays (headers + rows) and object-valued cells without [object Object]
  const flattenText = (node) => {
    if (node === null || node === undefined || typeof node === 'boolean') return '';
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(flattenText).join('');
    if (typeof node === 'object') {
      if (typeof node.type === 'function') {
        return flattenText(node.type(node.props || {}));
      }
      return flattenText(node.props?.children);
    }
    return '';
  };
  const tableMatrixText = flattenText(Renderers.table({
    title: '矩阵表格',
    headers: ['服务', 'QPS', '状态'],
    rows: [
      ['gateway', 4200, { label: '🟢 正常' }],
      ['billing', 980, true],
    ],
  }));
  assert.ok(tableMatrixText.includes('gateway'), 'TableCard should render array-of-arrays rows');
  assert.ok(tableMatrixText.includes('🟢 正常'), 'TableCard should unwrap object cell labels');
  assert.ok(!tableMatrixText.includes('[object Object]'), 'TableCard must not render [object Object]');

  const mdInlineText = flattenText(Renderers.markdown({
    content: '支持 **加粗** 与 `inline_code` 渲染',
  }));
  assert.ok(mdInlineText.includes('加粗') && !mdInlineText.includes('**加粗**'), 'MarkdownRenderer should parse inline bold');

  // Verify client.js callBoardApi unwraps { ok: true, value } from connection.rpc.call
  // and registers sidebarRight handle for proactive live-board panel opening
  let rpcTarget = null;
  let openedRightTab = null;
  loadedModule.apply({
    effect(fn) { fn(); },
    locale: ctx.locale,
    slots: ctx.slots,
    inject(deps, fn) {
      if (deps.includes('connection')) {
        fn({
          effect(ef) { ef(); },
          connection: {
            rpc: {
              async call(channel, method, args) {
                rpcTarget = { channel, method, args };
                return { ok: true, value: { sessionId: args.sessionId, activeTabId: 't1', tabs: [{ tabId: 't1', title: 'Demo' }], revision: 1 } };
              },
            },
          },
        });
      }
      if (deps.includes('sidebarRight')) {
        fn({
          effect(ef) { ef(); },
          sidebarRight: {
            openTabIn(sid, kind) { openedRightTab = { sid, kind }; },
          },
        });
      }
    },
  });
  const clientBoard = await callBoardApi('board.get', { sessionId: 'sess-client' });
  assert.deepEqual(rpcTarget, { channel: '/deepseek-genui', method: 'board.get', args: { sessionId: 'sess-client' } });
  assert.equal(clientBoard.tabs.length, 1);
  assert.equal(clientBoard.tabs[0].tabId, 't1');
  assert.equal(openLiveBoardPanel('sess-client'), true);
  assert.deepEqual(openedRightTab, { sid: 'sess-client', kind: 'deepseek-genui-live-board' });

  // 1. Nice-Scale ticks, fluid CartesianChart rendering, default topology mode, title suppression & canvas validation
  const nice = computeNiceScale(0, 12480, 4);
  assert.ok(nice.max >= 12480);
  assert.ok(nice.ticks.every((t) => t % 1000 === 0), `expected clean 1000-multiple ticks for 12480, got ${JSON.stringify(nice.ticks)}`);

  const denseSeries = Array.from({ length: 12 }, (_, idx) => ({
    label: idx === 11 ? '现在' : `${(11 - idx) * 5} 分钟前`,
    value: 8000 + idx * 400,
  }));
  const chartNode = CartesianChart({
    chartType: 'line',
    title: '最近 60 分钟吞吐趋势',
    unit: 'req/s',
    series: denseSeries,
  });
  const findNode = (node, pred) => {
    if (!node || typeof node !== 'object') return null;
    if (pred(node)) return node;
    const ch = Array.isArray(node.props?.children) ? node.props.children : [node.props?.children];
    for (const item of ch.flat(Infinity)) {
      const hit = findNode(item, pred);
      if (hit) return hit;
    }
    return null;
  };
  // Old persisted settings must never start a timer, touch the composer or send messages.
  const editor = { value: 'existing draft', getClientRects: () => [1], focus() {} };
  let writes = 0;
  sandbox.document = {
    activeElement: editor,
    querySelectorAll: () => [editor],
    execCommand(cmd, _, text) {
      assert.equal(cmd, 'insertText');
      writes++;
      editor.value = text;
    },
  };
  sandbox.localStorage = { getItem: () => '{"autoTriggerModelRetry":true}' };
  const invalid = { rawCode: 'invalid', isSettled: true };
  const failure = ChatGenuiCard(invalid);
  assert.equal(failure.type, ModelRetryCard);
  assert.notEqual(ChatGenuiCard({ ...invalid, isSettled: false }).type, ModelRetryCard);
  const card = ModelRetryCard(failure.props);
  assert.equal(writes, 0);
  const fill = findNode(card, n => n.type === 'button' && n.props.children.includes('填入修复指令'));
  await fill.props.onClick();
  assert.equal(editor.value, 'existing draft');
  editor.value = '';
  await fill.props.onClick();
  assert.equal(writes, 1);
  assert.ok(editor.value.includes('agent-genui'));
  // The DSH Lexical composer strips standalone braces on insertText. Use its paste handler.
  const plainEditor = editor;
  plainEditor.value = '';
  plainEditor.hasAttribute = key => key === 'data-lexical-editor';
  sandbox.DataTransfer = class { setData(type, text) { this[type] = text; } };
  sandbox.ClipboardEvent = class { constructor(type, init) { this.type = type; Object.assign(this, init); } };
  plainEditor.dispatchEvent = event => {
    assert.equal(event.type, 'paste');
    plainEditor.value = event.clipboardData['text/plain'];
  };
  const multiline = '测试\n{\n  "ok": true\n}';
  assert.match(await insertRepairDraft(multiline, '结果'), /已填入/);
  assert.equal(plainEditor.value, multiline);
  assert.equal(writes, 1);
  sandbox.document.querySelectorAll = () => [];
  assert.match(await insertRepairDraft('test'), /复制/);
  assert.doesNotMatch(code, /autoTriggerModelRetry|dispatchModelRetryPrompt/);
  delete sandbox.document;
  delete sandbox.localStorage;

  const svgEl = findNode(chartNode, (c) => c.type === 'svg');
  assert.ok(svgEl, 'CartesianChart should render responsive SVG');
  assert.notEqual(svgEl.props.viewBox, '0 0 350 140', 'must not use legacy shrunk viewBox');
  assert.ok(parseInt(svgEl.props.width, 10) >= 600, 'chart SVG width should expand to container width');

  const longLabel = '控制器名称' + 'OceanStor'.repeat(30);
  const longChart = CartesianChart({ series: [{ label: 'A', value: 1 }, { label: longLabel, value: 2 }] });
  const key = findNode(longChart, c => c.type === 'details');
  assert.equal(key.props.open, true);
  assert.ok(JSON.stringify(key).includes(longLabel));
  assert.ok(!JSON.stringify(findNode(longChart, c => c.type === 'svg')).includes(longLabel));
  const longTopology = ReactFlowArchitecture({ tiers: [{ name: 'A', nodes: [longLabel] }] });
  assert.ok(findNode(longTopology, c => c.props?.className === 'dgen-rf-grid vertical'));
  for (const layout of [Renderers.grid({ columns: 3 }), Renderers.split({ ratio: '1fr 2fr' })]) {
    assert.equal(layout.props.className, 'dgen-columns');
    assert.equal(layout.props.style.gridTemplateColumns, undefined);
  }

  const mixedInput = JSON.stringify({ protocol: 'agent-genui', version: '1.0', id: 'mixed', children: [
    { id: 'bad', type: 'chart', props: {} }, { id: 'good', type: 'text', props: { text: 'ok' } }
  ] });
  const mixed = validateModelInput(mixedInput);
  assert.equal(mixed.valid, true);
  assert.equal(mixed.dsl.children[0].type, 'callout');
  assert.equal(mixed.dsl.children[1].props.text, 'ok');
  assert.equal(validateModelInput(mixedInput, { strictMode: true }).valid, false);
  const negativeScale = computeNiceScale(-5, -2);
  assert.equal(negativeScale.max, 0);
  assert.ok(negativeScale.min <= -5);
  const bars = CartesianChart({ chartType: 'bar', series: [-3, 0, 6, null, 'x'] });
  const rects = [];
  findNode(bars, el => { if (el.type === 'rect') rects.push(el.props); });
  assert.equal(rects.length, 3);
  assert.equal(rects[1].height, 0);
  assert.equal(rects[0].y, rects[2].y + rects[2].height);
  assert.ok(Math.abs(rects[0].height * 2 - rects[2].height) < 1e-6);
  const dense = Array.from({ length: 20000 }, (_, i) => i === 440 ? -100 : i === 450 ? 500 : 1);
  const sampled = preparePlot(dense, false, 200);
  assert.ok(sampled.sample.length <= 200);
  assert.ok(sampled.sample.some(item => item.value === -100));
  assert.ok(sampled.sample.some(item => item.value === 500));
  assert.ok(Math.abs(sampled.avg - 20398 / 20000) < 1e-9);
  const scatter = preparePlot([{ x: -5, y: -1 }, { x: 0, y: null }, { x: 3, y: Infinity }], true, 100);
  assert.equal(scatter.skipped, 2);
  assert.equal(scatter.left, -5);
  assert.equal(scatter.min, -1);
  assert.equal(encodeSheet([['a"b', 'a,b', -5, '=1+1']], ','), '"a""b","a,b","-5","\'=1+1"');
  assert.equal(encodeSheet([['a\nb', 'c']], '\t'), 'a b\tc');

  const decimalBar = CartesianChart({
    chartType: 'bar',
    title: '错误率对比',
    unit: '%',
    series: [{ label: '发布前', value: 0.2 }, { label: '发布后', value: 0.05 }],
  });
  const decText = flattenText(decimalBar);
  assert.ok(decText.includes('0.13'), `expected decimal avg 0.13 in header stats, got ${decText}`);
  assert.ok(!decText.includes('>10<') && computeNiceScale(0, 0.2, 4).max <= 0.3, 'small decimal bar chart should not clamp Y scale up to 10');

  const canvasWithVars = GenuiCanvasWidget({ html: '<div class="g-card">Hi</div>' });
  const canvasIframe = findNode(canvasWithVars, (c) => c.type === 'iframe');
  assert.ok(canvasIframe.props.srcDoc.includes('--dsw-alias-bg-layer-1'));
  assert.ok(canvasIframe.props.srcDoc.includes('--surface:var(--dsw-alias-bg-layer-2)'));
  assert.ok(canvasIframe.props.srcDoc.includes('.g-card{'));

  const topoTree = ReactFlowArchitecture({
    title: '四层架构拓扑',
    tiers: [
      { name: '接入层', nodes: ['Web', 'App'] },
      { name: '网关层', nodes: ['WAF', 'API 网关'] },
      { name: '服务层', nodes: ['核心服务'] },
      { name: '数据层', nodes: ['Redis', 'PostgreSQL'] },
    ],
  });
  const topoStr = JSON.stringify(topoTree);
  assert.ok(topoStr.includes('dgen-rf-box'), 'ReactFlowArchitecture should default to interactive topology mode');

  const supSame = GenuiCardTree({
    dsl: { id: 'tab1', title: '系统监控', children: [{ id: 'm1', type: 'metric', props: { title: 'QPS', value: 100 } }] },
    suppressTitle: '系统监控',
  });
  assert.ok(!JSON.stringify(supSame.props.children[0]).includes('系统监控'), 'duplicate tab title should be suppressed inside GenuiCardTree');

  const supDiff = GenuiCardTree({
    dsl: { id: 'tab2', title: '详细监控', children: [{ id: 'm1', type: 'metric', props: { title: 'QPS', value: 100 } }] },
    suppressTitle: '系统监控',
  });
  assert.ok(JSON.stringify(supDiff.props.children[0]).includes('详细监控'), 'distinct card title should remain visible');

  // Verify interactive/canvas DSL node types pass strict validation without downgrade
  for (const [nodeType, props] of [
    ['approval', { title: 'Confirm', command: 'echo ok', riskLevel: 'high' }],
    ['timeline', { title: 'Audit', items: [{ time: '12:00', title: 'Started', status: 'completed' }] }],
    ['checklist', { title: 'Checks', items: [{ id: 'c1', label: 'Lint', checked: true, required: true }] }],
    ['choice', { title: 'Deploy', options: [{ id: 'docker', label: 'Docker' }] }],
    ['canvas', { title: 'Custom App', html: '<div>Canvas</div>' }],
  ]) {
    const check = validateModelInput(JSON.stringify({
      protocol: 'agent-genui',
      version: '1.0',
      id: `test_${nodeType}`,
      layout: { type: 'stack', gap: 'md' },
      children: [{ id: `node_${nodeType}`, type: nodeType, props }],
    }), { strictMode: true });
    assert.equal(check.valid, true, `${nodeType} should pass strict validateModelInput: ${check.error}`);
    assert.equal(check.dsl.children[0].type, nodeType, `${nodeType} must not be downgraded to card`);
  }

  // 2. tryRepairJson must not corrupt comments, trailing commas, or unquoted keys inside string literals
  const tricky = `{
    // external comment
    protocol: "agent-genui",
    children: [
      {
        id: "c1",
        type: "code",
        props: {
          language: "ts",
          code: "// keep comment\\nconst x = { a: 1, };",
        },
      },
    ],
  }`;
  const repaired = JSON.parse(tryRepairJson(tricky));
  assert.equal(repaired.protocol, 'agent-genui');
  assert.equal(repaired.children[0].props.code, '// keep comment\nconst x = { a: 1, };');

  assert.ok(!code.includes('getOfflineDemoImage'));
});

test('evaluateGenuiTrigger detects explicit intents, numeric metrics, and opt-out phrases', () => {
  assert.deepEqual(evaluateGenuiTrigger('帮我对比一下 Redis 和 PostgreSQL 的性能'), {
    remind: true,
    explicit: true,
    optOut: false,
  });
  assert.deepEqual(evaluateGenuiTrigger('昨天 QPS 1200，今天 1850，峰值 2400'), {
    remind: true,
    explicit: false,
    optOut: false,
  });
  assert.deepEqual(evaluateGenuiTrigger('你好，请解释一下什么是闭包'), {
    remind: false,
    explicit: false,
    optOut: false,
  });
  assert.deepEqual(evaluateGenuiTrigger('对比一下两个方案，只要文字不要卡片'), {
    remind: false,
    explicit: false,
    optOut: true,
  });
});

test('createGenuiReminderController injects notice on trigger, respects cooldown, and cleans up on dispose', async () => {
  const controller = createGenuiReminderController({ cooldownTurns: 1 });
  const agent = { id: 'agent-1', session: { header: { origin: 'user' } } };
  const makeMsg = (text, kind = 'user') => ({
    id: 'm1',
    role: 'user',
    source: { kind },
    content: [{ type: 'text', text }],
  });

  // 1. Explicit intent triggers reminder once per turn
  const res1 = await controller.onPreStep(
    { agent, turn: 1, step: 0, signal: new AbortController().signal },
    async () => ({ kind: 'enter', messages: [makeMsg('画一个微服务架构图')] })
  );
  assert.equal(res1.messages.length, 2);
  assert.equal(res1.messages[1].source.kind, 'agent-genui');
  assert.equal(res1.messages[1].source.form, 'notice');

  const comparison = await controller.onPreStep(
    { agent: { id: 'compare' }, turn: 1, step: 0, signal: new AbortController().signal },
    async () => ({ kind: 'enter', messages: [makeMsg('Redis 和 PostgreSQL 哪个更适合我？')] })
  );
  assert.match(comparison.messages.at(-1).content[0].text, /只读 comparison.*不要附加 choice/);

  // Same turn step 1 must not duplicate reminder
  const res1Step2 = await controller.onPreStep(
    { agent, turn: 1, step: 1, signal: new AbortController().signal },
    async () => ({ kind: 'enter', messages: [] })
  );
  assert.equal(res1Step2.messages.length, 0);

  // 2. Implicit numeric trigger sets 1-turn cooldown
  const res2 = await controller.onPreStep(
    { agent, turn: 2, step: 0, signal: new AbortController().signal },
    async () => ({ kind: 'enter', messages: [makeMsg('节点A 120ms, 节点B 240ms, 节点C 380ms')] })
  );
  assert.equal(res2.messages.length, 2);

  // Next turn implicit trigger is suppressed by cooldown
  const res3 = await controller.onPreStep(
    { agent, turn: 3, step: 0, signal: new AbortController().signal },
    async () => ({ kind: 'enter', messages: [makeMsg('CPU 40%, 内存 70%, 磁盘 85%')] })
  );
  assert.equal(res3.messages.length, 1);

  // Explicit trigger still bypasses implicit cooldown
  const res4 = await controller.onPreStep(
    { agent, turn: 4, step: 0, signal: new AbortController().signal },
    async () => ({ kind: 'enter', messages: [makeMsg('帮我做个方案对比')] })
  );
  assert.equal(res4.messages.length, 2);

  // 3. Tool post-execute numeric result triggers reminder on step > 0
  await controller.onToolPostExecute(
    { agent, toolName: 'query_metrics' },
    { content: [{ type: 'text', text: 'p50=12ms p95=45ms p99=120ms' }] },
    async () => ({ kind: 'pass' })
  );
  const res5 = await controller.onPreStep(
    { agent, turn: 5, step: 1, signal: new AbortController().signal },
    async () => ({ kind: 'enter', messages: [] })
  );
  assert.equal(res5.messages.length, 1);
  assert.equal(res5.messages[0].source.kind, 'agent-genui');

  // 4. Subagent is ignored
  const subagent = { id: 'sub-1', session: { header: { origin: 'subagent' } } };
  const subRes = await controller.onPreStep(
    { agent: subagent, turn: 1, step: 0, signal: new AbortController().signal },
    async () => ({ kind: 'enter', messages: [makeMsg('画一个流程图')] })
  );
  assert.equal(subRes.messages.length, 1);

  // 5. Dispose clears state cleanly
  controller.onDisposed({ agent });
});

test('host apply registers pre-step, post-execute, and disposed hooks when ctx.on is available', async () => {
  const events = [];
  const ctx = {
    effect(fn) { fn(); },
    on(event, handler) { events.push({ event, handler }); return () => {}; },
  };
  await applyHost(ctx);
  assert.deepEqual(events.map((e) => e.event), ['agent/pre-step', 'tools/post-execute', 'agent/disposed']);
});

test('createLiveBoardStore manages per-session multi-tab boards and RPC integrates cleanly', async () => {
  const store = createLiveBoardStore({ storageDir: null });
  const sampleDsl = JSON.stringify({
    protocol: 'agent-genui',
    version: '1.0',
    id: 'b1',
    children: [{ id: 'm1', type: 'metric', props: { title: 'QPS', value: '1200' } }],
  });

  // Invalid DSL is rejected
  const bad = store.upsertTab('sess-1', { tabId: 't1', title: 'Bad', dsl: '{' });
  assert.equal(bad.ok, false);

  // Upsert creates v1, second upsert updates in-place to v2
  const r1 = store.upsertTab('sess-1', { tabId: 'metrics', title: '实时指标', dsl: sampleDsl });
  assert.equal(r1.ok, true);
  assert.equal(r1.tab.version, 1);
  assert.equal(r1.activeTabId, 'metrics');

  const r2 = store.upsertTab('sess-1', { tabId: 'metrics', title: '实时指标(新)', dsl: sampleDsl });
  assert.equal(r2.ok, true);
  assert.equal(r2.tab.version, 2);
  assert.equal(r2.tabCount, 1);

  // Session isolation
  assert.equal(store.getBoard('sess-2').tabs.length, 0);
  store.upsertTab('sess-1', { tabId: 'arch', title: '架构图', dsl: sampleDsl });
  assert.equal(store.getBoardSummary('sess-1').length, 2);

  const rev = store.getBoard('sess-1').revision;
  assert.equal(store.updateLayout('sess-1', { tabId: 'metrics', widthPercent: 5 }).ok, false);
  assert.equal(store.updateLayout('sess-1', { tabId: 'arch', targetId: 'unknown' }).ok, false);
  assert.equal(store.getBoard('sess-1').revision, rev);
  assert.equal(store.updateLayout('sess-1', { tabId: 'arch', targetId: 'metrics' }).ok, true);
  assert.equal(store.updateLayout('sess-1', { tabId: 'arch', widthPercent: 75 }).ok, true);
  const moved = store.getBoard('sess-1');
  assert.equal(moved.tabs[0].tabId, 'arch');
  assert.equal(moved.tabs[0].widthPercent, 75);
  assert.equal(moved.activeTabId, 'arch');
  assert.equal(moved.revision, rev + 2);

  // Remove tab updates activeTabId
  const rm = store.removeTab('sess-1', 'arch');
  assert.equal(rm.removed, true);
  assert.equal(rm.activeTabId, 'metrics');

  // Reminder includes live board summary when tabs exist
  const controller = createGenuiReminderController({
    getBoardSummaryImpl: (sid) => store.getBoardSummary(sid),
  });
  const preRes = await controller.onPreStep(
    { agent: { id: 'a1', session: { id: 'sess-1', header: { origin: 'user' } } }, turn: 1, step: 0, signal: new AbortController().signal },
    async () => ({ kind: 'enter', messages: [{ id: 'u1', role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '看看当前指标趋势' }] }] })
  );
  assert.ok(preRes.messages[1].content[0].text.includes('metrics(实时指标(新))'));

  // RPC handler, webServer HTTP fallback & tools via applyHost (with Cordis-style ctx.inject)
  let rpcHandler = null;
  const routes = [];
  const registeredTools = [];
  await applyHost({
    effect(fn) { fn(); },
    inject(deps, fn) {
      const scope = {
        effect(ef) { ef(); },
        tools: { register(tool) { registeredTools.push(tool); return () => {}; } },
        connection: {
          rpc: {
            handle(path, h) { if (path === '/deepseek-genui') rpcHandler = h; return () => {}; },
          },
        },
        webServer: {
          register(route) { routes.push(route); return () => {}; },
        },
      };
      if (deps.every((d) => scope[d])) fn(scope);
    },
  });
  assert.deepEqual(
    registeredTools.map((t) => t.name),
    ['genui_validate', 'genui_board_upsert', 'genui_board_get', 'genui_board_remove']
  );
  assert.ok(typeof rpcHandler === 'function');
  const up = await rpcHandler('board.upsert', { sessionId: 's_rpc', tabId: 'p1', title: '进度', dsl: sampleDsl });
  assert.equal(up.ok, true);
  assert.equal(up.value.ok, true);
  const layout = await rpcHandler('board.layout', { sessionId: 's_rpc', tabId: 'p1', widthPercent: 80 });
  assert.equal(layout.value.ok, true);
  const got = await rpcHandler('board.get', { sessionId: 's_rpc' });
  assert.equal(got.ok, true);
  assert.equal(got.value.tabs.length, 1);
  assert.equal(got.value.tabs[0].tabId, 'p1');
  assert.equal(got.value.tabs[0].widthPercent, 80);

  // End-to-end: model tool writes tab -> HTTP fallback endpoint reads the exact same tab
  const upsertTool = registeredTools.find((t) => t.name === 'genui_board_upsert');
  const toolRes = await upsertTool.execute(
    { tabId: 'progress', title: '任务进度', dsl: sampleDsl },
    { agent: { id: 'sess-e2e' } }
  );
  assert.equal(toolRes.ok, true);
  const httpRoute = routes.find((r) => r.path === '/deepseek-genui/api/board');
  assert.ok(httpRoute);
  let httpBody = '';
  const fakeReq = {
    method: 'POST',
    async *[Symbol.asyncIterator]() {
      yield Buffer.from(JSON.stringify({ method: 'board.get', args: { sessionId: 'sess-e2e' } }));
    },
  };
  const fakeRes = {
    statusCode: 0,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    end(s) { httpBody = s || ''; },
  };
  await httpRoute.handler(fakeReq, fakeRes);
  assert.equal(fakeRes.statusCode, 200);
  const httpJson = JSON.parse(httpBody);
  assert.equal(httpJson.ok, true);
  assert.equal(httpJson.value.tabs.length, 1);
  assert.equal(httpJson.value.tabs[0].tabId, 'progress');

  // Persistence across simulated server restart
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'genui-board-test-'));
  try {
    const storeA = createLiveBoardStore({ storageDir: tmpDir });
    storeA.upsertTab('sess-persist', { tabId: 'p1', title: '持久页签', dsl: sampleDsl });
    const storeB = createLiveBoardStore({ storageDir: tmpDir });
    const restored = storeB.getBoard('sess-persist');
    assert.equal(restored.tabs.length, 1);
    assert.equal(restored.tabs[0].title, '持久页签');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('versioned board updates commit atomically and reject stale or malformed edits', () => {
  const store = createLiveBoardStore({ storageDir: null });
  const write = dsl => store.upsertTab('demo', { tabId: 'test', title: 'Test', dsl: JSON.stringify(dsl) });
  const update = (baseVersion, operations) => write({ protocol: 'agent-genui-update', baseVersion, operations });
  const initial = { children: [
    { id: 'm', type: 'metric', props: { title: 'QPS', value: 0 } },
    { id: 't', type: 'table', props: { rows: [[1]] } },
  ] };
  assert.equal(write(initial).ok, true);
  const patch = { op: 'patch', id: 'm', props: { value: 12 } };
  assert.equal(update(1, [patch, { op: 'remove', id: 'unknown' }]).ok, false);
  assert.equal(store.getBoard('demo').tabs[0].dsl.children[0].props.value, 0);
  const next = update(1, [patch, { op: 'append', id: 't', field: 'rows', values: [[2]] }]);
  assert.equal(next.tab.version, 2);
  assert.deepEqual(next.tab.dsl.children[0].props, { title: 'QPS', value: 12 });
  assert.deepEqual(next.tab.dsl.children[1].props.rows, [[1],[2]]);
  assert.equal(update(1, [patch]).ok, false);
  assert.equal(update(2, [{ op:'replace', id:'m', node:{id:'m',type:'form',props:{fields:[]}} }]).ok, false);
  const result = update(2, [{ op:'replace',id:'m',node:{id:'m',type:'text',props:{text:'done'}} }, {op:'remove',id:'t'}]);
  assert.equal(result.tab.dsl.children.length, 1);
  assert.equal(result.tab.dsl.children[0].type, 'text');
});
