import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { validateGenuiDSL, apply as applyHost, evaluateGenuiTrigger, createGenuiReminderController } from '../index.js';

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
  assert.equal(registered.routes.length, 1);
  assert.equal(registered.routes[0].path, '/deepseek-genui/vendor');
});

test('client factory loads cleanly, uses strict Mermaid + data-ds-dark-theme, and presets pass validation', () => {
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
  assert.equal(registeredSlots.length, 2);
  const mainSlot = registeredSlots.find((s) => s.meta.name === 'main');
  assert.ok(mainSlot);

  // Render GenuiPage and ensure no runtime errors
  const pageEl = mainSlot.comp({ t: ctx.locale.bind('deepseek-genui') });
  assert.equal(pageEl.props.className, 'dgen-page');

  // Evaluate internal helpers in-memory to verify ALL presets and tryRepairJson
  const injected = code.replace(
    'return {\n      inject: [\'slots\', \'locale\'],',
    'window.__GENUI_TEST__ = { PRESET_CATEGORIES, tryRepairJson, validateModelInput, validateDSL, getOfflineDemoImage };\n    return {\n      inject: [\'slots\', \'locale\'],',
  );
  assert.notEqual(injected, code, 'test wrapper replacement should match');
  vm.runInNewContext(injected, sandbox, { filename: 'client-internals.js' });
  const { PRESET_CATEGORIES, tryRepairJson, validateModelInput, validateDSL, getOfflineDemoImage } = sandbox.window.__GENUI_TEST__;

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
