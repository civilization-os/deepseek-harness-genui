import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const esbuild = require('esbuild');
const runtime = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  .replace("    return {\n      inject: ['slots', 'locale'],", "    window.ui = { ChatGenuiCard, PAGE_CSS, LiveBoardTabBody, bind: scope => { conversationScope = scope; } }; return { inject: ['slots', 'locale'],");
const bootstrap = esbuild.buildSync({
  stdin: { contents: `
    window.R = require('react');
    window.root = require('react-dom/client').createRoot(document.querySelector('main'));
    window.__ModuleLoader__ = { load: m => m.factory(id => id === 'react' ? R : null) };
  `, resolveDir: process.cwd() },
  nodePaths: (process.env.NODE_PATH || '').split(process.platform === 'win32' ? ';' : ':').filter(Boolean),
  bundle: true, write: false,
}).outputFiles[0].text;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 980 } });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setContent(`<meta charset="utf-8"><style>
    body{font:14px system-ui;background:var(--bg);color:var(--fg);--fg:#20252e;--bg:white;--line:#dfe3e8;--muted:#616b78}
    body.dark{--fg:#e4e7ec;--bg:#181b20;--line:#383d47;--muted:#a4afbb;color-scheme:dark}
    main{--dsw-alias-bg-layer-1:var(--bg);--dsw-alias-bg-layer-2:var(--bg);--dsw-alias-label-primary:var(--fg);--dsw-alias-label-secondary:var(--muted);--dsw-alias-label-tertiary:var(--muted);--dsw-alias-border-l4:var(--line)}
  </style><main></main><textarea data-composer-input></textarea>`);
  await page.addScriptTag({ content: bootstrap });
  await page.addScriptTag({ content: runtime });
  await page.evaluate(() => {
    document.head.appendChild(document.createElement('style')).textContent = ui.PAGE_CSS;
    const long = 'OceanStor'.repeat(10);
    const make = (type, props, id = type) => ({ id, type, props });
    const dsl = { protocol: 'agent-genui', id: 'demo', version: '1.0', children: [
      make('metric', { title: '存储利用率', value: 62, unit: '%' }),
      make('metric', { title: '控制器数量', value: 12 }, 'count'),
      make('comparison', { recommendedOptionId:'a', options:[{id:'a',name:long},{id:'b',name:'方案 B'}],
        criteria:[{label:'费用', values:{a:0,b:100}}] }),
      make('choice', { options:[{id:'x',label:'缓存',pros:['低延迟']},{id:'y',label:'直读'}] }, 'misclassified'),
      make('choice', { title: '选择巡检范围', options: ['全部设备', '仅异常设备'] }),
      make('form', { title: '分析参数', fields: [
        { name: 'site', label: '站点', required: true }, { name: 'pw', type: 'password', label: '密码' },
        { name: 'level', type: 'select', label: '级别', options: ['全部','紧急'] }] }),
      make('slider', { label: '容量阈值', value: 25 }), make('button', { label: '按阈值分析' }),
      make('checklist', { items: [{label:'网络'}, {label:'备份'}] }),
      make('approval', { command: 'example' }),
      make('grid', { columns: 5, children: [make('text', {text:long}), make('text', {text:long}, 'second')] }),
      make('canvas', { html: '<button onclick="genui.emit(\'inspect\', 42)">Inspect</button>' })
    ] };
    window.board = { sessionId:'test', tabs: [{tabId:'demo', title:'demo', dsl, version:1}], activeTabId:'demo', revision:1 };
    window.fetch = async () => ({ok:true, json:async()=>({ok:true,value:structuredClone(board)})});
    root.render(R.createElement(ui.ChatGenuiCard, { rawCode: JSON.stringify(dsl), isSettled: true }));
  });
  await page.locator('.dgen-choice-opt').first().waitFor();
  for (const dark of [false, true]) for (const width of [320,480,768,1440]) {
    await page.evaluate(({width,dark}) => {
      document.body.classList.toggle('dark',dark);
      document.querySelector('main').style.width = width + 'px';
    }, {width,dark});
    await page.waitForTimeout(300);
    const overflow = await page.locator('main, .dgen-columns, .dgen-interactive, .dgen-choice-opt, .dgen-metric-tile').evaluateAll(els =>
      els.filter(el => el.scrollWidth > el.clientWidth + 2).map(e=> e.className || e.tagName));
    assert.deepEqual(overflow, [], 'overflow at ' + width + ': ' + overflow);
    if (process.env.UI_SHOTS) await page.locator('main').screenshot({ path: process.env.UI_SHOTS + '/' + width + '-' + dark + '.png' });
  }
  const click = text => page.getByText(text, { exact:true }).first().click();
  const comparisons = page.locator('.dgen-comparison-card');
  assert.equal(await comparisons.count(), 2);
  assert.equal(await comparisons.locator('button,input,[role=button]').count(), 0);
  assert.equal(await comparisons.getByText('0', {exact:true}).count(), 1);
  await click('缓存');
  assert.equal(await page.locator('.dgen-result,.dgen-choice-opt.selected').count(), 0);
  await page.getByRole('radio',{name:'全部设备'}).press('ArrowRight');
  assert.equal(await page.getByRole('radio',{name:'仅异常设备'}).getAttribute('aria-checked'),'true');
  assert.equal(await page.locator('.dgen-result').count(),0);
  await click('确认选择');
  assert.match(await page.locator('.dgen-result').innerText(), /仅异常设备/);
  const composer = page.locator('textarea');
  assert.equal(await composer.inputValue(), '');
  await click('填入对话');
  assert.match(await composer.inputValue(), /仅异常设备/);
  await click('关闭');
  await click('预览结果');
  assert.equal(await page.locator('.dgen-result').count(), 0);
  await page.getByLabel('站点').fill('上海');
  await page.getByLabel('密码').fill('private');
  await page.getByLabel('级别').selectOption('紧急');
  await click('预览结果');
  const form = await page.locator('.dgen-result').innerText();
  assert.match(form,/上海/);
  assert.match(form,/紧急/);
  assert.doesNotMatch(form,/private/);
  await click('填入对话');
  assert.match(await composer.inputValue(), /仅异常设备/);
  await click('关闭');
  await page.locator('input[type=range]').press('ArrowRight');
  await click('按阈值分析');
  assert.match(await page.locator('.dgen-result').innerText(),/26/);
  await click('关闭');
  await page.locator('.dgen-checklist-card input').last().check();
  await page.locator('.dgen-checklist-card button').last().click();
  assert.match(await page.locator('.dgen-result').innerText(), /备份/);
  await click('关闭');
  await click('同意');
  assert.match(await page.locator('.dgen-approval-card').innerText(), /未执行/);
  await click('关闭');
  await page.frameLocator('iframe').getByText('Inspect').click();
  assert.match(await page.locator('.dgen-result').innerText(), /42/);
  await page.evaluate(() => root.render(R.createElement(ui.LiveBoardTabBody, {sessionId:'test'})));
  await page.locator('.dgen-board-body').waitFor();
  await page.getByLabel('站点').fill('保留草稿');
  await click('仅异常设备');
  await page.evaluate(() => {
    board.revision++;
    board.tabs[0].version++;
    board.tabs[0].dsl.children[0].props.value = 73;
    window.dispatchEvent(new CustomEvent('dsh-genui:board-updated'));
  });
  await page.getByText('73',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('站点').inputValue(), '保留草稿');
  assert.equal(await page.locator('.dgen-choice-opt.selected').count(), 1);
  const draft = await composer.inputValue();
  await page.evaluate(() => {
    window.sent = [];
    ui.bind({ sessions: { scope: id => ({ get: name => ({ send(text) {
      sent.push({id, name, text});
      return new Promise((resolve, reject) => { window.delivery = { resolve, reject }; });
    } }) }) } });
  });
  await page.getByText('确认选择',{exact:true}).evaluate(el => { el.click(); el.click(); });
  await page.getByText('发送中…',{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(() => sent), [{
    id:'test', name:'conversation', text:'选择巡检范围\n我选择了「仅异常设备」，请按这个选择继续分析。'
  }]);
  await page.evaluate(() => delivery.reject(new Error('offline')));
  await page.getByText('重试发送',{exact:true}).waitFor();
  assert.match(await page.locator('.dgen-result').innerText(), /仅异常设备/);
  assert.equal(await page.evaluate(() => sent.length), 1);
  await click('重试发送');
  await page.evaluate(() => delivery.resolve());
  assert.ok(await page.getByText('已发送',{exact:true}).isDisabled());
  assert.equal(await page.evaluate(() => sent.length), 2);
  assert.equal(await composer.inputValue(), draft);
  assert.equal(await page.locator('.dgen-result').count(), 0);
  await page.addScriptTag({content:readFileSync(new URL('../vendor/mermaid.min.js', import.meta.url),'utf8')});
  await page.evaluate(() => {
    const children = [
      { diagramType:'flowchart', nodes:[{id:'first',label:'采集数据'},{id:'next',label:'关联故障类型和历史工单'},{id:'end',label:'归档'}] },
      { diagramType:'flowchart', nodes:[
        {id:'a',label:'采集 OceanStor 控制器信息和存储池容量指标'},
        {id:'b',shape:'diamond',label:'是否超过连续三个采集周期的响应时间阈值？'},
        {id:'c',label:'发送通知并关联故障管理系统中的历史工单'}
      ], edges:[{from:'a',to:'b',label:'数据采集成功后进行告警规则匹配'},{from:'b',to:'c',label:'超过阈值'}] },
      { mermaidCode:'flowchart TD\n A["节点第一行<br/>第二行说明内容很长，需要确保没有文字被挡住"] -->|多行分支<br/>确认并继续| B["OceanStorControllerPerformanceMetricsStatus_0123456789"]' }
    ].map((props,i)=>({type:'diagram',id:'diagram'+i,props}));
    const dsl = {id:'flow',protocol:'agent-genui',version:'1.0',children};
    root.render(R.createElement(ui.ChatGenuiCard,{rawCode:JSON.stringify(dsl),isSettled:true}));
  });
  const diagrams = page.locator('.dgen-mermaid-output svg');
  await diagrams.nth(1).waitFor();
  for (const width of [340,760]) {
    await page.locator('main').evaluate((el,w)=>el.style.width=w+'px',width);
    const steps = await page.locator('.dgen-flow-steps li').evaluateAll(els=>els.map(el=>[el.offsetTop,el.lastElementChild.scrollWidth<=el.clientWidth+1 && el.parentElement.scrollWidth<=el.parentElement.clientWidth+1]));
    assert.equal(steps.length,3);
    assert.ok(steps.every(([,fits])=>fits));
    assert.equal(new Set(steps.map(([top])=>top)).size,width===340 ? 3 : 1);
    const results = await diagrams.evaluateAll(svgs=>svgs.map(svg=>{
      const bounds = svg.getBoundingClientRect();
      const labels = Array.from(svg.querySelectorAll('.node text,.edgeLabel text'));
      return labels.length > 0 && labels.every(label=>{
        const r = label.getBoundingClientRect();
        return r.height >= 10 && r.left >= bounds.left && r.right <= bounds.right &&
          r.top >= bounds.top && r.bottom <= bounds.bottom;
      });
    }));
    assert.deepEqual(results,[true,true]);
    assert.equal(await diagrams.first().evaluate(svg=>svg.clientWidth <= svg.parentElement.clientWidth),true);
    assert.equal(await diagrams.nth(1).evaluate(svg=>{
      const box=svg.parentElement;
      box.scrollLeft=box.scrollWidth;
      return svg.getBoundingClientRect().right <= box.getBoundingClientRect().right+1;
    }),true);
  }
  assert.deepEqual(errors, []);
  await page.evaluate(() => {
    const series = ['华北生产环境主存储控制器','上海容灾中心备份存储池','OceanStor_Controller_03_Production','广州测试环境存储池','西安归档存储节点'].map((label,i)=>({label,value:[72,45,90,36,52][i]}));
    const children = [
      {chartType:'bar', title:'各存储节点容量使用率', unit:'%',series},
      {chartType:'bar', title:'控制器负载', series:['WWWWWWWWWWWW','一号控制器','二号控制器','WWWWWWWWWWW'].map((label,i)=>({label,value:20+i*5}))},
      {chartType:'radar', title:'健康度评估',series},
      {chartType:'donut', title:'容量分布', series,centerLabel:'华北生产环境主存储控制器容量总和'},
      {chartType:'gauge', title:'累计吞吐量',value:12345678,unit:' MB/s',max:20000000},
      {chartType:'scatter', title:'采样分布',points:[{x:10000000,y:5},{x:10000005,y:8}]},
      {chartType:'line', title:'延迟',series},
      {chartType:'area', title:'负载变化',series},
      {chartType:'pie', title:'分布',series},
      {chartType:'heatmap',title:'访问热度',dataset:[[10,20,30],[60,90]],xLabels:['工作日上午','工作日下午','非工作时间'],yLabels:['生产存储控制器','归档备份系统']},
      {chartType:'bar', title:'短标签',series:[{label:'一月',value:20},{label:'二月',value:-30}]}
    ].map((props,i)=>({type:'chart',props,id:'chart'+i}));
    const dsl={id:'plots',version:'1.0',protocol:'agent-genui',children};
    root.render(R.createElement(ui.ChatGenuiCard,{rawCode:JSON.stringify(dsl),isSettled:true}));
  });
  await page.locator('.dgen-chart-block').first().waitFor();
  for(const dark of [false,true]) for(const width of [320,480,760,1440]){
    await page.evaluate(d=>document.body.classList.toggle('dark',d),dark);
    await page.locator('main').evaluate((el,w)=>el.style.width=w+'px',width);
    await page.waitForTimeout(220);
    const conflicts = await page.locator('.dgen-chart-block').evaluateAll(plots=>plots.flatMap((plot,i)=>{
      const errors=[];
      if(plot.scrollWidth>plot.clientWidth+1) errors.push(i+' overflow');
      for(const svg of plot.querySelectorAll('svg')){
        const box=svg.getBoundingClientRect(),seen=[];
        for(const text of svg.querySelectorAll('text')){
          const r=text.getBoundingClientRect();
          if(r.left<box.left-1||r.right>box.right+1||r.bottom>box.bottom+1||r.top<box.top-1) errors.push(i+' clipped '+text.textContent);
          if(seen.some(b=>b.left<r.right&&b.right>r.left&&b.top<r.bottom&&b.bottom>r.top))errors.push(i+' collision '+text.textContent);
          seen.push(r);
        }
      }
      return errors;
    }));
    assert.deepEqual(conflicts, [], 'chart bounds at ' + width + ': ' + conflicts);
    assert.equal(await page.locator('.dgen-chart-block').count(),11);
    assert.equal(await page.locator('.dgen-heatmap-ylabel').first().innerText(),'生产存储控制器');
    assert.equal(await page.locator('.dgen-heatmap-hcell').count(),3);
    assert.equal(await page.locator('.dgen-chart-block').last().locator('.dgen-bar-rows').count(),0);
    if (width === 320) {
      const chart = page.locator('.dgen-chart-block').first();
      assert.equal(await chart.locator('.dgen-bar-rows rect').count(),10);
      if (process.env.UI_SHOTS) await chart.screenshot({path:process.env.UI_SHOTS+'/bars-'+dark+'.png'});
    }
  }
  await page.locator('.dgen-tools summary').first().click();
  await click('放大');
  assert.match(await page.locator('.dgen-tools summary').first().innerText(),/125%/);
  await page.evaluate(() => {
    const children = [
      ['chart',{chartType:'heatmap',dataset:[]}],['chart',{chartType:'radar',series:[]}],
      ['diagram',{diagramType:'architecture'}],['diagram',{diagramType:'mermaid'}],
      ['imageGallery',{}],['jsonViewer',{}],['terminal',{}],['treeView',{}],['diffViewer',{}],
      ['video',{}],['audio',{src:'javascript:invalid'}],['jsonViewer',{data:false}],
      ['audio',{src:'./sample.wav'}],['chart',{chartType:'gauge',value:0}],
      ['diagram',{diagramType:'architecture',tiers:[{name:'A',nodes:['N1']},{name:'B',nodes:['N2']}]}]
    ].map(([type,props],i)=>({id:'empty'+i,type,props}));
    const dsl={id:'check',protocol:'agent-genui',version:'1.0',children};
    root.render(R.createElement(ui.ChatGenuiCard,{rawCode:JSON.stringify(dsl),isSettled:true}));
  });
  await page.locator('audio[controls]').waitFor();
  assert.equal(await page.locator('audio').count(),1);
  assert.equal(await page.locator('audio').getAttribute('preload'),'none');
  assert.equal(await page.getByText('暂无可展示的数据',{exact:true}).count(),4);
  assert.equal(await page.locator('.dgen-rf-svg path[marker-end], .dgen-heatmap-cell,video,.dgen-terminal-line').count(),0);
  assert.equal(await page.locator('.dgen-tools').count(),2);
  assert.match(await page.locator('.dgen-json-card').innerText(),/false/);
  assert.equal(await page.locator('.dgen-chart-block text').textContent(),'0');
  assert.deepEqual(errors, []);
  await page.evaluate(children=>{
    const dsl={id:'review',protocol:'agent-genui',version:'1.0',children};
    root.render(R.createElement(ui.ChatGenuiCard,{rawCode:JSON.stringify(dsl),isSettled:true}));
  },[
  {
    "type": "comparison",
    "id": "cmp",
    "props": {
      "title": "存储扩容方案对比",
      "recommendedOptionId": "a",
      "recommendationReason": "现有机柜还有空位，优先在线加盘，可避开业务迁移窗口。",
      "options": [
        {
          "id": "a",
          "name": "在线加盘",
          "pros": [
            "沿用现有存储池"
          ],
          "cons": [
            "受机柜余量限制"
          ]
        },
        {
          "id": "b",
          "name": "新建存储池",
          "pros": [
            "独立规划性能与容量"
          ],
          "cons": [
            "需要迁移业务数据"
          ]
        }
      ],
      "criteria": [
        {
          "label": "预计耗时",
          "values": {
            "a": "2 小时",
            "b": "1 天"
          }
        },
        {
          "label": "可用容量",
          "values": {
            "a": "24 TB",
            "b": "48 TB"
          }
        }
      ]
    }
  },
  {
    "type": "form",
    "id": "cfg",
    "props": {
      "title": "巡检参数",
      "fields": [
        {
          "name": "site",
          "label": "站点",
          "type": "text",
          "required": true,
          "placeholder": "输入站点名称"
        },
        {
          "name": "range",
          "label": "统计周期",
          "type": "select",
          "options": [
            "最近 24 小时",
            "最近 7 天",
            "最近 30 天"
          ],
          "defaultValue": "最近 7 天"
        },
        {
          "name": "scope",
          "label": "检查范围",
          "type": "radio",
          "defaultValue": "全部设备",
          "options": [
            "全部设备",
            "仅异常设备"
          ]
        }
      ],
      "resetText": "重置"
    }
  },
  {
    "type": "checklist",
    "id": "tasks",
    "props": {
      "title": "扩容前检查",
      "items": [
        {
          "id": "a",
          "label": "核对磁盘型号与可用槽位",
          "checked": true,
          "required": true
        },
        {
          "id": "b",
          "label": "确认最近一次备份可恢复",
          "note": "核对恢复演练记录和备份时间。",
          "required": true
        },
        {
          "id": "c",
          "label": "通知业务负责人"
        }
      ]
    }
  }
]);
  const table = page.getByRole('table',{name:'存储扩容方案对比'});
  await table.waitFor();
  assert.equal(await table.locator('button,input').count(),0);
  assert.match(await table.getByRole('row',{name:/预计耗时/}).innerText(),/2 小时.*1 天/);
  for (const width of [320,480,760]) {
    await page.locator('main').evaluate((el,w)=>el.style.width=w+'px',width);
    const grid = page.locator('.dgen-form-fields');
    assert.equal(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),width===320?1:2);
    assert.ok(await page.locator('main,.dgen-form-group,.dgen-checklist-item,.dgen-compare-scroll').evaluateAll(els=>els.every(e=>e.scrollWidth<=e.clientWidth+1)));
  }
  await click('预览结果');
  assert.equal(await page.locator('.dgen-result').count(),0);
  await page.getByLabel('站点').fill('上海');
  await click('仅异常设备');
  await click('预览结果');
  assert.match(await page.locator('.dgen-result').innerText(),/仅异常设备/);
  await click('重置');
  assert.equal(await page.getByLabel('站点').inputValue(),'');
  assert.equal(await page.locator('.dgen-result').count(),0);
  const submitChecks = page.getByRole('button',{name:'整理结果'});
  assert.ok(await submitChecks.isDisabled());
  await click('确认最近一次备份可恢复');
  await submitChecks.click();
  assert.match(await page.locator('.dgen-result').innerText(),/2 \/ 3 项完成/);
  await click('通知业务负责人');
  assert.equal(await page.locator('.dgen-result').count(),0);
  assert.deepEqual(errors, []);
  console.log('PASS: 8 layout checks, 8 chart layouts, user actions, sandbox, incremental refresh, flowchart labels, empty states and media');
} finally { await browser.close(); }
