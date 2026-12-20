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

test('client factory loads cleanly, uses strict Mermaid + data-ds-dark-theme, and presets pass validation', async () => {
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
  assert.equal(registeredSlots.length, 4);
  const mainSlot = registeredSlots.find((s) => s.meta.name === 'main');
  const rightBodySlot = registeredSlots.find((s) => s.meta.name === 'sidebar.right.pane.tab');
  const rightTitleSlot = registeredSlots.find((s) => s.meta.name === 'sidebar.right.pane.tab.title');
  assert.ok(mainSlot);
  assert.ok(rightBodySlot);
  assert.ok(rightTitleSlot);

  // Render GenuiPage and ensure no runtime errors
  const pageEl = mainSlot.comp({ t: ctx.locale.bind('deepseek-genui') });
  assert.equal(pageEl.props.className, 'dgen-page');

  // Evaluate internal helpers in-memory to verify ALL presets and tryRepairJson
  const injected = code.replace(
    'return {\n      inject: [\'slots\', \'locale\'],',
    'window.__GENUI_TEST__ = { PRESET_CATEGORIES, tryRepairJson, validateModelInput, validateDSL, getOfflineDemoImage, callBoardApi };\n    return {\n      inject: [\'slots\', \'locale\'],',
  );
  assert.notEqual(injected, code, 'test wrapper replacement should match');
  vm.runInNewContext(injected, sandbox, { filename: 'client-internals.js' });
  const { PRESET_CATEGORIES, tryRepairJson, validateModelInput, validateDSL, getOfflineDemoImage, callBoardApi } = sandbox.window.__GENUI_TEST__;

  // Verify client.js callBoardApi unwraps { ok: true, value } from connection.rpc.call
  let rpcTarget = null;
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
    },
  });
  const clientBoard = await callBoardApi('board.get', { sessionId: 'sess-client' });
  assert.deepEqual(rpcTarget, { channel: '/deepseek-genui', method: 'board.get', args: { sessionId: 'sess-client' } });
  assert.equal(clientBoard.tabs.length, 1);
  assert.equal(clientBoard.tabs[0].tabId, 't1');

  // 1. Every single preset across all categories must pass validateModelInput + validateDSL
  let totalPresets = 0;
  for (const cat of PRESET_CATEGORIES) {
    for (const item of cat.items) {
      totalPresets++;
      const res = validateModelInput(JSON.stringify(item.dsl));
      assert.equal(res.valid, true, `Preset ${cat.id}/${item.id} failed validateModelInput: ${res.error}`);
      const dslVal = validateDSL(res.dsl);
      assert.equal(dslVal.valid, true, `Preset ${cat.id}/${item.id} failed validateDSL: ${JSON.stringify(dslVal.issues)}`);
    }
  }
  assert.ok(totalPresets >= 35, `Expected >=35 presets across categories, got ${totalPresets}`);
  assert.ok(PRESET_CATEGORIES.some((c) => c.id === 'cat-composite'), 'should include composite dashboard category');

  // Verify newly added approval, timeline, and checklist pass without fallback downgrade
  for (const [nodeType, props] of [
    ['approval', { title: 'Confirm', command: 'echo ok', riskLevel: 'high' }],
    ['timeline', { title: 'Audit', items: [{ time: '12:00', title: 'Started', status: 'completed' }] }],
    ['checklist', { title: 'Checks', items: [{ id: 'c1', label: 'Lint', checked: true, required: true }] }],
    ['choice', { title: 'Deploy', options: [{ id: 'docker', label: 'Docker' }] }],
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

  // 3. getOfflineDemoImage escapes XML characters safely
  const dataUri = getOfflineDemoImage('A & B <test>', 'sub "quote"', '#3b82f6');
  const decodedSvg = decodeURIComponent(dataUri.replace('data:image/svg+xml;utf8,', ''));
  assert.ok(decodedSvg.includes('A &amp; B &lt;test&gt;'));
  assert.ok(decodedSvg.includes('sub &quot;quote&quot;'));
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
  const got = await rpcHandler('board.get', { sessionId: 's_rpc' });
  assert.equal(got.ok, true);
  assert.equal(got.value.tabs.length, 1);
  assert.equal(got.value.tabs[0].tabId, 'p1');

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
