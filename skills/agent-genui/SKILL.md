---
name: agent-genui
description: 图表可视化与交互组件引擎。生成基于 agent-genui 协议的交互式卡片、图表、架构拓扑、方案对比与交互表单，聊天对话流将自动就地渲染。
whenToUse: 当回答包含多组可比较数值(≥3个)、趋势变化、占比分布、步骤流程(≥3步)、架构拓扑、时序交互、多方案对比、事件时间线、核验清单或交互表单时使用。
source: bundled
---

# Agent GenUI 交互卡片生成规范指南

`@civilization/deepseek-genui` 为 DeepSeek Harness (DSH) 提供了原生的 Generative UI 运行时与聊天流内就地渲染能力。

当你输出被 ```agent-genui 代码块包裹的标准 JSON DSL 时，DSH 聊天流会自动拦截该代码块并原地渲染为高保真、可交互的活体卡片（支持图表 Tooltip 悬停、React Flow 拓扑拖拽与缩放、表单填写、方案采纳提交等）。

当你需要突破标准 JSON 卡片积木限制（例如构建多维筛选联动面板、物理/算法模拟器或强交互微应用），也可以在 DSL 中使用 `type: "canvas"`（传入 `props.html`），或直接输出 ```genui-html 代码块；沙箱已完整注入宿主 `--dsw-alias-*` 主题令牌、语义变量（`--bg`、`--surface`、`--border`、`--text`、`--text-secondary`、`--primary`、`--success`、`--warn`、`var(--danger)`）及内置类（`.g-card` / `.g-btn` / `.g-range` / `.g-badge` 等），`ResizeObserver` 自动适配高度，并支持 `window.genui?.emit(actionId, payload)` 交互回传。**注意**：严禁在 `genui-html` 中硬编码 `#ffffff` / `white` 等纯白底色，应始终使用透明底或 `var(--surface)` / `.g-card` 自动适配暗黑与浅色主题；能用标准 `metric` / `chart` / `table` 表达的常规看板优先用结构化 `agent-genui` 以获得最快流式首屏速度。

---

## 📌 输出规范（格式与约束）

在回复用户时，请先输出简明扼要的结论或文字说明，然后**直接输出包裹在 ```agent-genui 代码块中的完整 JSON 描述**：

```agent-genui
{
  "protocol": "agent-genui",
  "version": "1.0",
  "id": "ui_cluster_report",
  "title": "生产集群全景分析与健康度看板",
  "layout": { "type": "stack", "gap": "md" },
  "children": [
    ...
  ]
}
```

### 顶级根结构字段
- `protocol`: 固定为 `"agent-genui"`（必须字段）
- `version`: 固定为 `"1.0"`（必须字段）
- `id`: 全局唯一标识，例如 `"ui_order_stats"`（必须字段）
- `title`: 卡片顶部显示的标题名称（可选）
- `layout`: 布局容器，`{ "type": "stack" | "grid" | "row", "gap": "sm" | "md" | "lg" }`（必须字段）
- `children`: 组件节点数组（必须字段）

每个子组件节点必须包含：
- `id`: 节点内唯一标识（例如 `"metric_1"`、`"chart_cpu"`）
- `type`: 组件类型名称（见下方组件速查表）
- `props`: 传递给该组件的属性配置对象

---

## 🎨 核心组件清单与典型模板

### 1. 指标看板（`type: "metric"`）
用于关键 KPI、统计指标、趋势变化展示：
```json
{
  "id": "m1",
  "type": "metric",
  "props": {
    "title": "当前 QPS 吞吐",
    "value": "12,480",
    "unit": "req/s",
    "change": "+18.2%",
    "changeType": "up"
  }
}
```
*`changeType` 可选：`"up"`（绿色增长）、`"down"`（橙/红下降）、`"neutral"`（持平）。*

---

### 2. 统计图表（`type: "chart"`）
支持完整的笛卡尔坐标系、数值网格、刻度标签、单位显示与鼠标悬停数值 Tooltip：
```json
{
  "id": "c1",
  "type": "chart",
  "props": {
    "chartType": "line",
    "title": "24小时吞吐趋势走势图",
    "yAxisUnit": "req/s",
    "series": [
      { "label": "00:00", "value": 3200 },
      { "label": "04:00", "value": 1800 },
      { "label": "08:00", "value": 7500 },
      { "label": "12:00", "value": 12480 },
      { "label": "16:00", "value": 11200 },
      { "label": "20:00", "value": 9800 }
    ],
    "target": 15000
  }
}
```
*`chartType` 支持：*
- `line` / `bar` / `area` / `pie` / `donut` / `radar`：使用 `series: [{ label, value }]`
- `scatter`：使用 `points: [{ x, y, label? }]`
- `heatmap`：使用 `dataset: number[][]`、`xLabels: string[]`、`yLabels: string[]`
- `gauge`：使用 `value: number`、`max?: number`、`unit?: string`、`target?: number`

---

### 3. 分布式系统架构拓扑（`type: "diagram"`, `diagramType: "architecture"`）
**同时支持 React Flow 画布与 Mermaid 分层视图**，支持端口光晕、节点悬停微动与动态光流虚线：
```json
{
  "id": "arch1",
  "type": "diagram",
  "props": {
    "diagramType": "architecture",
    "title": "现代端到端服务分层拓扑架构",
    "tiers": [
      { "name": "接入层 (Client & CDN)", nodes: ["Web 宿主", "移动端 App", "桌面端 DSH"] },
      { "name": "网关安全层 (API Gateway)", nodes: ["WAF 防护", "Kong 网关", "OAuth2 鉴权中心"] },
      { "name": "核心服务层 (Core Services)", nodes: ["Agent Runtime", "GenUI 渲染服务", "任务编排器"] },
      { "name": "存储与缓存 (Storage & DB)", nodes: ["Redis 缓存", "PostgreSQL", "向量数据库"] }
    ]
  }
}
```

---

### 4. 业务链路流程图（`type: "diagram"`, `diagramType: "flowchart"`）
基于 Mermaid 10.x 离线引擎编译，节点 ID 严禁使用 `end`、`subgraph` 等保留字（推荐使用 `success`、`node_1` 等）：
```json
{
  "id": "flow1",
  "type": "diagram",
  "props": {
    "diagramType": "flowchart",
    "direction": "LR",
    "nodes": [
      { "id": "start", "label": "用户发起请求" },
      { "id": "auth", "label": "鉴权与限流" },
      { "id": "exec", "label": "扣减库存" },
      { "id": "success", "label": "回包成功" }
    ],
    "edges": [
      { "from": "start", "to": "auth" },
      { "from": "auth", "to": "exec" },
      { "from": "exec", "to": "success" }
    ]
  }
}
```

---

### 5. 交互时序图（`type: "diagram"`, `diagramType: "sequence"`）
带有角色生命线、同步与异步返回箭头的时序图：
```json
{
  "id": "seq1",
  "type": "diagram",
  "props": {
    "diagramType": "sequence",
    "actors": ["User", "Gateway", "DeepSeekAgent", "Database"],
    "steps": [
      { "from": "User", "to": "Gateway", "msg": "发起查询分析" },
      { "from": "Gateway", "to": "DeepSeekAgent", "msg": "调度推理任务" },
      { "from": "DeepSeekAgent", "to": "Database", "msg": "读取知识库" },
      { "from": "Database", "to": "DeepSeekAgent", "msg": "返回上下文数据" },
      { "from": "DeepSeekAgent", "to": "User", "msg": "渲染 GenUI 卡片" }
    ]
  }
}
```

---

### 6. 决策方案对比（`type: "comparison"`）
只读展示。用户问“对比 A 和 B”“哪个好”“帮我选一个”时，直接给出分析和建议，不要追问用户选择，也不要附加 choice。推荐标记可选。只有用户要求“比较后让我选”时才另加一张 choice。
```json
{
  "id": "comp1",
  "type": "comparison",
  "props": {
    "options": [
      {
        "id": "opt_a",
        "name": "方案 A (Redis 缓存加速)",
        "score": 95,
        "pros": ["极低读写延迟 (<2ms)", "高并发承载能力强", "支持丰富数据结构"],
        "cons": ["内存成本较高", "需处理持久化落盘策略"]
      },
      {
        "id": "opt_b",
        "name": "方案 B (PostgreSQL 直读)",
        "score": 82,
        "pros": ["强一致性事务 ACID", "成本相对可控", "开箱即用无额外组件"],
        "cons": ["高并发热点读易造成连接池打满", "P99 延迟较高"]
      }
    ],
    "criteria": [{"label":"运维成本","values":{"opt_a":"额外维护缓存","opt_b":"复用数据库"}}],
    "recommendedOptionId": "opt_a",
    "recommendationReason": "面对 P99 毫秒级高吞吐要求，方案 A 在读性能与吞吐瓶颈突破上具备显著优势。"
  }
}
```

---

### 7. 数据表格（`type: "table"`）
支持列定义、字段映射与自动斑马纹排版：
```json
{
  "id": "tbl1",
  "type": "table",
  "props": {
    "title": "活跃微服务节点清单",
    "columns": [
      { "key": "service", "title": "服务名称" },
      { "key": "instances", "title": "实例数" },
      { "key": "qps", "title": "实时 QPS" },
      { "key": "status", "title": "运行状态" }
    ],
    "data": [
      { "service": "order-service", "instances": "8", "qps": "4,200", "status": "🟢 正常" },
      { "service": "auth-center", "instances": "4", "qps": "1,850", "status": "🟢 正常" },
      { "service": "payment-gateway", "instances": "6", "qps": "2,100", "status": "🟡 轻度告警" }
    ]
  }
}
```

---

### 8. 任务进展流水线（`type: "taskPlan"`）
支持完成度百分比动态计算、完成/进行中/待处理状态圆点：
```json
{
  "id": "plan1",
  "type": "taskPlan",
  "props": {
    "items": [
      { "id": "t1", "label": "环境准备与凭证鉴权", "status": "completed" },
      { "id": "t2", "label": "分析业务数据与异常日志", "status": "completed" },
      { "id": "t3", "label": "编译并验证 GenUI 模板", "status": "running", "details": "正在流式挂载视图组件..." },
      { "id": "t4", "label": "输出最终决策建议", "status": "pending" }
    ]
  }
}
```

---

### 9. 开发者 UI：代码 Diff 对比（`type: "diffViewer"` 或 `type: "diff"`）
支持 Git 级文件修改对比（绿底增加、红底删除），支持传入 `diffText` 或 `oldCode` + `newCode`：
```json
{
  "id": "diff1",
  "type": "diffViewer",
  "props": {
    "title": "配置变更审查 (Diff Viewer)",
    "filename": "application-prod.yml",
    "oldHeader": "原配置 (v1.0)",
    "newHeader": "新配置 (v1.1)",
    "oldCode": "server:\n  port: 8080\n  timeout: 30s\n  max-connections: 1000",
    "newCode": "server:\n  port: 8080\n  timeout: 60s\n  max-connections: 5000\n  enable-keepalive: true"
  }
}
```

---

### 10. 结构化概览卡片（`type: "card"`）
支持条目清单、图标、分类标签与详细说明（如巡检摘要、方案总览）：
```json
{
  "id": "card_summary",
  "type": "card",
  "props": {
    "title": "核心服务健康巡检",
    "items": [
      {
        "icon": "🟢",
        "title": "API Gateway 网关集群",
        "tags": ["6/6 在线", "P99 14ms"],
        "description": "路由转发与限流模块运行平稳，无异常熔断。"
      },
      {
        "icon": "🟡",
        "title": "Billing Worker 结算队列",
        "tags": ["3/4 在线", "队列堆积 120"],
        "description": "检测到轻微慢查询波动，建议关注数据库连接池水位。"
      }
    ]
  }
}
```

---

### 11. 交互表单控件（`type: "form"` / `button` / `slider` / `select` / `switch` / `datePicker`）
用于向用户收集参数，支持滑块、下拉框、开关、日期选择与提交按钮：
```json
{
  "id": "f1",
  "type": "form",
  "props": {
    "title": "参数调优控制器",
    "submitText": "立即应用配置",
    "fields": [
      { "name": "concurrency", "label": "最大并发线程数", "type": "number", "placeholder": "16" },
      { "name": "logLevel", "label": "日志级别", "type": "select", "options": [
        { "label": "INFO", "value": "info" },
        { "label": "DEBUG", "value": "debug" },
        { "label": "WARN", "value": "warn" }
      ]}
    ]
  }
}
```

---

### 12. 提示与告警框（`type: "callout"`）& 折叠面板（`type: "accordion"`）
`callout` 支持 `tone: "info" | "success" | "warning" | "danger"`：
```json
{
  "id": "co1",
  "type": "callout",
  "props": {
    "tone": "warning",
    "title": "风险提示",
    "message": "支付网关 P99 延迟上升 18%，建议检查上游连接池设置。"
  }
}
```
`accordion` 用于可折叠 FAQ / 分段详情（`items: [{ title, content }]`）。

---

### 13. 运维/高风险操作审批（`type: "approval"`）
用于远程命令、生产发布、变更操作的人工确认（`riskLevel: "high" | "medium" | "low"`）：
```json
{
  "id": "appr1",
  "type": "approval",
  "props": {
    "title": "生产集群 Nginx 配置重载确认",
    "riskLevel": "high",
    "summary": "将在 prod-gateway-01 上校验并热重载反向代理配置。",
    "command": "ssh prod-gateway-01 \"sudo nginx -t && sudo systemctl reload nginx\"",
    "impact": ["影响节点：prod-gateway-01", "变更文件：/etc/nginx/conf.d/upstream.conf"],
    "approveLabel": "批准执行",
    "rejectLabel": "拒绝操作"
  }
}
```

---

### 14. 事件时间线（`type: "timeline"`）& 核验检查清单（`type: "checklist"`）
- `timeline` 用于故障排查复盘、发布轨迹与审计事件（`status: "completed" | "running" | "warning" | "failed" | "pending"`）：
```json
{
  "id": "tl1",
  "type": "timeline",
  "props": {
    "title": "故障处置时间线",
    "items": [
      { "id": "e1", "time": "21:14:02", "title": "触发延迟告警", "description": "P99 突破 350ms", "status": "warning", "actor": "Prometheus" },
      { "id": "e2", "time": "21:15:18", "title": "定位慢查询并限流", "description": "批处理并发已下调至 4", "status": "completed", "actor": "DeepSeek Agent" }
    ]
  }
}
```
- `checklist` 用于上线前核验、自检清单（支持进度计算、必选项校验与提交确认）：
```json
{
  "id": "chk1",
  "type": "checklist",
  "props": {
    "title": "上线前安全核验清单",
    "confirmLabel": "提交核验状态",
    "items": [
      { "id": "c1", "label": "已完成配置语法校验", "checked": true, "required": true, "tag": "必选" },
      { "id": "c2", "label": "已完成备份快照", "checked": false, "required": true, "tag": "必选" }
    ]
  }
}
```

---

### 15. 开发者辅助视图（`jsonViewer` / `treeView` / `terminal`）
- `jsonViewer`：`{ "title": "协议结构", "data": { ... } }`
- `treeView`：`{ "title": "目录结构", "nodes": [{ "name": "src", "type": "folder", "children": [...] }] }`
- `terminal`：`{ "title": "执行日志", "logs": [{ "type": "command", "text": "$ npm test" }, { "type": "success", "text": "PASS" }] }`
- `diagram` 还支持 `diagramType: "er"`（`entities`, `relations`）与 `diagramType: "stateMachine"`（`states`, `transitions`）。

---

### 16. 交互选择卡片（`type: "choice"`）
仅在用户要求亲自选择或必须等待用户决定才能继续时使用。对比维度、优缺点和推荐信息放在独立的 comparison 中。
```json
{
  "id": "choice1",
  "type": "choice",
  "props": {
    "title": "你要我为哪种部署方式生成配置？",
    "description": "选定后将自动生成对应配置与执行脚本",
    "multiple": false,
    "options": [
      { "id": "docker", "label": "Docker Compose", "badge": "推荐", "description": "单机快速部署，维护成本低" },
      { "id": "k8s", "label": "Kubernetes", "description": "支持多副本弹性伸缩" }
    ],
    "confirmLabel": "确认选择"
  }
}
```

---

## 💡 最佳实践（含组合看板范式）

1. **直接输出代码块**：在回答用户时，直接给出 ```agent-genui 代码块，DSH 聊天前端会自动就地渲染。
2. **高频组合看板范式（Dashboard Pattern）**：综合监控或排查总结推荐使用 `layout: { "type": "stack", "gap": "md" }`，将多张连续 `metric`（自动聚合为响应式 KPI 磁贴行）+ 1 个 `chart` + 1 个 `callout` 诊断结论 + 1 个 `table` 明细或 `approval` 操作确认组合在同一个卡片中。
3. **保持 JSON 语法严谨**：属性名必须用双引号包裹，字符串内部的引号要转义，避免末尾逗号（trailing comma）。
4. **复杂 JSON 可选预校验**：构建包含多组图表或拓扑节点的复杂 DSL 时，可先调用 `genui_validate` 工具检查 JSON 语法与组件契约，确认 `valid: true` 后再输出给用户。
5. **自由沙箱（`genui-html` / `canvas`）主题规范**：使用 `genui-html` 或 `type: "canvas"` 时，直接复用注入的 DSH CSS 变量（`var(--bg)`、`var(--surface)`、`var(--text)`、`var(--primary)`、`var(--dsw-alias-*)`）与内置类（`.g-card`、`.g-panel`、`.g-row`、`.g-col`、`.g-btn`、`.g-btn-primary`、`.g-badge`、`.g-range`），不要手写大量重复 CSS，更不要硬编码浅白背景，这样既能秒级生成又自动融进 DSH 深/浅色模式。

## 交互与增量更新

同一卡片的字段和组件使用唯一且稳定的 name 和 id。表单使用 fields 数组，每项有 name、label、type，可设 required、defaultValue；select 和 radio 提供非空 options。不要收集敏感凭据。按钮通过 action 生成包含同卡片独立控件值的结果，表单使用 submitAction。普通 choice 确认后直接向所属会话发送标题和选项文字，请使用清晰、唯一的选项标签。即时选择（instantSubmit）、表单和审批等结果先在本地预览，待用户主动发送后继续。审批选择不能代替真正的执行授权。

更新已存在的页签时先用 genui_board_get 获取 tabId、title 和 version。调用 genui_board_upsert，保留 tabId 和 title，将以下对象序列化为 dsl 字符串。仅用于工具调用，不要作为聊天卡片输出。

~~~json
{"protocol":"agent-genui-update","baseVersion":2,"operations":[{"op":"patch","id":"qps","props":{"value":150}},{"op":"append","id":"logs","field":"rows","values":[["10:01","OK"]]}]}
~~~

每次操作定位一个顶层组件。patch 浅合并 props，append 追加 rows、data、logs、series、points、items 或 events 数组，replace 提供同 id 的完整 node，remove 删除节点。整批一次生效，版本冲突时重新读取再更新。
