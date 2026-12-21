/**
 * Browser half of `@civilization/deepseek-genui`.
 *
 * Implements the Agent GenUI Runtime specified in `agent-genui-system-design.md`:
 *   - 100% Native DSH Unified UI design tokens (--dsw-alias-*)
 *   - Automatic theme adaptation (Light / Dark mode) with zero hardcoded black/gray boxes
 *   - Comprehensive 20+ charts, architecture diagrams, sequence flows, ER tables & Agent task plans
 *   - Categorized Tab navigation with tactile spring feedback and event stream console
 */
window.__ModuleLoader__.load({
  id: '@civilization/deepseek-genui',
  factory(require) {
    const React = require('react');
    const { useState, useEffect, useMemo, useCallback, useRef } = React;
    const h = React.createElement;

    let ReactDOM = null;
    let createRoot = null;
    try {
      ReactDOM = require('react-dom');
      if (ReactDOM && ReactDOM.createRoot) createRoot = ReactDOM.createRoot;
    } catch (_) {}
    if (!createRoot) {
      try {
        const ReactDOMClient = require('react-dom/client');
        if (ReactDOMClient && ReactDOMClient.createRoot) createRoot = ReactDOMClient.createRoot;
      } catch (_) {}
    }
    if (!ReactDOM && typeof window !== 'undefined' && window.ReactDOM) {
      ReactDOM = window.ReactDOM;
      if (ReactDOM.createRoot) createRoot = ReactDOM.createRoot;
    }

    const NS = 'deepseek-genui';
    const STORAGE_CONFIG_KEY = 'dsh_genui_runtime_config';

    /** Default Runtime Configuration */
    const DEFAULT_CONFIG = {
      chatInPlaceEnabled: true,
      autoRepairEnabled: true,
      maxRepairAttempts: 3,
      strictMode: false,
      maxNodesLimit: 50,
      maxDslBytes: 128 * 1024,
      enforceUrlWhitelist: true,
      actionAllowlistCheck: true,
      enableVisualEngines: true,
      logEvents: true,
      modelInputValidation: true,
      modelRetryEnabled: true,
      autoTriggerModelRetry: true,
      autoRetryDelayMs: 1500,
    };

    /** Read persisted runtime configuration safely */
    function loadRuntimeConfig() {
      try {
        if (typeof localStorage !== 'undefined') {
          const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
          if (raw) return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
        }
      } catch (_) {}
      return { ...DEFAULT_CONFIG };
    }

    /** Simplified strings (used for locale registration) */
    const en = { panel: 'GenUI Live Board' };
    const zh = { panel: 'GenUI 实时面板' };

    /**
     * DSH Native Design System Stylesheet:
     * - Uses exclusively official `--dsw-alias-*` theme tokens
     * - Perfectly matches Light / Dark host mode
     * - Built exclusively for inline chat surfaces and right-pane Live Board
     */
    const PAGE_CSS = [
      /* Motion Tokens */
      ':root{--dgen-ease-spring:cubic-bezier(0.22,1,0.36,1);--dgen-ease-bounce:cubic-bezier(0.34,1.56,0.64,1)}',
      '.dgen-version-badge{font-size:11px;font-weight:600;padding:3px 8px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 14%,transparent);color:var(--dsw-alias-state-business-primary,#3b82f6);border:1px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 35%,var(--dsw-alias-border-l4))}',
      '.dgen-live-dot{width:7px;height:7px;border-radius:50%;background:#38a169;box-shadow:0 0 0 3px color-mix(in srgb,#38a169 18%,transparent)}',
      '.dgen-btn-xs{padding:5px 10px;border:1px solid var(--dsw-alias-border-l4);border-radius:7px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:500;cursor:pointer;transition:transform .16s var(--dgen-ease-spring),border-color .16s ease,color .16s ease,background-color .16s ease}',
      '.dgen-btn-xs:hover{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 42%,var(--dsw-alias-border-l4));color:var(--dsw-alias-label-primary)}',
      '.dgen-btn-xs:active{transform:scale(.96)}',

      /* Canvas Inner Layout */
      '.dgen-canvas-inner{animation:dgenReveal .28s var(--dgen-ease-spring) both}',
      '.dgen-layout-stack{display:flex;flex-direction:column;gap:18px;width:100%}',
      '.dgen-layout-stack > *{animation:dgenReveal .32s var(--dgen-ease-spring) both}',
      '.dgen-layout-stack > *:nth-child(2){animation-delay:35ms}',
      '.dgen-layout-stack > *:nth-child(3){animation-delay:70ms}',
      '.dgen-layout-stack > *:nth-child(4){animation-delay:105ms}',
      '.dgen-layout-stack > *:nth-child(5){animation-delay:140ms}',
      '.dgen-layout-stack > * + *{border-top:1px solid var(--dsw-alias-border-l4);padding-top:16px;margin-top:0}',
      '.dgen-layout-row{display:flex;flex-direction:row;flex-wrap:wrap;gap:14px;width:100%}',
      '.dgen-layout-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;width:100%}',

      /* KPI Metrics & Tiles */
      '.dgen-metric-kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;width:100%}',
      '.dgen-metric-tile{box-sizing:border-box;background:var(--dsw-alias-bg-layer-1);border:1px solid color-mix(in srgb,var(--dsw-alias-border-l4) 75%,transparent);border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:4px;transition:transform .2s var(--dgen-ease-spring),border-color .18s ease,box-shadow .2s ease;animation:dgenReveal .3s var(--dgen-ease-spring) both}',
      '.dgen-metric-tile:nth-child(2){animation-delay:35ms}',
      '.dgen-metric-tile:nth-child(3){animation-delay:70ms}',
      '.dgen-metric-tile:nth-child(4){animation-delay:105ms}',
      '.dgen-metric-tile:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 42%,var(--dsw-alias-border-l4));box-shadow:0 6px 16px -6px color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent)}',
      '.dgen-metric-box{display:flex;align-items:baseline;flex-wrap:wrap;gap:6px;margin-top:2px}',
      '.dgen-metric-val{font-size:21px;font-weight:700;letter-spacing:-.02em;line-height:1.2;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}',
      '.dgen-metric-unit{font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dgen-metric-change{font-size:11px;font-weight:650;padding:2px 7px;border-radius:999px;white-space:nowrap;flex-shrink:0}',
      '.dgen-metric-up{color:#38a169;background:color-mix(in srgb,#38a169 12%,transparent);border:1px solid color-mix(in srgb,#38a169 25%,transparent)}',
      '.dgen-metric-down{color:#e53e3e;background:color-mix(in srgb,#e53e3e 12%,transparent);border:1px solid color-mix(in srgb,#e53e3e 25%,transparent)}',

      /* Visual Graphics (Charts & Diagrams) - Frameless Full-Width Sections */
      '.dgen-chart-block{box-sizing:border-box;width:100%;display:flex;flex-direction:column;gap:8px;background:transparent;border:none;padding:0}',
      '.dgen-chart-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap}',
      '.dgen-chart-stats{display:flex;align-items:center;gap:10px;font-size:11px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}',
      '.dgen-chart-stats strong{color:var(--dsw-alias-label-secondary);font-weight:600}',
      '.dgen-chart-stage{position:relative;width:100%;min-height:190px}',
      '.dgen-chart-tooltip{position:absolute;top:6px;pointer-events:none;z-index:5;padding:6px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);border:0.5px solid var(--dsw-alias-border-l3,var(--dsw-alias-border-l4));box-shadow:0 8px 24px rgba(0,0,0,0.16);font-size:11.5px;color:var(--dsw-alias-label-primary);white-space:nowrap;backdrop-filter:blur(8px);transition:left .08s ease-out}',
      '.dgen-canvas-shell{width:100%;border-radius:var(--dsw-radius-md,10px);overflow:hidden;border:0.5px solid var(--dsw-alias-border-l3,var(--dsw-alias-border-l4));background:transparent}',
      '.dgen-canvas-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 12px;border-bottom:0.5px solid var(--dsw-alias-border-l4);font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
      '.dgen-canvas-frame{display:block;width:100%;border:none;background:transparent;transition:height .15s ease}',
      '.dgen-diagram-block{box-sizing:border-box;width:100%;display:flex;flex-direction:column;gap:8px;background:transparent;border:none;padding:0}',
      '.dgen-table-block{box-sizing:border-box;width:100%;display:flex;flex-direction:column;gap:8px;background:transparent;border:none;padding:0}',
      '.dgen-list-block{box-sizing:border-box;width:100%;display:flex;flex-direction:column;gap:8px;background:transparent;border:none;padding:0}',
      '.dgen-markdown-block{box-sizing:border-box;width:100%;font-size:13px;line-height:1.6;color:var(--dsw-alias-label-primary)}',
      '.dgen-accordion-block{box-sizing:border-box;width:100%;display:flex;flex-direction:column;gap:8px;background:transparent;border:none;padding:0}',
      '.dgen-image-block{box-sizing:border-box;width:100%;display:flex;flex-direction:column;gap:6px;background:transparent;border:none;padding:0}',
      '.dgen-gallery-block{box-sizing:border-box;width:100%;display:flex;flex-direction:column;gap:8px;background:transparent;border:none;padding:0}',
      '.dgen-media-block{box-sizing:border-box;width:100%;display:flex;flex-direction:column;gap:8px;background:transparent;border:none;padding:0}',

      /* Intrinsic Business Cards (Kept as structured card entity) */
      '.dgen-business-card, .dgen-comparison-card, .dgen-diff-card, .dgen-json-card, .dgen-tree-card, .dgen-task-card, .dgen-node-card{box-sizing:border-box;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l4);border-radius:10px;padding:14px 16px;display:flex;flex-direction:column;gap:8px}',
      '.dgen-node-card-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}',
      '.dgen-node-title{margin:0;font-size:13.5px;font-weight:650;color:var(--dsw-alias-label-primary)}',
      '.dgen-node-desc{margin:0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary)}',

      /* Code Card (DSH Unified Card, NO black box) */
      '.dgen-code-card{box-sizing:border-box;border-radius:12px;border:1px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-2);overflow:hidden}',
      '.dgen-code-bar{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 50%,transparent);border-bottom:1px solid var(--dsw-alias-border-l4)}',
      '.dgen-code-body{padding:14px;margin:0;background:var(--dsw-alias-bg-layer-1);font-family:ui-monospace,SFMono-Regular,Consolas,Monaco,monospace;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-primary);overflow-x:auto}',

      /* Tables */
      
      '.dgen-table{width:100%;border-collapse:collapse;font-size:12.5px;text-align:left}',
      '.dgen-table-wrap{width:100%;overflow:hidden;border-radius:10px;border:1px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-2);position:relative}',
      '.dgen-table-scroll{width:100%;overflow-x:auto;overflow-y:auto}',
      '.dgen-table th{position:sticky;top:0;z-index:2;background:var(--dsw-alias-bg-layer-2);padding:10px 14px;font-weight:650;font-size:12px;color:var(--dsw-alias-label-secondary);cursor:pointer;user-select:none;border-bottom:1px solid var(--dsw-alias-border-l4);box-shadow:0 1px 0 var(--dsw-alias-border-l4);white-space:nowrap}',
      '.dgen-table-footer{display:flex;align-items:center;justify-content:space-between;padding:8px 14px;border-top:1px solid var(--dsw-alias-border-l4);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 50%,transparent);font-size:11px;color:var(--dsw-alias-label-secondary)}',
      '.dgen-form-error{color:var(--dsw-alias-status-danger,#ef4444);font-size:11px;margin-top:2px;display:flex;align-items:center;gap:4px}',
      '.dgen-task-duration{font-size:10px;font-weight:600;padding:2px 6px;border-radius:4px;background:color-mix(in srgb,var(--dsw-alias-label-secondary) 12%,transparent);color:var(--dsw-alias-label-secondary);font-family:ui-monospace,monospace}',
      '.dgen-code-inline{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.9em;padding:1px 5px;border-radius:4px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 10%,transparent);color:var(--dsw-alias-state-business-primary,#3b82f6);border:1px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 20%,transparent)}',
      '.dgen-table th:hover{color:var(--dsw-alias-label-primary)}',
      '.dgen-table td{padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border-l4);color:var(--dsw-alias-label-primary);line-height:1.5;overflow-wrap:anywhere;word-break:break-word;vertical-align:top}',
      '.dgen-table tbody tr:nth-child(even) td{background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 45%,transparent)}',
      '.dgen-table tbody tr:last-child td{border-bottom:none}',
      '.dgen-table tbody tr:hover td{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 6%,transparent)}',

      /* Forms */
      '.dgen-form{display:flex;flex-direction:column;gap:12px}',
      '.dgen-form-group{display:flex;flex-direction:column;gap:6px}',
      '.dgen-form-label{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
      '.dgen-form-input{box-sizing:border-box;width:100%;padding:8px 10px;border:1px solid var(--dsw-alias-border-l4);border-radius:8px;outline:0;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;transition:border-color .16s ease,box-shadow .16s ease}',
      '.dgen-form-input:focus{border-color:var(--dsw-alias-state-business-primary,#3b82f6);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 13%,transparent)}',

      /* Tasks */
      '.dgen-task-item{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:8px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l4);transition:transform .16s ease,border-color .16s ease}',
      '.dgen-task-item:hover{transform:translateX(2px);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 42%,var(--dsw-alias-border-l4))}',
      '.dgen-task-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0}',
      '.dgen-task-completed{background:#38a169;box-shadow:0 0 0 3px color-mix(in srgb,#38a169 18%,transparent)}',
      '.dgen-task-running{background:var(--dsw-alias-state-business-primary,#3b82f6);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 22%,transparent);animation:dgenBreathing 1.8s infinite ease-in-out}',
      '.dgen-task-pending{background:#858585}',
      '.dgen-task-failed{background:#e53e3e}',

      /* Comparisons */
      '.dgen-compare-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin-top:8px}',
      '.dgen-compare-col{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l4);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px;position:relative;transition:transform .2s var(--dgen-ease-spring),border-color .18s ease,box-shadow .2s ease,background-color .18s ease;animation:dgenReveal .3s var(--dgen-ease-spring) both}',
      '.dgen-compare-col:nth-child(2){animation-delay:45ms}',
      '.dgen-compare-col:nth-child(3){animation-delay:90ms}',
      '.dgen-compare-col:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 45%,var(--dsw-alias-border-l4));box-shadow:0 6px 18px -6px color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 22%,transparent)}',
      '.dgen-compare-col:active{transform:scale(.99)}',
      '.dgen-compare-col.selected{transform:translateY(-2px)}',
      '.dgen-compare-recom{border-color:var(--dsw-alias-state-business-primary,#3b82f6);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 8%,transparent)}',
      '.dgen-badge-recom{position:absolute;top:-9px;right:10px;background:var(--dsw-alias-button-primary-fill,#2563eb);color:var(--dsw-alias-label-primary-foreground,#fff);font-size:10px;font-weight:700;padding:2px 7px;border-radius:4px;box-shadow:0 1px 3px rgba(0,0,0,0.2);animation:dgenBadgePop .3s var(--dgen-ease-bounce) both}',

      /* ER & Sequence */
      '.dgen-er-table{border:1px solid var(--dsw-alias-border-l4);border-radius:8px;background:var(--dsw-alias-bg-layer-2);overflow:hidden;min-width:180px}',
      '.dgen-er-head{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 14%,transparent);color:var(--dsw-alias-state-business-primary,#3b82f6);padding:7px 12px;font-size:12px;font-weight:700;border-bottom:1px solid var(--dsw-alias-border-l4)}',
      '.dgen-er-row{display:flex;justify-content:space-between;padding:6px 12px;font-size:11px;border-bottom:1px solid color-mix(in srgb,var(--dsw-alias-border-l4) 50%,transparent)}',
      '.dgen-seq-box{display:flex;flex-direction:column;gap:14px;padding:12px 0}',
      '.dgen-seq-actors{display:flex;justify-content:space-around;padding-bottom:10px;border-bottom:1px dashed var(--dsw-alias-border-l4)}',
      '.dgen-seq-actor{padding:5px 12px;border-radius:6px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l4);font-size:12px;font-weight:600}',
      '.dgen-seq-msg{display:flex;align-items:center;justify-content:center;position:relative;padding:6px 0;font-size:11px;color:var(--dsw-alias-label-secondary)}',
      '.dgen-seq-arrow{height:1.5px;background:var(--dsw-alias-state-business-primary,#3b82f6);width:70%;position:relative}',
      '.dgen-seq-arrow::after{content:"▶";position:absolute;right:-5px;top:-5px;font-size:9px;color:var(--dsw-alias-state-business-primary,#3b82f6)}',

      /* Event Console */
      '.dgen-console-box{margin-top:18px;border:1px solid var(--dsw-alias-border-l4);border-radius:14px;background:var(--dsw-alias-bg-layer-2);overflow:hidden}',
      '.dgen-console-list{padding:10px 14px;max-height:180px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;background:var(--dsw-alias-bg-layer-1);font-family:ui-monospace,SFMono-Regular,Consolas,Monaco,monospace;font-size:11px}',
      '.dgen-event-row{display:flex;align-items:baseline;gap:8px;padding:5px 8px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l4);animation:dgenSlideIn .16s ease}',
      '.dgen-event-time{color:var(--dsw-alias-label-tertiary);flex-shrink:0}',
      '.dgen-event-cat{padding:2px 7px;border-radius:999px;font-size:10px;font-weight:600;text-transform:uppercase;border:1px solid var(--dsw-alias-border-l4)}',
      '.dgen-event-cat-local{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}',
      '.dgen-event-cat-action{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 14%,transparent);color:var(--dsw-alias-state-business-primary,#3b82f6);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 30%,var(--dsw-alias-border-l4))}',
      '.dgen-event-cat-agent{background:color-mix(in srgb,#8b5cf6 12%,transparent);color:#8b5cf6;border-color:color-mix(in srgb,#8b5cf6 30%,var(--dsw-alias-border-l4))}',
      '.dgen-event-id{color:var(--dsw-alias-label-primary);font-weight:600}',
      '.dgen-event-payload{color:var(--dsw-alias-label-secondary);word-break:break-all}',

      /* Common Elements */
      '.dgen-btn-primary{border:1px solid var(--dsw-alias-button-primary-fill,#2563eb);background:var(--dsw-alias-button-primary-fill,#2563eb);color:var(--dsw-alias-label-primary-foreground,#fff);border-radius:8px;padding:7px 14px;font-size:12px;font-weight:600;cursor:pointer;transition:opacity .16s ease,transform .18s var(--dgen-ease-spring),box-shadow .18s ease}',
      '.dgen-btn-primary:hover{opacity:.92;transform:translateY(-1px);box-shadow:0 4px 12px color-mix(in srgb,var(--dsw-alias-button-primary-fill,#2563eb) 28%,transparent)}',
      '.dgen-btn-primary:active{transform:scale(.96)}',
      '.dgen-btn-secondary{padding:7px 14px;border:1px solid var(--dsw-alias-border-l4);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:inherit;font-size:12px;cursor:pointer;transition:transform .18s var(--dgen-ease-spring),border-color .16s ease,background-color .16s ease}',
      '.dgen-btn-secondary:hover{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 42%,var(--dsw-alias-border-l4))}',
      '.dgen-btn-secondary:active{transform:scale(.96)}',
      '.dgen-toast{padding:6px 12px;border-radius:8px;font-size:12px;font-weight:600;background:color-mix(in srgb,#38a169 12%,transparent);color:#38a169;border:1px solid color-mix(in srgb,#38a169 35%,transparent);animation:dgenSlideIn .22s var(--dgen-ease-spring) both}',
      '.dgen-callout{padding:12px 14px;border-radius:8px;border-left:3px solid var(--dsw-alias-state-business-primary,#3b82f6);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 10%,transparent);font-size:12px;line-height:1.55;color:var(--dsw-alias-label-primary)}',
      '.dgen-callout-success{border-left-color:var(--dsw-alias-state-success-primary,#22c55e);background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#22c55e) 10%,transparent)}',
      '.dgen-callout-warning{border-left-color:var(--dsw-alias-state-warn-primary,#f59e0b);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 10%,transparent)}',
      '.dgen-callout-danger{border-left-color:var(--dsw-alias-state-error-primary,#f25a5a);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#f25a5a) 10%,transparent)}',
      '.dgen-fallback-box{padding:12px 14px;border-radius:8px;border:1px dashed #d69e2e;background:color-mix(in srgb,#d69e2e 8%,transparent);color:var(--dsw-alias-label-primary);font-size:12px}',
      '.dgen-approval-card,.dgen-timeline-card,.dgen-checklist-card,.dgen-choice-card{box-sizing:border-box;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l4);border-radius:10px;padding:14px 16px;display:flex;flex-direction:column;gap:10px}',
      '.dgen-choice-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}',
      '.dgen-choice-list{display:flex;flex-direction:column;gap:8px}',
      '.dgen-choice-opt{box-sizing:border-box;display:flex;align-items:flex-start;gap:10px;padding:11px 13px;border-radius:10px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l4);cursor:pointer;text-align:left;transition:transform .2s var(--dgen-ease-spring),border-color .18s ease,background-color .18s ease,box-shadow .2s ease;animation:dgenReveal .28s var(--dgen-ease-spring) both;user-select:none}',
      '.dgen-choice-opt:nth-child(2){animation-delay:30ms}',
      '.dgen-choice-opt:nth-child(3){animation-delay:60ms}',
      '.dgen-choice-opt:nth-child(4){animation-delay:90ms}',
      '.dgen-choice-opt:nth-child(5){animation-delay:120ms}',
      '.dgen-choice-opt:hover:not(.disabled){transform:translateY(-2px);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 45%,var(--dsw-alias-border-l4));box-shadow:0 6px 16px -6px color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 20%,transparent)}',
      '.dgen-choice-opt:active:not(.disabled){transform:scale(.97)}',
      '.dgen-choice-opt.selected{border-color:var(--dsw-alias-state-business-primary,#3b82f6);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 10%,var(--dsw-alias-bg-layer-2));box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 24%,transparent)}',
      '.dgen-choice-opt.disabled{opacity:.5;cursor:not-allowed}',
      '.dgen-choice-indicator{width:16px;height:16px;margin-top:2px;flex-shrink:0;border:1.5px solid var(--dsw-alias-border-l3,#94a3b8);display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:#fff;transition:transform .2s var(--dgen-ease-bounce),border-color .16s ease,background-color .16s ease}',
      '.dgen-choice-indicator.radio{border-radius:50%}',
      '.dgen-choice-indicator.checkbox{border-radius:5px}',
      '.dgen-choice-opt.selected .dgen-choice-indicator{border-color:var(--dsw-alias-state-business-primary,#3b82f6);background:var(--dsw-alias-state-business-primary,#3b82f6);transform:scale(1.08)}',
      '.dgen-approval-cmd{padding:9px 12px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l4);font-family:ui-monospace,SFMono-Regular,Consolas,Monaco,monospace;font-size:12px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
      '.dgen-approval-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:8px;border-top:1px dashed var(--dsw-alias-border-l4)}',
      '.dgen-timeline-list{display:flex;flex-direction:column;gap:0;padding-left:6px}',
      '.dgen-timeline-item{position:relative;display:flex;gap:12px;padding-bottom:14px}',
      '.dgen-timeline-item:last-child{padding-bottom:0}',
      '.dgen-timeline-item::before{content:"";position:absolute;left:4px;top:14px;bottom:0;width:1.5px;background:var(--dsw-alias-border-l4)}',
      '.dgen-timeline-item:last-child::before{display:none}',
      '.dgen-timeline-dot{width:9px;height:9px;border-radius:50%;margin-top:4px;flex-shrink:0;z-index:1;background:var(--dsw-alias-label-tertiary,#858585)}',
      '.dgen-checklist-item{display:flex;align-items:flex-start;gap:10px;padding:9px 12px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l4);cursor:pointer;transition:transform .18s var(--dgen-ease-spring),border-color .16s ease,background-color .18s ease}',
      '.dgen-checklist-item:hover{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 42%,var(--dsw-alias-border-l4));transform:translateX(2px)}',
      '.dgen-checklist-item.checked{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#22c55e) 7%,var(--dsw-alias-bg-layer-2));border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#22c55e) 35%,var(--dsw-alias-border-l4))}',

      /* Right-Pane Live Board (Native DSH Dockkit Integration) */
      '.dgen-board-shell{display:flex;flex-direction:column;height:100%;min-height:0;background:transparent;color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-sans,system-ui,-apple-system,sans-serif)}',
      '.dgen-board-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;height:38px;padding:0 8px 0 12px;border-bottom:0.5px solid var(--dsw-alias-border-l3,var(--dsw-alias-border-l4));flex-shrink:0;box-sizing:border-box}',
      '.dgen-board-tabs{display:flex;align-items:center;gap:4px;overflow-x:auto;flex:1;min-width:0;scrollbar-width:none}',
      '.dgen-board-tabs::-webkit-scrollbar{display:none}',
      '.dgen-board-tab{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 9px;border-radius:var(--dsw-radius-sm,6px);border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap;transition:background-color .14s ease,color .14s ease,border-color .14s ease}',
      '.dgen-board-tab:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent)}',
      '.dgen-board-tab.active{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l3,var(--dsw-alias-border-l4));font-weight:600}',
      '.dgen-board-tab-close{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;border-radius:4px;border:none;background:transparent;color:var(--dsw-alias-label-tertiary);opacity:0;cursor:pointer;padding:0;font-size:12px;line-height:1;transition:opacity .12s ease,background-color .12s ease}',
      '.dgen-board-tab:hover .dgen-board-tab-close,.dgen-board-tab.active .dgen-board-tab-close{opacity:.75}',
      '.dgen-board-tab-close:hover{opacity:1!important;color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent)}',
      '.dgen-board-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:none;border-radius:var(--dsw-radius-sm,6px);background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer;font-size:13px;line-height:1;transition:background-color .14s ease,color .14s ease}',
      '.dgen-board-icon-btn:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}',
      '.dgen-board-single-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;height:34px;padding:0 8px 0 14px;border-bottom:0.5px solid var(--dsw-alias-border-l4);flex-shrink:0;box-sizing:border-box}',
      '.dgen-board-single-title{display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
      '.dgen-board-body{flex:1;min-height:0;overflow-y:auto;padding:12px 14px;container-type:inline-size;container-name:dgen-surface}',
      '.dgen-board-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:8px;min-height:220px;height:100%;padding:24px 16px;color:var(--dsw-alias-label-tertiary);animation:dgenReveal .24s var(--dgen-ease-spring) both}',
      '.dgen-chat-pin-btn{position:absolute;top:10px;right:10px;z-index:2;display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border:0.5px solid var(--dsw-alias-border-l3,var(--dsw-alias-border-l4));border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:500;cursor:pointer;opacity:0;transition:opacity .15s ease,color .15s ease,border-color .15s ease}',
      '.dgen-chat-direct-wrap:hover .dgen-chat-pin-btn,.dgen-chat-pin-btn.pinned{opacity:1}',
      '.dgen-chat-pin-btn:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-state-business-primary,#3b82f6)}',
      '.dgen-chat-pin-btn.pinned{color:var(--dsw-alias-state-success-primary,#22c55e)}',

      /* Native DSH Tool Call Row for GenUI tools */
      '.dgen-tool-row{display:flex;flex-direction:column;width:100%}',
      '.dgen-tool-head{display:flex;align-items:center;width:100%;min-height:24px;padding:2px 0;border:none;background:none;color:var(--dsw-alias-label-secondary);font:inherit;font-size:var(--dsh-content-font-size-secondary,13px);line-height:calc(24px + var(--dsh-content-font-delta,0px));text-align:left;cursor:pointer}',
      '.dgen-tool-head:hover{color:var(--dsw-alias-label-primary)}',
      '.dgen-tool-icon{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;margin-right:6px;color:var(--dsw-alias-label-tertiary)}',
      '.dgen-tool-title{font-weight:400;flex-shrink:0}',
      '.dgen-tool-sep{flex:none;width:2px;height:2px;border-radius:1px;margin:0 8px;background:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',
      '.dgen-tool-summary{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary)}',
      '.dgen-tool-summary.running{color:var(--dsw-alias-state-business-primary,#3b82f6)}',
      '.dgen-tool-summary.error{color:var(--dsw-alias-state-error-primary,#ef4444)}',
      '.dgen-tool-chevron{flex-shrink:0;margin-left:6px;font-size:10px;color:var(--dsw-alias-label-tertiary);transition:transform .16s ease}',
      '.dgen-tool-chevron.open{transform:rotate(90deg)}',
      '.dgen-tool-body{margin:4px 0 6px 22px;padding:10px 12px;border-radius:var(--dsw-radius-md,8px);border:0.5px solid var(--dsw-alias-border-l3,var(--dsw-alias-border-l4));background:var(--dsw-alias-bg-layer-2);font-size:12px;color:var(--dsw-alias-label-secondary)}',

      /* Animations */
      '@keyframes dgenReveal{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}',
      '@keyframes dgenSlideIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}',
      '@keyframes dgenTabUnderline{from{transform:scaleX(0)}to{transform:scaleX(1)}}',
      '@keyframes dgenBadgePop{from{opacity:0;transform:scale(.82)}to{opacity:1;transform:scale(1)}}',
      '@keyframes dgenBreathing{0%,100%{transform:scale(1)}50%{transform:scale(1.15)}}',
      /* Heatmap Professional Styles */
      '.dgen-heatmap-wrap{width:100%;overflow-x:auto;padding-bottom:6px;margin-top:10px}',
      '.dgen-heatmap-grid{display:grid;grid-template-columns:46px repeat(12,minmax(24px,1fr));gap:5px;align-items:center}',
      '.dgen-heatmap-hcell{font-size:10px;color:var(--dsw-alias-label-tertiary);text-align:center;font-family:ui-monospace,monospace}',
      '.dgen-heatmap-ylabel{font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary);text-align:right;padding-right:8px}',
      '.dgen-heatmap-cell{aspect-ratio:1;border-radius:5px;border:1px solid color-mix(in srgb,var(--dsw-alias-border-l4) 80%,transparent);cursor:pointer;transition:transform .12s ease,box-shadow .12s ease;position:relative}',
      '.dgen-heatmap-cell:hover{transform:scale(1.18);z-index:3;box-shadow:0 4px 12px rgba(0,0,0,0.15);border-color:var(--dsw-alias-state-business-primary,#3b82f6)}',
      '.dgen-heatmap-legend{display:flex;align-items:center;justify-content:space-between;margin-top:14px;padding-top:10px;border-top:1px dashed var(--dsw-alias-border-l4);font-size:11px;color:var(--dsw-alias-label-secondary);flex-wrap:wrap;gap:8px}',
      '.dgen-heatmap-ramp{display:flex;align-items:center;gap:4px}',
      '.dgen-heatmap-swatch{width:14px;height:14px;border-radius:3px;border:1px solid color-mix(in srgb,var(--dsw-alias-border-l4) 80%,transparent)}',

      /* Mermaid Engine & Loading */
      '.dgen-mermaid-output{width:100%;display:flex;justify-content:center;overflow-x:auto;padding:8px 0}',
      '.dgen-mermaid-output svg{max-width:100%;height:auto;display:block;margin:0 auto}',
      '.dgen-diagram-loading{display:flex;align-items:center;justify-content:center;gap:8px;padding:32px 0;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dgen-spinner{width:16px;height:16px;border:2px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 25%,transparent);border-top-color:var(--dsw-alias-state-business-primary,#3b82f6);border-radius:50%;animation:dgenSpin .8s linear infinite}',
      '@keyframes dgenSpin{to{transform:rotate(360deg)}}',

      /* React Flow & Topology Architecture Canvas (Adaptive: Full-Width Swimlanes <-> Narrow Vertical Flow) */
      '.dgen-rf-box{border:0.5px solid var(--dsw-alias-border-l3,var(--dsw-alias-border-l4));border-radius:var(--dsw-radius-md,10px);background:var(--dsw-alias-bg-layer-1);padding:12px;position:relative;width:100%;box-sizing:border-box;margin-top:4px;overflow:hidden}',
      '.dgen-rf-toolbar{display:flex;justify-content:space-between;align-items:center;padding-bottom:10px;border-bottom:0.5px solid var(--dsw-alias-border-l4);flex-wrap:wrap;gap:8px}',
      '.dgen-rf-canvas-inner{position:relative;width:100%;box-sizing:border-box}',
      '.dgen-rf-grid{display:grid;gap:16px;position:relative;z-index:1;width:100%;align-items:stretch}',
      '.dgen-rf-grid.vertical{display:flex;flex-direction:column;gap:12px}',
      '.dgen-rf-tier{display:flex;flex-direction:column;gap:8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 65%,transparent);border:0.5px solid var(--dsw-alias-border-l4);border-radius:10px;padding:10px;box-sizing:border-box;min-width:0;position:relative}',
      '.dgen-rf-grid.vertical .dgen-rf-tier + .dgen-rf-tier::before{content:"↓";position:absolute;top:-13px;left:50%;transform:translateX(-50%);font-size:11px;line-height:1;color:var(--dsw-alias-label-tertiary)}',
      '.dgen-rf-nodes{display:flex;flex-direction:column;gap:8px;min-width:0}',
      '.dgen-rf-grid.vertical .dgen-rf-nodes{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px}',
      '.dgen-rf-tier-title{font-size:11px;font-weight:650;color:var(--dsw-alias-label-secondary);letter-spacing:.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:5px;height:24px}',
      '.dgen-rf-node{background:var(--dsw-alias-bg-layer-2);border:0.5px solid var(--dsw-alias-border-l3,var(--dsw-alias-border-l4));border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:3px;cursor:pointer;transition:border-color .16s ease,transform .16s ease;position:relative;height:56px;box-sizing:border-box;justify-content:center;min-width:0}',
      '.dgen-rf-grid.vertical .dgen-rf-node{height:auto;min-height:48px}',
      '.dgen-rf-node:hover,.dgen-rf-node.active{border-color:var(--dsw-alias-state-business-primary,#3b82f6);transform:translateY(-1px)}',
      '.dgen-rf-node-head{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.dgen-rf-node-sub{font-size:10px;color:var(--dsw-alias-label-secondary);display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0}',
      '.dgen-rf-node-sla{font-size:9.5px;color:var(--dsw-alias-state-business-primary,#3b82f6);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 10%,transparent);padding:1px 5px;border-radius:4px;font-weight:600;white-space:nowrap;flex-shrink:0}',
      '.dgen-rf-handle{position:absolute;width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-business-primary,#3b82f6);border:1.5px solid var(--dsw-alias-bg-layer-2,#ffffff);box-shadow:0 0 0 1px var(--dsw-alias-state-business-primary,#3b82f6);z-index:2;transition:transform .15s ease}',
      '.dgen-rf-handle-in{left:-4px;top:50%;transform:translateY(-50%)}',
      '.dgen-rf-handle-out{right:-4px;top:50%;transform:translateY(-50%)}',
      '.dgen-rf-grid.vertical .dgen-rf-handle{display:none}',
      '.dgen-rf-svg{position:absolute;inset:0;pointer-events:none;width:100%;height:100%;z-index:3}',
      '@keyframes dgenFlowDash{from{stroke-dashoffset:20}to{stroke-dashoffset:0}}',
      '.dgen-flow-edge{stroke-dasharray:4 4;animation:dgenFlowDash 1.2s linear infinite}',
      '.dgen-flow-edge-dim{opacity:0.2;animation:none}',
      '.dgen-flow-edge-active{stroke:var(--dsw-alias-state-business-primary,#3b82f6);stroke-width:2;opacity:1}',
      '@media(prefers-reduced-motion:reduce){*,::before,::after{animation:none!important;transition:none!important}}',
,
      /* --- 7-Dimensional Extended Component Styles --- */
      '.dgen-image-card{width:100%;position:relative;overflow:hidden;border-radius:8px}',
      '.dgen-image-wrap{position:relative;width:100%;border-radius:6px;overflow:hidden;background:var(--dsw-alias-bg-layer-1);display:flex;align-items:center;justify-content:center}',
      '.dgen-image-img{width:100%;height:auto;display:block;object-fit:cover;transition:opacity 0.25s ease,transform 0.25s ease;cursor:zoom-in}',
      '.dgen-image-img:hover{transform:scale(1.012)}',
      '.dgen-image-placeholder{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:32px 16px;color:var(--dsw-alias-label-tertiary);gap:8px;font-size:12px}',
      '.dgen-image-error{background:color-mix(in srgb,var(--dsw-alias-status-danger,#ef4444) 6%,var(--dsw-alias-bg-layer-1));border:1px dashed color-mix(in srgb,var(--dsw-alias-status-danger,#ef4444) 30%,transparent);color:var(--dsw-alias-label-secondary)}',
      '.dgen-image-caption{margin-top:8px;font-size:11px;color:var(--dsw-alias-label-secondary);text-align:center}',
      '.dgen-image-lightbox{position:fixed;top:0;left:0;right:0;bottom:0;z-index:9999;background:rgba(0,0,0,0.78);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:24px;cursor:zoom-out}',
      '.dgen-image-lightbox img{max-width:90vw;max-height:90vh;border-radius:8px;box-shadow:0 16px 48px rgba(0,0,0,0.5);object-fit:contain}',
      '.dgen-gallery-thumbs{display:flex;gap:8px;margin-top:10px;overflow-x:auto;padding-bottom:4px}',
      '.dgen-gallery-thumb{width:64px;height:48px;border-radius:4px;border:2px solid var(--dsw-alias-border-l4);overflow:hidden;cursor:pointer;flex-shrink:0;opacity:0.65;transition:all 0.2s}',
      '.dgen-gallery-thumb.active{border-color:var(--dsw-alias-state-business-primary,#3b82f6);opacity:1;box-shadow:0 0 0 1px var(--dsw-alias-state-business-primary,#3b82f6)}',
      '.dgen-gallery-thumb img{width:100%;height:100%;object-fit:cover}',
      '.dgen-audio-box{display:flex;align-items:center;gap:12px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l4);border-radius:8px;padding:10px 14px}',
      '.dgen-audio-wave{display:flex;align-items:center;gap:3px;height:24px}',
      '.dgen-audio-bar{width:3px;background:var(--dsw-alias-state-business-primary,#3b82f6);border-radius:2px;animation:dgenAudioPulse 1.2s ease-in-out infinite alternate}',
      '@keyframes dgenAudioPulse{0%{height:4px}100%{height:20px}}',
      '.dgen-video-wrap{width:100%;border-radius:8px;overflow:hidden;background:#000;position:relative}',
      '.dgen-diff-box{border:1px solid var(--dsw-alias-border-l4);border-radius:8px;overflow:hidden;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px;background:var(--dsw-alias-bg-layer-1)}',
      '.dgen-diff-row{display:flex;line-height:20px}',
      '.dgen-diff-num{width:36px;text-align:right;padding-right:8px;color:var(--dsw-alias-label-tertiary);user-select:none;border-right:1px solid var(--dsw-alias-border-l4)}',
      '.dgen-diff-content{flex:1;padding:0 10px;white-space:pre-wrap;word-break:break-all}',
      '.dgen-diff-add{background:color-mix(in srgb,#22c55e 12%,transparent);color:#16a34a}',
      '.dgen-diff-del{background:color-mix(in srgb,#ef4444 12%,transparent);color:#dc2626}',
      '.dgen-diff-same{color:var(--dsw-alias-label-primary)}',
      '.dgen-tree-box{padding:8px 12px;font-family:inherit;font-size:12px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l4);border-radius:6px}',
      '.dgen-tree-node{display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:4px;cursor:pointer;user-select:none}',
      '.dgen-tree-node:hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 8%,transparent)}',
      '.dgen-terminal-box{background:var(--dsw-alias-bg-layer-1);border:0.5px solid var(--dsw-alias-border-l3,var(--dsw-alias-border-l4));border-radius:8px;overflow:hidden;color:var(--dsw-alias-label-primary);font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace);font-size:11.5px}',
      '.dgen-terminal-head{display:flex;align-items:center;justify-content:space-between;padding:6px 12px;background:var(--dsw-alias-bg-layer-2);border-bottom:0.5px solid var(--dsw-alias-border-l4)}',
      '.dgen-terminal-dots{display:flex;gap:6px}',
      '.dgen-terminal-dot{width:10px;height:10px;border-radius:50%}',
      '.dgen-terminal-body{padding:12px;max-height:240px;overflow-y:auto}',
      '.dgen-terminal-line{margin-bottom:4px;line-height:1.6}',
      '.dgen-accordion-item{border:1px solid var(--dsw-alias-border-l4);border-radius:6px;margin-bottom:8px;overflow:hidden;background:var(--dsw-alias-bg-layer-1)}',
      '.dgen-accordion-head{padding:10px 14px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;font-weight:500;user-select:none}',
      '.dgen-accordion-head:hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 6%,transparent)}',
      '.dgen-accordion-body{padding:12px 14px;border-top:1px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-2);font-size:12px}',
      '.dgen-ctrl-input{width:100%;padding:6px 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:12px;outline:none;box-sizing:border-box}',
      '.dgen-ctrl-input:focus{border-color:var(--dsw-alias-state-business-primary,#3b82f6)}',
      '.dgen-ctrl-select{padding:6px 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:12px;outline:none;cursor:pointer}',
      '.dgen-range-input{width:100%;height:6px;background:var(--dsw-alias-border-l4,#e2e8f0);border-radius:999px;outline:none;cursor:pointer;accent-color:var(--dsw-alias-state-business-primary,#3b82f6);margin:6px 0}',

      /* --- Chat In-Place Direct Rendering (Soft Outer-to-Inner Fade & Full-Bleed Canvas) --- */
      '.dgen-chat-direct-wrap{position:relative;margin:8px 0;width:100%;box-sizing:border-box;background:linear-gradient(180deg,transparent 0%,color-mix(in srgb,var(--dsw-alias-bg-layer-1) 46%,transparent) 14%,color-mix(in srgb,var(--dsw-alias-bg-layer-1) 46%,transparent) 86%,transparent 100%);border:0.5px solid color-mix(in srgb,var(--dsw-alias-border-l3,var(--dsw-alias-border-l4)) 42%,transparent);border-radius:var(--dsw-radius-md,10px);padding:14px 16px;container-type:inline-size;container-name:dgen-surface}',
      '.dgen-chat-direct-wrap.dgen-chat-canvas-wrap,.dgen-chat-direct-wrap:has(.dgen-canvas-shell){padding:0;background:transparent;border:none;box-shadow:none}',
      '.dgen-chat-direct-wrap .dgen-canvas-shell{border:none;border-radius:var(--dsw-radius-md,10px);background:transparent}',
      '.dgen-chat-direct-wrap .dgen-canvas-frame{border-radius:var(--dsw-radius-md,10px)}',
      '.dgen-chat-direct-wrap .dgen-canvas-inner,.dgen-board-body .dgen-canvas-inner{width:100%;box-sizing:border-box;background:transparent;border:none;padding:0;box-shadow:none}',
      '.dgen-canvas-body .dgen-canvas-inner{background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l4);border-radius:12px;padding:16px 18px}',

      /* --- Embedded Narrow Container Responsiveness (@container dgen-surface) --- */
      '@container dgen-surface (max-width: 679px){' +
        '.dgen-rf-box{padding:10px;overflow-x:visible}' +
        '.dgen-rf-canvas-inner{width:100%;min-width:0;height:auto;margin:0}' +
        '.dgen-rf-svg{display:none}' +
        '.dgen-rf-grid{display:flex;flex-direction:column;gap:14px;width:100%;height:auto}' +
        '.dgen-rf-tier{height:auto;padding:8px 10px;position:relative}' +
        '.dgen-rf-tier + .dgen-rf-tier::before{content:"↓";position:absolute;top:-15px;left:50%;transform:translateX(-50%);font-size:11px;line-height:1;color:var(--dsw-alias-label-tertiary)}' +
        '.dgen-rf-tier-title{height:auto;padding-bottom:2px}' +
        '.dgen-rf-nodes{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px}' +
        '.dgen-rf-node{height:auto;min-height:48px;padding:7px 9px}' +
        '.dgen-rf-handle{display:none}' +
      '}',
      '@container dgen-surface (max-width: 520px){' +
        '.dgen-layout-stack{gap:14px}' +
        '.dgen-layout-stack > * + *{padding-top:12px}' +
        '.dgen-metric-kpi-grid{grid-template-columns:repeat(auto-fit,minmax(125px,1fr))!important;gap:8px!important}' +
        '.dgen-metric-tile{padding:10px 11px}' +
        '.dgen-metric-val{font-size:18px}' +
        '.dgen-compare-grid{grid-template-columns:1fr;gap:10px}' +
        '.dgen-choice-grid{grid-template-columns:1fr;gap:8px}' +
        '.dgen-layout-grid{grid-template-columns:1fr;gap:10px}' +
        '.dgen-table th,.dgen-table td{padding:7px 10px;font-size:12px}' +
        '.dgen-heatmap-grid{grid-template-columns:38px repeat(12,minmax(16px,1fr));gap:3px}' +
        '.dgen-heatmap-ylabel{font-size:10px;padding-right:4px}' +
        '.dgen-seq-actors{gap:6px;flex-wrap:wrap}' +
      '}',

      /* --- High-Fidelity Skeleton Screen Animations --- */
      '@keyframes dgen-skeleton-shimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}',
      '@keyframes dgen-pulse-dot{0%,100%{opacity:.4;transform:scale(.9)}50%{opacity:1;transform:scale(1.2)}}',
      '.dgen-skeleton-card{background:var(--dsw-alias-bg-layer-2,#ffffff);border:1px dashed color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 38%,var(--dsw-alias-border-l3,#cbd5e1))!important;box-shadow:0 4px 16px rgba(59,130,246,0.06)!important}',
      '.dgen-skeleton-box{background:linear-gradient(90deg,color-mix(in srgb,var(--dsw-alias-bg-layer-1,#f1f5f9) 92%,var(--dsw-alias-border-l3,#cbd5e1)) 25%,color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 12%,var(--dsw-alias-bg-layer-2,#ffffff)) 45%,color-mix(in srgb,var(--dsw-alias-bg-layer-1,#f1f5f9) 92%,var(--dsw-alias-border-l3,#cbd5e1)) 65%);background-size:200% 100%;animation:dgen-skeleton-shimmer 1.8s ease-in-out infinite;border-radius:var(--dsw-radius-sm,4px)}',
      '.dgen-skeleton-dot{width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-state-business-primary,#3b82f6);box-shadow:0 0 8px var(--dsw-alias-state-business-primary,#3b82f6);animation:dgen-pulse-dot 1.2s ease-in-out infinite;flex-shrink:0}',

      /* --- Model Input Validation & Bounded Retry Card Styles --- */
      '.dgen-chat-retry-wrap{margin:10px 0;width:100%;box-sizing:border-box;background:var(--dsw-alias-bg-layer-2,#ffffff);border:1px solid color-mix(in srgb,#f59e0b 45%,var(--dsw-alias-border-l4,#e2e8f0));border-radius:12px;padding:16px 18px;box-shadow:0 2px 8px rgba(245,158,11,0.08)}',
      '.dgen-chat-retry-wrap.dgen-retry-exhausted{border-color:color-mix(in srgb,#ef4444 55%,var(--dsw-alias-border-l4,#e2e8f0));box-shadow:0 2px 8px rgba(239,68,68,0.08)}',
      '.dgen-retry-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid var(--dsw-alias-border-l4,#e2e8f0)}',
      '.dgen-retry-title-row{display:flex;align-items:center;gap:8px}',
      '.dgen-retry-title{margin:0;font-size:14px;font-weight:650;color:var(--dsw-alias-label-primary,#0f172a)}',
      '.dgen-retry-badge{font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,#f59e0b 16%,transparent);color:#d97706;border:1px solid color-mix(in srgb,#f59e0b 35%,transparent)}',
      '.dgen-retry-badge-exhausted{background:color-mix(in srgb,#ef4444 14%,transparent);color:#ef4444;border-color:color-mix(in srgb,#ef4444 35%,transparent)}',
      '.dgen-retry-error-box{background:color-mix(in srgb,#ef4444 6%,var(--dsw-alias-bg-layer-1,#f8fafc));border:1px solid color-mix(in srgb,#ef4444 20%,transparent);border-radius:8px;padding:10px 12px;margin-bottom:12px;font-size:12px;color:var(--dsw-alias-label-primary,#0f172a);line-height:1.5}',
      '.dgen-retry-error-text{font-weight:600;color:#dc2626;margin-bottom:4px}',
      '.dgen-retry-error-meta{color:var(--dsw-alias-label-secondary,#64748b);font-size:11px}',
      '.dgen-retry-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}',
      '.dgen-retry-btn-primary{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:6px;background:var(--dsw-alias-button-primary-fill,#2563eb);color:var(--dsw-alias-label-primary-foreground,#ffffff);border:none;font-size:12px;font-weight:600;cursor:pointer;transition:opacity .15s ease,transform .1s ease}',
      '.dgen-retry-btn-primary:hover{opacity:0.92;transform:translateY(-1px)}',
      '.dgen-retry-btn-secondary{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:6px;background:var(--dsw-alias-bg-layer-1,#f1f5f9);color:var(--dsw-alias-label-primary,#0f172a);border:1px solid var(--dsw-alias-border-l4,#cbd5e1);font-size:12px;cursor:pointer;transition:background .15s ease}',
      '.dgen-retry-btn-secondary:hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 10%,var(--dsw-alias-bg-layer-1,#f1f5f9))}',
      '.dgen-retry-status-row{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--dsw-alias-label-secondary,#64748b);margin-bottom:10px}',
      '.dgen-retry-progress-bar{width:100%;height:3px;background:color-mix(in srgb,#f59e0b 20%,transparent);border-radius:999px;overflow:hidden;margin-bottom:12px}',
      '.dgen-retry-progress-inner{height:100%;background:#f59e0b;transition:width 1s linear}',
      '.dgen-retry-raw-box{margin-top:12px;padding:10px 12px;border-radius:6px;background:var(--dsw-alias-bg-layer-1,#0f172a);color:var(--dsw-alias-label-secondary,#94a3b8);font-family:monospace;font-size:11px;max-height:180px;overflow:auto;white-space:pre-wrap;word-break:break-all;border:1px solid var(--dsw-alias-border-l4,#334155)}',

    ].join('');

    /** Escape XML special characters for safe SVG string interpolation */
    function escapeXml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
    }

    /**
     * Pure Offline Vector SVG Generator for Air-Gap Environments
     */
    function getOfflineDemoImage(title, subtitle, accent = '#3b82f6') {
      const safeTitle = escapeXml(title);
      const safeSubtitle = escapeXml(subtitle);
      const safeAccent = /^#[0-9a-fA-F]{3,8}$/.test(String(accent || '')) ? accent : '#3b82f6';
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450">' +
        '<defs>' +
          '<linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#0f172a"/>' +
            '<stop offset="100%" stop-color="#1e293b"/>' +
          '</linearGradient>' +
          '<linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="0%">' +
            '<stop offset="0%" stop-color="' + safeAccent + '"/>' +
            '<stop offset="100%" stop-color="#38bdf8"/>' +
          '</linearGradient>' +
          '<pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">' +
            '<path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>' +
          '</pattern>' +
        '</defs>' +
        '<rect width="800" height="450" fill="url(#bg)"/>' +
        '<rect width="800" height="450" fill="url(#grid)"/>' +
        '<circle cx="400" cy="225" r="160" fill="none" stroke="' + safeAccent + '" stroke-opacity="0.15" stroke-width="2"/>' +
        '<circle cx="400" cy="225" r="110" fill="none" stroke="' + safeAccent + '" stroke-opacity="0.25" stroke-width="1.5" stroke-dasharray="6 4"/>' +
        '<circle cx="400" cy="225" r="60" fill="none" stroke="' + safeAccent + '" stroke-opacity="0.35" stroke-width="1"/>' +
        '<circle cx="400" cy="225" r="32" fill="url(#accent)"/>' +
        '<circle cx="250" cy="170" r="22" fill="#1e293b" stroke="' + safeAccent + '" stroke-width="2"/>' +
        '<circle cx="550" cy="170" r="22" fill="#1e293b" stroke="' + safeAccent + '" stroke-width="2"/>' +
        '<circle cx="250" cy="280" r="22" fill="#1e293b" stroke="' + safeAccent + '" stroke-width="2"/>' +
        '<circle cx="550" cy="280" r="22" fill="#1e293b" stroke="' + safeAccent + '" stroke-width="2"/>' +
        '<line x1="250" y1="170" x2="400" y2="225" stroke="' + safeAccent + '" stroke-width="1.5" stroke-dasharray="4 3"/>' +
        '<line x1="550" y1="170" x2="400" y2="225" stroke="' + safeAccent + '" stroke-width="1.5" stroke-dasharray="4 3"/>' +
        '<line x1="250" y1="280" x2="400" y2="225" stroke="' + safeAccent + '" stroke-width="1.5" stroke-dasharray="4 3"/>' +
        '<line x1="550" y1="280" x2="400" y2="225" stroke="' + safeAccent + '" stroke-width="1.5" stroke-dasharray="4 3"/>' +
        '<text x="400" y="229" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="bold" fill="#ffffff">CORE</text>' +
        '<text x="250" y="174" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9" font-weight="bold" fill="#38bdf8">EDGE</text>' +
        '<text x="550" y="174" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9" font-weight="bold" fill="#38bdf8">GATE</text>' +
        '<text x="250" y="284" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9" font-weight="bold" fill="#38bdf8">CACHE</text>' +
        '<text x="550" y="284" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9" font-weight="bold" fill="#38bdf8">DB</text>' +
        '<text x="400" y="68" text-anchor="middle" font-family="system-ui, sans-serif" font-size="20" font-weight="700" fill="#f8fafc">' + safeTitle + '</text>' +
        '<text x="400" y="96" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" fill="#94a3b8">' + safeSubtitle + '</text>' +
        '<rect x="40" y="392" width="160" height="28" rx="6" fill="rgba(15,23,42,0.85)" stroke="rgba(255,255,255,0.1)"/>' +
        '<circle cx="56" cy="406" r="4.5" fill="#22c55e"/>' +
        '<text x="68" y="410" font-family="system-ui, sans-serif" font-size="10" fill="#e2e8f0">Cluster Health 99.9%</text>' +
        '<rect x="600" y="392" width="160" height="28" rx="6" fill="rgba(15,23,42,0.85)" stroke="rgba(255,255,255,0.1)"/>' +
        '<text x="680" y="410" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" fill="#38bdf8">Latency: 18ms (P99)</text>' +
      '</svg>';
      return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
    }

    /**
     * Transform JSON-like text outside of double-quoted string literals.
     * Ensures comments, trailing commas, or unquoted keys inside string values are never corrupted.
     */
    function transformOutsideJsonStrings(text) {
      let out = '';
      let i = 0;
      const len = text.length;
      while (i < len) {
        const ch = text[i];
        // Preserve double-quoted strings verbatim
        if (ch === '"') {
          out += ch;
          i++;
          while (i < len) {
            const c = text[i];
            out += c;
            i++;
            if (c === '\\' && i < len) {
              out += text[i];
              i++;
            } else if (c === '"') {
              break;
            }
          }
          continue;
        }
        // Strip /* ... */ comments outside strings
        if (ch === '/' && text[i + 1] === '*') {
          i += 2;
          while (i < len && !(text[i] === '*' && text[i + 1] === '/')) i++;
          i += 2;
          continue;
        }
        // Strip // ... comments outside strings
        if (ch === '/' && text[i + 1] === '/') {
          i += 2;
          while (i < len && text[i] !== '\n' && text[i] !== '\r') i++;
          continue;
        }
        // Normalize curly quotes outside strings
        if (ch === '\u201C' || ch === '\u201D') {
          out += '"';
          i++;
          continue;
        }
        if (ch === '\u2018' || ch === '\u2019') {
          out += "'";
          i++;
          continue;
        }
        // Skip trailing comma before } or ]
        if (ch === ',') {
          let j = i + 1;
          while (j < len && /\s/.test(text[j])) j++;
          if (text[j] === '}' || text[j] === ']') {
            i++;
            continue;
          }
        }
        // Convert Python True/False/None tokens outside strings
        if (/[A-Za-z_$]/.test(ch)) {
          let j = i + 1;
          while (j < len && /[A-Za-z0-9_$-]/.test(text[j])) j++;
          const ident = text.slice(i, j);
          if (ident === 'True') { out += 'true'; i = j; continue; }
          if (ident === 'False') { out += 'false'; i = j; continue; }
          if (ident === 'None') { out += 'null'; i = j; continue; }
          // Quote unquoted object key when preceded by { or , (ignoring whitespace) and followed by :
          let k = j;
          while (k < len && /\s/.test(text[k])) k++;
          let p = out.length - 1;
          while (p >= 0 && /\s/.test(out[p])) p--;
          if (text[k] === ':' && (p < 0 || out[p] === '{' || out[p] === ',')) {
            out += '"' + ident + '"';
            i = j;
            continue;
          }
          out += ident;
          i = j;
          continue;
        }
        out += ch;
        i++;
      }
      return out;
    }

    /**
     * Lenient JSON Pre-Repair & Sanitization (Section 7.2)
     * Deterministically fixes mild LLM hallucinations (trailing commas, Python literals, unquoted keys, markdown wrappers)
     * so that parsing succeeds without wasting LLM retry turns.
     */
    function tryRepairJson(raw) {
      if (typeof raw !== 'string') return raw;
      let text = raw.trim();

      // 1. Strip markdown code block wrapper if embedded inside
      if (text.startsWith('```')) {
        text = text.replace(/^```[a-zA-Z0-9_-]*\r?\n/, '').replace(/\r?\n```\s*$/, '').trim();
      }

      // 2. String-safe comment removal, trailing comma stripping, Python literal & unquoted key repair
      text = transformOutsideJsonStrings(text);

      // 3. Balance unclosed brackets if truncated
      let openBraces = 0;
      let openBrackets = 0;
      let inString = false;
      let escape = false;

      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (escape) {
          escape = false;
          continue;
        }
        if (ch === '\\') {
          escape = true;
          continue;
        }
        if (ch === '"') {
          inString = !inString;
          continue;
        }
        if (!inString) {
          if (ch === '{') openBraces++;
          else if (ch === '}') openBraces = Math.max(0, openBraces - 1);
          else if (ch === '[') openBrackets++;
          else if (ch === ']') openBrackets = Math.max(0, openBrackets - 1);
        }
      }

      if (openBrackets > 0) {
        text += ']'.repeat(openBrackets);
      }
      if (openBraces > 0) {
        text += '}'.repeat(openBraces);
      }

      return text;
    }

    /**
     * Multi-Layer Model Input Validator & Normalizer (Section 7.1 & 7.2)
     * Performs comprehensive validation from byte limits to JSON syntax, protocol schema, and component contracts.
     */
    function validateModelInput(rawText, config = DEFAULT_CONFIG) {
      const cfg = { ...DEFAULT_CONFIG, ...(config || {}) };
      const repairs = [];

      if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
        return {
          valid: false,
          errorType: 'EMPTY_INPUT',
          error: '模型输入内容为空，未检测到有效 DSL 数据',
          path: 'root',
          dsl: null,
          repairs: [],
        };
      }

      // Check payload size
      if (rawText.length > (cfg.maxDslBytes || 128 * 1024)) {
        return {
          valid: false,
          errorType: 'PAYLOAD_OVERFLOW',
          error: `模型输入数据体积 (${Math.round(rawText.length / 1024)}KB) 超过安全配额限制 (${Math.round((cfg.maxDslBytes || 128 * 1024) / 1024)}KB)`,
          path: 'root',
          dsl: null,
          repairs: [],
        };
      }

      let parsed = null;
      let parseErr = null;

      // 1. Direct JSON parse
      try {
        parsed = JSON.parse(rawText);
      } catch (err) {
        parseErr = err;
      }

      // 2. Lenient repair if direct parse failed
      if (!parsed && cfg.autoRepairEnabled !== false) {
        try {
          const repaired = tryRepairJson(rawText);
          parsed = JSON.parse(repaired);
          repairs.push('自动清洗修复了非标准 JSON 语法（引号/尾随逗号/格式闭合）');
        } catch (_) {}
      }

      if (!parsed) {
        return {
          valid: false,
          errorType: 'JSON_SYNTAX_ERROR',
          error: 'JSON 语法解析错误: ' + (parseErr ? parseErr.message : '无法解析为合法的 JSON 对象'),
          path: 'JSON 语法',
          dsl: null,
          repairs,
        };
      }

      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return {
          valid: false,
          errorType: 'INVALID_ROOT_TYPE',
          error: 'DSL 顶层必须为一个 Object 对象，而非 Array 或基本类型',
          path: 'root',
          dsl: null,
          repairs,
        };
      }

      // Root protocol validation
      if (!parsed.protocol) {
        if (cfg.autoRepairEnabled !== false) {
          parsed.protocol = 'agent-genui';
          repairs.push('补充缺失的根协议字段: protocol="agent-genui"');
        } else {
          return {
            valid: false,
            errorType: 'MISSING_PROTOCOL',
            error: '缺少必填协议标识字段: protocol (应为 "agent-genui")',
            path: 'root.protocol',
            dsl: null,
            repairs,
          };
        }
      } else if (parsed.protocol !== 'agent-genui') {
        return {
          valid: false,
          errorType: 'UNSUPPORTED_PROTOCOL',
          error: `不支持的协议标识: "${parsed.protocol}"，必须为 "agent-genui"`,
          path: 'root.protocol',
          dsl: null,
          repairs,
        };
      }

      // Version validation
      if (!parsed.version) {
        parsed.version = '1.0';
        repairs.push('补充缺失的根版本号: version="1.0"');
      } else if (parsed.version !== '1.0') {
        if (cfg.strictMode) {
          return {
            valid: false,
            errorType: 'UNSUPPORTED_VERSION',
            error: `协议版本 "${parsed.version}" 暂不支持，当前仅支持 "1.0"`,
            path: 'root.version',
            dsl: null,
            repairs,
          };
        } else {
          const origVersion = parsed.version;
          parsed.version = '1.0';
          repairs.push(`已自动将版本 ${origVersion} 降级兼容为 1.0`);
        }
      }

      // ID validation
      if (!parsed.id) {
        parsed.id = 'ui_' + Math.random().toString(36).substring(2, 9);
        repairs.push('自动生成全局根 ID: ' + parsed.id);
      }

      // Layout validation
      if (!parsed.layout || typeof parsed.layout !== 'object') {
        parsed.layout = { type: 'stack', gap: 'md' };
        repairs.push('补齐默认根布局: { type: "stack", gap: "md" }');
      } else {
        if (!parsed.layout.type) {
          parsed.layout.type = 'stack';
        }
        if (!parsed.layout.gap) {
          parsed.layout.gap = 'md';
        }
      }

      // Children validation
      if (!parsed.children) {
        return {
          valid: false,
          errorType: 'MISSING_CHILDREN',
          error: '缺失关键字段 children (组件节点列表)',
          path: 'root.children',
          dsl: null,
          repairs,
        };
      }

      if (!Array.isArray(parsed.children)) {
        if (typeof parsed.children === 'object' && parsed.children !== null) {
          parsed.children = [parsed.children];
          repairs.push('将单个 child 对象自动转换为 children 数组');
        } else {
          return {
            valid: false,
            errorType: 'INVALID_CHILDREN_TYPE',
            error: 'children 字段必须为包含组件节点的 Array 数组',
            path: 'root.children',
            dsl: null,
            repairs,
          };
        }
      }

      if (parsed.children.length === 0) {
        return {
          valid: false,
          errorType: 'EMPTY_CHILDREN',
          error: 'children 节点数组为空，没有可呈现的组件内容',
          path: 'root.children',
          dsl: null,
          repairs,
        };
      }

      if (parsed.children.length > (cfg.maxNodesLimit || 50)) {
        return {
          valid: false,
          errorType: 'NODE_LIMIT_EXCEEDED',
          error: `组件节点数量 (${parsed.children.length}) 超过安全配额限制 (${cfg.maxNodesLimit || 50})`,
          path: 'root.children',
          dsl: null,
          repairs,
        };
      }

      // Registered component types (Full 7-dimensional coverage)
      const registeredTypes = [
        'card', 'metric', 'code', 'chart', 'diagram', 'table', 'form', 'comparison', 'taskPlan',
        'callout', 'text', 'markdown', 'list', 'badge', 'accordion', 'grid', 'stack', 'split',
        'container', 'button', 'input', 'select', 'switch', 'slider', 'datePicker', 'diffViewer',
        'diff', 'jsonViewer', 'treeView', 'terminal', 'image', 'imageGallery', 'audio', 'video',
        'approval', 'timeline', 'checklist', 'choice', 'canvas', 'html', 'widget'
      ];
      const seenIds = new Set();

      for (let idx = 0; idx < parsed.children.length; idx++) {
        const child = parsed.children[idx];
        const path = `children[${idx}]`;

        if (!child || typeof child !== 'object') {
          return {
            valid: false,
            errorType: 'INVALID_NODE',
            error: `节点 #${idx} 结构非法，必须为 Object 对象`,
            path,
            dsl: null,
            repairs,
          };
        }

        if (!child.id) {
          child.id = 'node_' + idx + '_' + Math.random().toString(36).substring(2, 6);
          repairs.push(`节点 #${idx} 自动分配稳定 ID: ${child.id}`);
        } else {
          if (seenIds.has(child.id)) {
            if (cfg.strictMode) {
              return {
                valid: false,
                errorType: 'DUPLICATE_NODE_ID',
                error: `节点 ID 重复冲突: "${child.id}"，每个节点 id 必须全局唯一`,
                path: `${path}.id`,
                dsl: null,
                repairs,
              };
            } else {
              child.id = `${child.id}_${idx}`;
              repairs.push(`节点 #${idx} 重复 ID 自动重命名为: ${child.id}`);
            }
          }
          seenIds.add(child.id);
        }

        if (!child.version) {
          child.version = '1';
        }

        if (!child.type) {
          return {
            valid: false,
            errorType: 'MISSING_NODE_TYPE',
            error: `节点 #${idx} (ID: ${child.id}) 缺少必填组件类型 type`,
            path: `${path}.type`,
            dsl: null,
            repairs,
          };
        }

        if (!registeredTypes.includes(child.type)) {
          if (cfg.strictMode) {
            return {
              valid: false,
              errorType: 'UNKNOWN_COMPONENT_TYPE',
              error: `未知组件类型 "${child.type}"，系统未注册该组件`,
              path: `${path}.type`,
              dsl: null,
              repairs,
            };
          } else {
            child.fallbackType = child.type;
            child.type = 'card';
            repairs.push(`未知组件类型 ${child.fallbackType} 自动降级为 card 展示`);
          }
        }

        if (!child.props || typeof child.props !== 'object') {
          child.props = {};
          repairs.push(`节点 #${idx} (${child.type}) 初始化 props 属性对象`);
        }

        // Component-specific contract checks
        if (child.type === 'chart') {
          const p = child.props;
          const hasChartData = Boolean(p.series || p.data || p.dataset || p.points || typeof p.value === 'number');
          if (!hasChartData) {
            return {
              valid: false,
              errorType: 'CHART_MISSING_DATA',
              error: `chart 组件 (${child.id}) 缺失必要的数据集配置 (props.series / data / dataset / points / value)`,
              path: `${path}.props.series`,
              dsl: null,
              repairs,
            };
          }
        }

        if (child.type === 'diagram') {
          if (!child.props.dsl && !child.props.nodes && !child.props.code && !child.props.content && !child.props.mermaidCode && !child.props.diagramType) {
            return {
              valid: false,
              errorType: 'DIAGRAM_MISSING_CONTENT',
              error: `diagram 组件 (${child.id}) 缺失拓扑或图形描述 (props.dsl / props.nodes / props.diagramType)`,
              path: `${path}.props.dsl`,
              dsl: null,
              repairs,
            };
          }
        }
      }

      return {
        valid: true,
        error: null,
        dsl: parsed,
        repairs,
      };
    }

    /** Parser & Normalizer with Deterministic Repair (Section 7.2) */
    function parseAndNormalizeDSL(rawText, config) {
      return validateModelInput(rawText, config);
    }

    /** Multi-layer Validator (Section 7.1) */
    function validateDSL(dsl, config) {
      const cfg = { ...DEFAULT_CONFIG, ...(config || {}) };
      const issues = [];

      if (!dsl || typeof dsl !== 'object') {
        return { valid: false, issues: [{ path: 'root', message: 'DSL 顶层必须为 Object' }] };
      }

      // Layer 1 & 2: Root Schema
      if (dsl.protocol !== 'agent-genui') {
        issues.push({ path: 'protocol', message: '协议名称必须为 agent-genui' });
      }
      if (dsl.version !== '1.0') {
        issues.push({ path: 'version', message: '协议版本暂仅支持 1.0' });
      }
      if (Array.isArray(dsl.children) && dsl.children.length > cfg.maxNodesLimit) {
        issues.push({ path: 'children', message: `节点数 (${dsl.children.length}) 超过安全配额限制 (${cfg.maxNodesLimit})` });
      }

      // Layer 3 & 4: Component Contracts & Semantics
      const registeredTypes = [
        'card', 'metric', 'code', 'chart', 'diagram', 'table', 'form', 'comparison', 'taskPlan',
        'callout', 'text', 'markdown', 'list', 'badge', 'accordion', 'grid', 'stack', 'split',
        'container', 'button', 'input', 'select', 'switch', 'slider', 'datePicker', 'diffViewer',
        'diff', 'jsonViewer', 'treeView', 'terminal', 'image', 'imageGallery', 'audio', 'video',
        'approval', 'timeline', 'checklist', 'choice', 'canvas', 'html', 'widget'
      ];
      const seenIds = new Set();

      (dsl.children || []).forEach((child, index) => {
        const path = `children[${index}]`;
        if (!child.id) {
          issues.push({ path: `${path}.id`, message: '节点缺少必填标识 id' });
        } else {
          if (seenIds.has(child.id)) {
            issues.push({ path: `${path}.id`, message: `节点 ID 重复: ${child.id}` });
          }
          seenIds.add(child.id);
        }

        if (!child.type) {
          issues.push({ path: `${path}.type`, message: '节点缺少组件类型 type' });
        } else if (!registeredTypes.includes(child.type)) {
          if (cfg.strictMode) {
            issues.push({ path: `${path}.type`, message: `未知组件类型: ${child.type}` });
          }
        }

        // Action check
        if (cfg.actionAllowlistCheck && child.props && child.props.submitAction) {
          if (typeof child.props.submitAction !== 'string' || !/^[a-zA-Z0-9._-]+$/.test(child.props.submitAction)) {
            issues.push({ path: `${path}.props.submitAction`, message: '动作 ID 格式不符合安全规范' });
          }
        }
        if ((child.type === 'canvas' || child.type === 'html' || child.type === 'widget')) {
          if (!child.props || typeof child.props.html !== 'string' || !child.props.html.trim()) {
            issues.push({ path: `${path}.props.html`, message: 'canvas/html 组件必须包含非空的 props.html 字符串' });
          }
        }
      });

      return {
        valid: issues.length === 0,
        issues,
      };
    }

    /** Component Error Boundary (Section 9.3) */
    class ComponentErrorBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
      }
      static getDerivedStateFromError(error) {
        return { hasError: true, error };
      }
      componentDidCatch(error, errorInfo) {
        console.error('[GenUI ErrorBoundary]', error, errorInfo);
      }
      render() {
        if (this.state.hasError) {
          return h('div', { className: 'dgen-fallback-box' },
            h('strong', null, '⚠️ 渲染错误捕获 (Error Boundary)'),
            h('p', { style: { margin: '4px 0 0' } }, this.state.error?.message || '组件渲染失败')
          );
        }
        return this.props.children;
      }
    }


    /**
     * Mermaid Engine & Compilers (Aligning with agent-genui-system-design.md)
     */
    let _mermaidReady = false;
    let _mermaidThemeDark = null;
    let _mermaidPromise = null;

    function isHostDarkTheme() {
      if (typeof document === 'undefined') return false;
      return Boolean(
        document.body?.hasAttribute('data-ds-dark-theme') ||
        document.documentElement?.hasAttribute('data-ds-dark-theme') ||
        document.body?.classList.contains('dark') ||
        document.documentElement?.classList.contains('dark')
      );
    }

    function initMermaidWithTheme(mmd) {
      const isDark = isHostDarkTheme();
      if (_mermaidReady && _mermaidThemeDark === isDark) return;
      mmd.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        suppressErrorRendering: true,
        theme: isDark ? 'dark' : 'neutral',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        themeVariables: {
          fontSize: '12px',
          primaryColor: isDark ? '#1e293b' : '#f8fafc',
          primaryBorderColor: isDark ? '#7aaaff' : '#4176e6',
          primaryTextColor: isDark ? '#f8fafc' : '#0f172a',
          lineColor: isDark ? '#7aaaff' : '#4176e6',
          textColor: isDark ? '#f8fafc' : '#0f172a',
          mainBkg: isDark ? '#1b1b1c' : '#ffffff',
          nodeBorder: isDark ? '#43454a' : '#e2e8f0',
          actorBkg: isDark ? '#232324' : '#f8fafc',
          actorBorder: isDark ? '#7aaaff' : '#4176e6',
          actorTextColor: isDark ? '#f8fafc' : '#0f172a',
          actorLineColor: isDark ? '#61666b' : '#cbd5e1',
          signalColor: isDark ? '#7aaaff' : '#4176e6',
          signalTextColor: isDark ? '#f8fafc' : '#0f172a',
          labelBoxBkgColor: isDark ? '#1b1b1c' : '#ffffff',
          labelBoxBorderColor: isDark ? '#43454a' : '#e2e8f0',
          labelTextColor: isDark ? '#f8fafc' : '#0f172a',
          loopTextColor: isDark ? '#f8fafc' : '#0f172a',
          noteBkgColor: isDark ? '#232324' : '#eff6ff',
          noteBorderColor: isDark ? '#7aaaff' : '#4176e6',
          noteTextColor: isDark ? '#f8fafc' : '#1e3a8a',
          edgeLabelBackground: isDark ? '#232324' : '#ffffff',
          attributeBackgroundColorEven: isDark ? '#232324' : '#f8fafc',
          attributeBackgroundColorOdd: isDark ? '#1b1b1c' : '#ffffff',
        }
      });
      _mermaidReady = true;
      _mermaidThemeDark = isDark;
    }

    function ensureMermaid() {
      if (typeof window === 'undefined') return Promise.resolve(null);
      if (window.mermaid) {
        try {
          initMermaidWithTheme(window.mermaid);
        } catch (e) {
          console.warn('[GenUI Mermaid init warning]:', e);
        }
        return Promise.resolve(window.mermaid);
      }

      if (!_mermaidPromise) {
        _mermaidPromise = new Promise((resolve) => {
          const tryLoad = (src, fallback) => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = () => {
              try {
                initMermaidWithTheme(window.mermaid);
                resolve(window.mermaid);
              } catch (e) {
                if (fallback) fallback();
                else resolve(null);
              }
            };
            s.onerror = () => {
              if (fallback) fallback();
              else resolve(null);
            };
            document.head.appendChild(s);
          };

          // 1. Try local bundled vendor path served by DSH
          tryLoad('/deepseek-genui/vendor/mermaid.min.js', () => {
            // 2. Fallback to official CDN
            tryLoad('https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js', () => {
              resolve(null);
            });
          });
        });
      }
      return _mermaidPromise;
    }

    function compileSequenceToMermaid(actors, steps) {
      const sanitize = (s) => (s || '').replace(/[\"\:\;\#\n\r]/g, ' ').trim();
      const actorMap = new Map();
      actors.forEach((a, idx) => actorMap.set(a, 'A' + idx));
      let code = 'sequenceDiagram\n  autonumber\n';
      actors.forEach((a) => {
        code += '  participant ' + actorMap.get(a) + ' as ' + sanitize(a) + '\n';
      });
      steps.forEach((st) => {
        const fromId = actorMap.get(st.from) || 'A0';
        const toId = actorMap.get(st.to) || 'A1';
        const msg = sanitize(st.msg || '');
        if (fromId === toId) {
          code += '  Note over ' + fromId + ': ' + msg + '\n';
        } else if (msg.includes('返回') || msg.includes('响应')) {
          code += '  ' + fromId + '-->>' + toId + ': ' + msg + '\n';
        } else {
          code += '  ' + fromId + '->>' + toId + ': ' + msg + '\n';
        }
      });
      return code;
    }

    function compileFlowchartToMermaid(nodes, edges, direction = 'LR') {
      const sanitize = (s) => (s || '').replace(/[\"\[\]\(\)\{\}\;\n\r]/g, ' ').trim();
      const safeId = (id) => {
        const raw = String(id || '').trim();
        if (!raw) return 'node_0';
        const lower = raw.toLowerCase();
        if (['end', 'subgraph', 'class', 'style', 'click', 'default'].includes(lower) || /^[0-9]/.test(raw)) {
          return 'node_' + raw;
        }
        return raw.replace(/[^a-zA-Z0-9_-]/g, '_');
      };

      let code = 'flowchart ' + direction + '\n';
      (nodes || []).forEach((n) => {
        const sid = safeId(n.id);
        const shape = n.shape || 'rect';
        const label = sanitize(n.label || n.id);
        if (shape === 'diamond') {
          code += '  ' + sid + '{"' + label + '"}\n';
        } else if (shape === 'round') {
          code += '  ' + sid + '("' + label + '")\n';
        } else {
          code += '  ' + sid + '["' + label + '"]\n';
        }
      });
      if (edges && edges.length > 0) {
        edges.forEach((e) => {
          const fromSid = safeId(e.from);
          const toSid = safeId(e.to);
          if (e.label) {
            code += '  ' + fromSid + ' -->|' + sanitize(e.label) + '| ' + toSid + '\n';
          } else {
            code += '  ' + fromSid + ' --> ' + toSid + '\n';
          }
        });
      } else {
        for (let i = 0; i < (nodes || []).length - 1; i++) {
          code += '  ' + safeId(nodes[i].id) + ' --> ' + safeId(nodes[i + 1].id) + '\n';
        }
      }
      return code;
    }

    function compileErToMermaid(tables, relations) {
      let code = 'erDiagram\n';
      if (relations && relations.length > 0) {
        relations.forEach((rel) => {
          code += '  ' + rel + '\n';
        });
      }
      tables.forEach((t) => {
        const cleanName = (t.name || '').replace(/[\s\(\)\（\）]/g, '_').toUpperCase();
        code += '  ' + cleanName + ' {\n';
        (t.columns || []).forEach((c) => {
          const type = (c.type || 'string').toLowerCase();
          const colName = (c.name || 'col').replace(/[\s\(\)\（\）]/g, '_');
          const flag = c.name.includes('(PK)') || c.pk ? ' PK' : (c.name.includes('(FK)') || c.fk ? ' FK' : '');
          code += '    ' + type + ' ' + colName + flag + '\n';
        });
        code += '  }\n';
      });
      return code;
    }

    function compileStateToMermaid(states, transitions) {
      let code = 'stateDiagram-v2\n';
      const sanitize = (s) => (s || '').replace(/[\"\[\]\(\)\{\}\;\:\n\r]/g, ' ').trim();
      const safeId = (id) => {
        const raw = String(id || '').trim();
        if (!raw) return 's0';
        if (['end', 'state', 'note', 'class'].includes(raw.toLowerCase()) || /^[0-9]/.test(raw)) {
          return 's_' + raw;
        }
        return raw.replace(/[^a-zA-Z0-9_-]/g, '_');
      };

      (states || []).forEach((st) => {
        const sid = safeId(st.id);
        const label = sanitize(st.label || st.id);
        if (label && label !== sid) {
          code += '  state "' + label + '" as ' + sid + '\n';
        }
      });

      if (transitions && transitions.length > 0) {
        transitions.forEach((tr) => {
          const fromId = safeId(tr.from);
          const toId = safeId(tr.to);
          const label = sanitize(tr.label || tr.event || '');
          if (label) {
            code += '  ' + fromId + ' --> ' + toId + ': ' + label + '\n';
          } else {
            code += '  ' + fromId + ' --> ' + toId + '\n';
          }
        });
      } else {
        code += '  [*] --> ' + safeId(states[0]?.id || 'start') + '\n';
        for (let i = 0; i < (states || []).length - 1; i++) {
          code += '  ' + safeId(states[i].id) + ' --> ' + safeId(states[i + 1].id) + '\n';
        }
        code += '  ' + safeId(states[(states || []).length - 1]?.id || 'end') + ' --> [*]\n';
      }
      return code;
    }

    function compileArchitectureToMermaid(tiers) {
      if (!Array.isArray(tiers) || tiers.length === 0) {
        return 'flowchart LR\n  A["接入层"] --> B["网关层"] --> C["核心服务"] --> D[("存储缓存")]';
      }

      let code = 'flowchart LR\n';
      const nodeMap = [];

      tiers.forEach((t, ti) => {
        const tierId = 'T' + ti;
        const tierTitle = t.name || `层级 ${ti + 1}`;
        code += `  subgraph ${tierId}["${tierTitle}"]\n`;
        const tierNodeIds = [];
        (t.nodes || []).forEach((n, ni) => {
          const nodeName = typeof n === 'string' ? n : (n.name || n.label || `节点 ${ni + 1}`);
          const nodeId = `T${ti}_N${ni}`;
          tierNodeIds.push(nodeId);

          const isStorage = tierTitle.includes('存储') || tierTitle.includes('DB') || tierTitle.includes('数据库')
            || nodeName.includes('Redis') || nodeName.includes('SQL') || nodeName.includes('库');
          if (isStorage) {
            code += `    ${nodeId}[("${nodeName}")]\n`;
          } else {
            code += `    ${nodeId}["${nodeName}"]\n`;
          }
        });
        code += '  end\n';
        nodeMap.push(tierNodeIds);
      });

      // Semantic Architectural DAG Connections:
      // 1. All client nodes in Tier 0 converge into Ingress of Tier 1 (e.g. WAF)
      if (nodeMap.length >= 2) {
        const clientTier = nodeMap[0];
        const gatewayTier = nodeMap[1];
        if (clientTier.length > 0 && gatewayTier.length > 0) {
          const ingress = gatewayTier[0];
          clientTier.forEach((c) => {
            code += `  ${c} --> ${ingress}\n`;
          });
          // Internal Gateway flow: WAF -> Kong, Kong -> Auth
          for (let g = 0; g < gatewayTier.length - 1; g++) {
            if (g === 1 && gatewayTier.length >= 3) {
              code += `  ${gatewayTier[1]} -. 鉴权 .-> ${gatewayTier[2]}\n`;
            } else {
              code += `  ${gatewayTier[g]} --> ${gatewayTier[g + 1]}\n`;
            }
          }
        }
      }

      // 2. Gateway Dispatch (Kong) -> Core Services (Tier 2)
      if (nodeMap.length >= 3) {
        const gatewayTier = nodeMap[1];
        const serviceTier = nodeMap[2];
        const dispatchNode = gatewayTier.length > 1 ? gatewayTier[1] : gatewayTier[0];
        serviceTier.forEach((svc) => {
          code += `  ${dispatchNode} --> ${svc}\n`;
        });
      }

      // 3. Core Services (Tier 2) -> Storage & Cache (Tier 3)
      if (nodeMap.length >= 4) {
        const serviceTier = nodeMap[2];
        const storageTier = nodeMap[3];
        serviceTier.forEach((svc, sIdx) => {
          const targetDb = storageTier[sIdx % storageTier.length];
          code += `  ${svc} --> ${targetDb}\n`;
        });
      }

      return code;
    }

    /**
     * Component: MermaidDiagramBody (Raw SVG Rendering inside card or toolbar)
     */
    function MermaidDiagramBody({ code, fallbackSvg }) {
      const [svgHtml, setSvgHtml] = useState(null);
      const [error, setError] = useState(null);
      const [loading, setLoading] = useState(true);
      const [viewSource, setViewSource] = useState(false);

      useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError(null);

        ensureMermaid().then(async (mmd) => {
          if (cancelled) return;
          if (!mmd) {
            setError('Mermaid 引擎离线或加载超时，已平滑降级至原生高精度 SVG 模式呈现');
            setLoading(false);
            return;
          }
          const uniqueId = 'dgen-mmd-' + Math.random().toString(36).slice(2, 9);
          try {
            const { svg } = await mmd.render(uniqueId, code);
            if (!cancelled) {
              setSvgHtml(svg);
              setLoading(false);
            }
          } catch (err) {
            if (!cancelled) {
              console.warn('[GenUI Mermaid parse error]:', err);
              try {
                const stray = document.getElementById(uniqueId);
                if (stray) stray.remove();
                const strayWrapper = document.getElementById('d' + uniqueId);
                if (strayWrapper) strayWrapper.remove();
              } catch (_) {}
              setError(err.message || String(err));
              setLoading(false);
            }
          }
        });

        return () => { cancelled = true; };
      }, [code]);

      return h('div', { style: { width: '100%' } },
        loading && !svgHtml && !fallbackSvg && h('div', { className: 'dgen-diagram-loading' },
          h('div', { className: 'dgen-spinner' }),
          h('span', null, '正在调用 Mermaid 引擎编译渲染...')
        ),
        svgHtml ? h('div', {
          className: 'dgen-mermaid-output',
          dangerouslySetInnerHTML: { __html: svgHtml }
        }) : (fallbackSvg ? fallbackSvg() : (error ? h('div', {
          style: {
            padding: '12px 14px',
            borderRadius: '8px',
            background: 'color-mix(in srgb, var(--dsw-alias-status-danger, #ef4444) 10%, transparent)',
            border: '1px solid var(--dsw-alias-status-danger, #ef4444)',
            fontSize: '12px',
            lineHeight: 1.5,
            color: 'var(--dsw-alias-label-primary)'
          }
        },
          h('div', { style: { fontWeight: 600, color: 'var(--dsw-alias-status-danger, #ef4444)', marginBottom: '4px' } }, '⚠️ 图表解析失败'),
          h('div', { style: { color: 'var(--dsw-alias-label-secondary)', fontSize: '11px', fontFamily: 'monospace' } }, error)
        ) : null))
      );
    }

    /**
     * Component: MermaidDiagram (Frameless Graphic Canvas)
     */
    function MermaidDiagram({ code, fallbackSvg, title }) {
      return h('div', { className: 'dgen-diagram-block' },
        title ? h('div', { className: 'dgen-node-card-head' },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
            h('h3', { className: 'dgen-node-title' }, title),
            h('span', { style: { fontSize: '10px', padding: '2px 7px', borderRadius: '4px', background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary,#3b82f6) 12%, transparent)', color: 'var(--dsw-alias-state-business-primary,#3b82f6)', fontWeight: 600 } }, 'Mermaid')
          )
        ) : null,
        h(MermaidDiagramBody, { code, fallbackSvg })
      );
    }

    /**
     * Component: ReactFlowArchitecture (Persistent Toolbars & Scrollable Swimlanes)
     */

    /**
     * Component: ComparisonCard (Interactive Plan Selection with Radio & Submit)
     */
    function ComparisonCard({ options = [], criteria = [], recommendedOptionId, recommendationReason, onSelect }) {
      const [selectedId, setSelectedId] = useState(recommendedOptionId || options[0]?.id || null);
      const [submitted, setSubmitted] = useState(false);
      const radioName = useMemo(() => 'dgen-compare-' + Math.random().toString(36).slice(2, 8), []);

      useEffect(() => {
        setSelectedId(recommendedOptionId || options[0]?.id || null);
        setSubmitted(false);
      }, [recommendedOptionId, options]);

      const handleChoose = (optId) => {
        setSelectedId(optId);
        setSubmitted(false);
      };

      const handleSubmit = () => {
        const chosen = options.find((o) => o.id === selectedId);
        if (chosen && onSelect) {
          onSelect(chosen);
          setSubmitted(true);
        }
      };

      const selectedOpt = options.find((o) => o.id === selectedId);

      return h('div', { className: 'dgen-comparison-card' },
        recommendationReason && h('div', { className: 'dgen-callout', style: { marginBottom: '8px' } },
          h('strong', null, '💡 推荐决策方案: '),
          recommendationReason
        ),
        h('div', { className: 'dgen-compare-grid' },
          options.map((opt) => {
            const isSelected = opt.id === selectedId;
            const isRecom = opt.id === recommendedOptionId;
            const optTitle = opt.label || opt.name || opt.id;
            return h('div', {
              key: opt.id,
              className: 'dgen-compare-col' + (isSelected ? ' selected' : '') + (isRecom ? ' dgen-compare-recom' : ''),
              style: {
                cursor: 'pointer',
                borderColor: isSelected ? 'var(--dsw-alias-state-business-primary,#3b82f6)' : (isRecom ? 'color-mix(in srgb, var(--dsw-alias-state-business-primary,#3b82f6) 40%, var(--dsw-alias-border-l4))' : 'var(--dsw-alias-border-l4)'),
                background: isSelected ? 'color-mix(in srgb, var(--dsw-alias-state-business-primary,#3b82f6) 10%, var(--dsw-alias-bg-layer-2))' : 'var(--dsw-alias-bg-layer-1)',
                boxShadow: isSelected ? '0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary,#3b82f6) 30%, transparent)' : 'none',
                position: 'relative',
              },
              onClick: () => handleChoose(opt.id)
            },
              isRecom && h('span', { className: 'dgen-badge-recom' }, '推荐'),
              h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                  h('input', {
                    type: 'radio',
                    name: radioName,
                    checked: isSelected,
                    onChange: () => handleChoose(opt.id),
                    style: { cursor: 'pointer', accentColor: 'var(--dsw-alias-state-business-primary,#3b82f6)', margin: 0 }
                  }),
                  h('strong', { style: { fontSize: '13px', color: 'var(--dsw-alias-label-primary)' } }, optTitle)
                ),
                opt.score !== undefined && h('span', { className: 'dgen-version-badge' }, `${opt.score} 分`)
              ),
              Array.isArray(opt.pros) && opt.pros.length > 0 && h('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)', lineHeight: '1.5' } },
                h('div', { style: { color: '#38a169', fontWeight: 600 } }, '✓ 优势'),
                opt.pros.map((p, pi) => h('div', { key: pi }, '• ' + p))
              ),
              Array.isArray(opt.cons) && opt.cons.length > 0 && h('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)', lineHeight: '1.5' } },
                h('div', { style: { color: '#e53e3e', fontWeight: 600 } }, '✕ 劣势'),
                opt.cons.map((c, ci) => h('div', { key: ci }, '• ' + c))
              ),
              criteria.map((c, ci) => {
                if (typeof c === 'string') {
                  return h('div', { key: ci, style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, '• ' + c);
                }
                return h('div', { key: c.key || ci, style: { fontSize: '11px', lineHeight: '1.5', display: 'flex', flexDirection: 'column', marginTop: '4px' } },
                  h('span', { style: { color: 'var(--dsw-alias-label-secondary)', fontWeight: 600 } }, c.label),
                  h('span', { style: { color: 'var(--dsw-alias-label-primary)' } }, c.values?.[opt.id] || '-')
                );
              }),
              h('button', {
                type: 'button',
                className: isSelected ? 'dgen-btn-primary' : 'dgen-btn-xs',
                style: { marginTop: 'auto', paddingTop: '6px', width: '100%' },
                onClick: (e) => {
                  e.stopPropagation();
                  handleChoose(opt.id);
                }
              }, isSelected ? '✓ 当前已选中' : '点击选择此方案')
            );
          })
        ),
        h('div', {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: '16px',
            paddingTop: '12px',
            borderTop: '1px dashed var(--dsw-alias-border-l4)',
            flexWrap: 'wrap',
            gap: '10px'
          }
        },
          h('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } },
            '已选方案: ',
            h('strong', { style: { color: 'var(--dsw-alias-state-business-primary,#3b82f6)', fontSize: '13px' } }, selectedOpt ? (selectedOpt.label || selectedOpt.name || selectedOpt.id) : '未选择'),
            submitted && h('span', { style: { marginLeft: '10px', color: '#38a169', fontWeight: 600 } }, '✓ 已提交确认采纳')
          ),
          h('button', {
            type: 'button',
            className: 'dgen-btn-primary',
            disabled: !selectedId,
            onClick: handleSubmit
          }, submitted ? '重新提交方案' : '确认并采纳此方案')
        )
      );
    }

    function ReactFlowArchitecture({ tiers, title, edges }) {
      const boxRef = useRef(null);
      const containerWidth = useContainerWidth(boxRef, 760);
      const isNarrow = containerWidth < 600;
      const [mode, setMode] = useState('topology');
      const [hoveredNode, setHoveredNode] = useState(null);
      const [copied, setCopied] = useState(false);

      const safeTiers = useMemo(() => {
        const raw = (tiers && tiers.length > 0) ? tiers : [
          { name: '接入层 (Client)', nodes: ['Web 宿主', '移动端 App', '桌面端 DSH'] },
          { name: '网关层 (API Gateway)', nodes: ['WAF 防护', 'Kong 网关', 'OAuth2 鉴权中心'] },
          { name: '服务层 (Core Services)', nodes: ['Agent Runtime', 'GenUI 渲染服务', '任务编排器'] },
          { name: '存储层 (Storage & DB)', nodes: ['Redis 缓存', 'PostgreSQL', '向量数据库'] },
        ];
        return raw.map((tier, ti) => ({
          name: tier.name || `层级 ${ti + 1}`,
          nodes: (tier.nodes || []).map((node, ni) => {
            if (typeof node === 'string') {
              return { id: `t${ti}_n${ni}`, name: node };
            }
            return {
              id: node.id || `t${ti}_n${ni}`,
              name: node.name || node.label || `节点 ${ni + 1}`,
              role: node.role || node.desc || node.sub,
              badge: node.badge || node.tag
            };
          })
        }));
      }, [tiers]);

      const mmdCode = useMemo(() => compileArchitectureToMermaid(safeTiers), [safeTiers]);

      const handleCopyMermaid = () => {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(mmdCode);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }
      };

      // Realistic Architectural DAG connections
      const dynamicEdges = useMemo(() => {
        if (Array.isArray(edges) && edges.length > 0) {
          return edges;
        }
        const edgeList = [];
        const T = safeTiers.length;
        if (T < 2) return edgeList;

        // Tier 0 (Clients) -> Tier 1 (Gateway Ingress Node 0, e.g. WAF)
        const t0 = safeTiers[0].nodes;
        const t1 = safeTiers[1].nodes;
        t0.forEach((_, cIdx) => {
          edgeList.push({ from: [0, cIdx], to: [1, 0], type: 'ingress' });
        });

        // Gateway internal pipeline: WAF (1,0) -> Kong (1,1) -> OAuth2 (1,2)
        if (t1.length >= 2) {
          edgeList.push({ from: [1, 0], to: [1, 1], type: 'pipe' });
          if (t1.length >= 3) {
            edgeList.push({ from: [1, 1], to: [1, 2], type: 'auth', dashed: true });
          }
        }

        // Kong Gateway -> Core Services (Tier 2) fan-out
        if (T >= 3) {
          const t2 = safeTiers[2].nodes;
          const gwIdx = t1.length >= 2 ? [1, 1] : [1, 0];
          t2.forEach((_, sIdx) => {
            edgeList.push({ from: gwIdx, to: [2, sIdx], type: 'dispatch' });
          });
        }

        // Core Services (Tier 2) -> Storage (Tier 3)
        if (T >= 4) {
          const t2 = safeTiers[2].nodes;
          const t3 = safeTiers[3].nodes;
          if (t3.length > 0) {
            t2.forEach((_, sIdx) => {
              const primaryDb = sIdx % t3.length;
              edgeList.push({ from: [2, sIdx], to: [3, primaryDb], type: 'persist' });
              // Shared cache / vector connections
              if (primaryDb !== 0 && sIdx % 2 === 0) {
                edgeList.push({ from: [2, sIdx], to: [3, 0], type: 'cache', dashed: true });
              }
            });
          }
        }

        return edgeList;
      }, [safeTiers, edges]);

      // Compute responsive SVG curves matching actual fluid container columns
      const gridGap = 16;
      const tierPad = 10;
      const tierTitleH = 24;
      const tierTitleGap = 8;
      const nodeH = 56;
      const nodeGap = 8;
      const maxNodesInTier = useMemo(
        () => Math.max(1, ...safeTiers.map((t) => (t.nodes || []).length)),
        [safeTiers]
      );
      const gridInnerW = Math.max(containerWidth - 24, 320);
      const desktopCanvasH = Math.max(220, tierPad * 2 + tierTitleH + tierTitleGap + maxNodesInTier * nodeH + Math.max(0, maxNodesInTier - 1) * nodeGap);

      const svgEdges = useMemo(() => {
        const T = safeTiers.length;
        if (T === 0 || isNarrow) return [];

        const colW = (gridInnerW - Math.max(0, T - 1) * gridGap) / T;
        const nodeCenterY = (ni) => tierPad + tierTitleH + tierTitleGap + ni * (nodeH + nodeGap) + nodeH / 2;

        return dynamicEdges.map((e, idx) => {
          const [fTi, fNi] = e.from;
          const [tTi, tNi] = e.to;

          const fromKey = `${fTi}-${fNi}`;
          const toKey = `${tTi}-${tNi}`;
          const isConnected = hoveredNode ? (hoveredNode === fromKey || hoveredNode === toKey) : false;

          let d = '';
          if (tTi > fTi) {
            const x1 = fTi * (colW + gridGap) + colW - tierPad + 4;
            const y1 = nodeCenterY(fNi);
            const x2 = tTi * (colW + gridGap) + tierPad - 4;
            const y2 = nodeCenterY(tNi);
            const dx = x2 - x1;

            if (Math.abs(y1 - y2) < 4) {
              d = `M ${x1} ${y1} L ${x2} ${y2}`;
            } else {
              d = `M ${x1} ${y1} C ${x1 + dx * 0.52} ${y1}, ${x2 - dx * 0.52} ${y2}, ${x2} ${y2}`;
            }
          } else if (tTi === fTi) {
            const colL = fTi * (colW + gridGap);
            const cardCenterX = colL + colW / 2;
            const y1 = nodeCenterY(fNi) + nodeH / 2;
            const y2 = nodeCenterY(tNi) - nodeH / 2;
            d = `M ${cardCenterX} ${y1} L ${cardCenterX} ${y2}`;
          }

          return {
            key: idx,
            d,
            dashed: e.dashed,
            fromKey,
            toKey,
            isConnected
          };
        });
      }, [safeTiers, dynamicEdges, hoveredNode, gridInnerW, isNarrow]);

      const defaultRole = (ti, ni) => {
        if (ti === 0) return '客户端接入';
        if (ti === 1) return ni === 0 ? '安全过滤与防护' : ni === 1 ? '动态路由分发' : '鉴权与凭证校验';
        if (ti === 2) return ni === 0 ? '智能 Agent 核心' : ni === 1 ? '动态界面渲染' : '流程与调度引擎';
        return ni === 0 ? '高速分布式缓存' : ni === 1 ? '核心关系型业务库' : '高维语义向量存储';
      };

      return h('div', { className: 'dgen-diagram-block' },
        h('div', { className: 'dgen-rf-toolbar' },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 } },
            h('h3', { className: 'dgen-node-title' }, title || '系统架构拓扑')
          ),
          h('div', { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } },
            h('button', {
              className: 'dgen-btn-xs',
              style: mode === 'topology' ? {
                background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary,#3b82f6) 12%, transparent)',
                color: 'var(--dsw-alias-state-business-primary,#3b82f6)',
                borderColor: 'var(--dsw-alias-state-business-primary,#3b82f6)',
                fontWeight: 600
              } : {},
              onClick: () => setMode('topology')
            }, '分层拓扑'),
            h('button', {
              className: 'dgen-btn-xs',
              style: mode === 'mermaid' ? {
                background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary,#3b82f6) 12%, transparent)',
                color: 'var(--dsw-alias-state-business-primary,#3b82f6)',
                borderColor: 'var(--dsw-alias-state-business-primary,#3b82f6)',
                fontWeight: 600
              } : {},
              onClick: () => setMode('mermaid')
            }, 'Mermaid'),
            mode === 'mermaid' && h('button', {
              className: 'dgen-btn-xs',
              onClick: handleCopyMermaid
            }, copied ? '✓ 已复制' : '复制')
          )
        ),
        mode === 'mermaid' ? (
          h('div', { style: { marginTop: '10px' } },
            h(MermaidDiagramBody, { code: mmdCode })
          )
        ) : (
          h('div', { className: 'dgen-rf-box', ref: boxRef },
            h('div', {
              className: 'dgen-rf-canvas-inner',
              style: isNarrow ? undefined : { height: `${desktopCanvasH}px` }
            },
              !isNarrow && h('svg', {
                className: 'dgen-rf-svg',
                viewBox: `0 0 ${gridInnerW} ${desktopCanvasH}`,
                preserveAspectRatio: 'none'
              },
                h('defs', null,
                  h('marker', { id: 'rf-arrow', viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '6', markerHeight: '6', orient: 'auto' },
                    h('path', { d: 'M 0 1.5 L 8 5 L 0 8.5 z', fill: 'var(--dsw-alias-state-business-primary,#3b82f6)' })
                  )
                ),
                svgEdges.map((edge) => {
                  const isActive = !hoveredNode || edge.isConnected;
                  return h('path', {
                    key: edge.key,
                    d: edge.d,
                    fill: 'none',
                    stroke: isActive ? 'var(--dsw-alias-state-business-primary,#3b82f6)' : 'var(--dsw-alias-border-l4)',
                    strokeWidth: edge.isConnected ? '2.2' : '1.5',
                    strokeDasharray: edge.dashed ? '4 4' : (isActive ? '5 5' : 'none'),
                    className: isActive ? 'dgen-flow-edge dgen-flow-edge-active' : 'dgen-flow-edge-dim',
                    markerEnd: 'url(#rf-arrow)'
                  });
                })
              ),
              h('div', {
                className: 'dgen-rf-grid' + (isNarrow ? ' vertical' : ''),
                style: isNarrow ? undefined : {
                  gridTemplateColumns: `repeat(${Math.max(1, safeTiers.length)}, minmax(0, 1fr))`,
                  minHeight: `${desktopCanvasH}px`
                }
              },
                safeTiers.map((tier, ti) =>
                  h('div', { key: ti, className: 'dgen-rf-tier' },
                    h('div', { className: 'dgen-rf-tier-title', title: tier.name },
                      h('span', null, ['🌐', '🛡️', '⚙️', '🗄️'][ti % 4]),
                      tier.name
                    ),
                    h('div', { className: 'dgen-rf-nodes' },
                      (tier.nodes || []).map((node, ni) => {
                        const nodeKey = `${ti}-${ni}`;
                        const isHovered = hoveredNode === nodeKey;
                        return h('div', {
                          key: ni,
                          className: 'dgen-rf-node' + (isHovered ? ' active' : ''),
                          onMouseEnter: () => setHoveredNode(nodeKey),
                          onMouseLeave: () => setHoveredNode(null),
                        },
                          ti > 0 && h('span', { className: 'dgen-rf-handle dgen-rf-handle-in' }),
                          h('div', { className: 'dgen-rf-node-head', title: node.name },
                            h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, node.name)
                          ),
                          h('div', { className: 'dgen-rf-node-sub' },
                            h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, node.role || defaultRole(ti, ni)),
                            node.badge && h('span', { className: 'dgen-rf-node-sla' }, node.badge)
                          ),
                          ti < safeTiers.length - 1 && h('span', { className: 'dgen-rf-handle dgen-rf-handle-out' })
                        );
                      })
                    )
                  )
                )
              )
            )
          )
        )
      );
    }


    /**
     * Component: HeatmapChart (Full Thermal Matrix with Day/Hour Axes & Tooltip)
     */
    function HeatmapChart({ title, description, dataset, xLabels, yLabels, summary, context }) {
      const [hoveredCell, setHoveredCell] = useState(null);

      const WEEKDAYS = yLabels || ['周一 (Mon)', '周二 (Tue)', '周三 (Wed)', '周四 (Thu)', '周五 (Fri)', '周六 (Sat)', '周日 (Sun)'];
      const TIME_SLOTS = xLabels || ['00:00', '02:00', '04:00', '06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00'];

      const MATRIX = dataset || [
        [12,  8,  6, 25, 75, 88, 55, 92, 85, 62, 38, 20],
        [15, 10,  8, 30, 82, 95, 60, 98, 90, 70, 42, 22],
        [18, 12, 10, 35, 88, 98, 65, 100, 95, 75, 45, 25],
        [16, 11,  9, 32, 80, 92, 58, 96, 88, 68, 40, 22],
        [14,  9,  7, 28, 72, 85, 62, 82, 75, 60, 48, 30],
        [20, 15, 10, 15, 30, 45, 52, 65, 70, 72, 65, 40],
        [18, 12,  8, 12, 25, 40, 48, 58, 68, 78, 55, 28],
      ];

      const getHeatStyle = (val) => {
        let bg;
        if (val < 18) {
          bg = 'color-mix(in srgb, var(--dsw-alias-state-business-primary,#3b82f6) 8%, var(--dsw-alias-bg-layer-1))';
        } else if (val < 40) {
          bg = 'color-mix(in srgb, var(--dsw-alias-state-business-primary,#3b82f6) 26%, var(--dsw-alias-bg-layer-1))';
        } else if (val < 65) {
          bg = 'color-mix(in srgb, var(--dsw-alias-state-business-primary,#3b82f6) 52%, var(--dsw-alias-bg-layer-1))';
        } else if (val < 85) {
          bg = 'color-mix(in srgb, var(--dsw-alias-state-business-primary,#3b82f6) 78%, var(--dsw-alias-bg-layer-1))';
        } else {
          bg = 'var(--dsw-alias-state-business-primary,#3b82f6)';
        }
        return {
          background: bg,
          borderColor: val > 65 ? 'var(--dsw-alias-state-business-primary,#3b82f6)' : 'var(--dsw-alias-border-l4)',
        };
      };

      const handleCellClick = (ri, ci, val) => {
        if (context && context.dispatchEvent) {
          context.dispatchEvent('heatmap_cell_click', {
            row: ri,
            col: ci,
            rowLabel: WEEKDAYS[ri] || `Row_${ri}`,
            colLabel: TIME_SLOTS[ci] || `Col_${ci}`,
            value: val
          }, 'action');
        }
      };

      return h('div', { className: 'dgen-chart-block' },
        h('div', { className: 'dgen-node-card-head' },
          h('div', null,
            h('h3', { className: 'dgen-node-title' }, title || '全时段请求热度分布 (Traffic Density)'),
            h('p', { className: 'dgen-node-desc' }, description || '以时间序列与业务维度矩阵呈现的密度分布')
          ),
          hoveredCell ? h('span', {
            style: {
              fontSize: '11px',
              fontWeight: 600,
              padding: '3px 8px',
              borderRadius: '6px',
              background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary,#3b82f6) 12%, transparent)',
              color: 'var(--dsw-alias-state-business-primary,#3b82f6)'
            }
          }, (WEEKDAYS[hoveredCell.r] || '') + ' ' + (TIME_SLOTS[hoveredCell.c] || '') + ' · 值: ' + hoveredCell.val) : null
        ),
        h('div', { className: 'dgen-heatmap-wrap' },
          h('div', { className: 'dgen-heatmap-grid' },
            h('div', null),
            TIME_SLOTS.map((slot, ci) =>
              h('div', { key: ci, className: 'dgen-heatmap-hcell' }, slot)
            ),
            MATRIX.map((rowVals, ri) =>
              h(React.Fragment, { key: ri },
                h('div', { className: 'dgen-heatmap-ylabel' }, (WEEKDAYS[ri] || '').slice(0, 3)),
                rowVals.map((val, ci) => {
                  const style = getHeatStyle(val);
                  return h('div', {
                    key: ci,
                    className: 'dgen-heatmap-cell',
                    style,
                    onMouseEnter: () => setHoveredCell({ r: ri, c: ci, val }),
                    onMouseLeave: () => setHoveredCell(null),
                    onClick: () => handleCellClick(ri, ci, val),
                    title: (WEEKDAYS[ri] || '') + ' ' + (TIME_SLOTS[ci] || '') + ': ' + val + ' (点击交互)'
                  });
                })
              )
            )
          )
        ),
        h('div', { className: 'dgen-heatmap-legend' },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
            h('span', null, '图例:'),
            h('span', { style: { color: 'var(--dsw-alias-label-tertiary)' } }, '低'),
            h('div', { className: 'dgen-heatmap-ramp' },
              [10, 30, 50, 75, 95].map((level, i) =>
                h('span', { key: i, className: 'dgen-heatmap-swatch', style: getHeatStyle(level) })
              )
            ),
            h('span', { style: { color: 'var(--dsw-alias-label-tertiary)' } }, '高')
          ),
          summary && h('div', { style: { display: 'flex', gap: '14px', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } },
            h('span', null, summary)
          )
        )
      );
    }

    /**
     * Component: SafeImage (CSP-Safe, Non-Blocking, Error-Fallback & Lightbox Zoom)
     */
    function SafeImage({ src, alt, caption, aspectRatio, width, height, preview = true }) {
      const [status, setStatus] = useState('loading'); // 'loading' | 'loaded' | 'error'
      const [modalOpen, setModalOpen] = useState(false);

      const isSafeUrl = useMemo(() => {
        if (!src || typeof src !== 'string') return false;
        const clean = src.trim().toLowerCase();
        return clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:image/') || clean.startsWith('/') || clean.startsWith('./');
      }, [src]);

      return h('div', { className: 'dgen-image-card' },
        h('div', {
          className: 'dgen-image-wrap',
          style: {
            aspectRatio: aspectRatio || 'auto',
            maxHeight: '360px',
            width: width || '100%',
          }
        },
          !isSafeUrl || status === 'error' ? (
            h('div', { className: 'dgen-image-placeholder dgen-image-error' },
              h('span', { style: { fontSize: '24px' } }, '🖼️'),
              h('strong', null, '图片无法加载或协议不安全'),
              h('p', { style: { margin: 0, fontSize: '11px', opacity: 0.8 } }, src ? (src.length > 50 ? src.slice(0, 50) + '...' : src) : '未提供有效图片地址')
            )
          ) : (
            h(React.Fragment, null,
              status === 'loading' && h('div', { className: 'dgen-image-placeholder' },
                h('span', { className: 'dgen-spinner' }),
                h('span', null, '图片载入中...')
              ),
              h('img', {
                src,
                alt: alt || 'GenUI 图片展示',
                className: 'dgen-image-img',
                style: { display: status === 'loading' ? 'none' : 'block' },
                onLoad: () => setStatus('loaded'),
                onError: () => {
                  console.warn('[GenUI Image] Load failed gracefully:', src);
                  setStatus('error');
                },
                onClick: () => {
                  if (preview && status === 'loaded') setModalOpen(true);
                }
              })
            )
          )
        ),
        caption && h('div', { className: 'dgen-image-caption' }, caption),
        modalOpen && h('div', {
          className: 'dgen-image-lightbox',
          onClick: () => setModalOpen(false)
        },
          h('img', { src, alt: alt || '大图预览' }),
          h('div', {
            style: {
              position: 'absolute',
              top: '20px',
              right: '24px',
              color: '#fff',
              fontSize: '28px',
              cursor: 'pointer',
              fontWeight: 300
            }
          }, '✕')
        )
      );
    }

    /**
     * Component: ImageGallery (Thumbnails, Counter & Lightbox)
     */
    function ImageGallery({ items = [], title }) {
      const [currentIndex, setCurrentIndex] = useState(0);
      const safeItems = items && items.length > 0 ? items : [
        { src: getOfflineDemoImage('云原生微服务拓扑', '核心集群多可用区架构全景 (纯离线矢量)', '#3b82f6'), title: '云原生拓扑大图', caption: '核心生产集群多可用区架构拓扑 (100% 纯本地离线矢量)' },
        { src: getOfflineDemoImage('智能监控与流量分析', '全链路延迟与微服务吞吐看板 (纯离线矢量)', '#8b5cf6'), title: '智能监控大屏', caption: '全链路延迟与微服务流量追踪 (100% 纯本地离线矢量)' },
        { src: getOfflineDemoImage('分布式边缘加速节点', '多副本容灾与边缘计算单元 (纯离线矢量)', '#10b981'), title: '硬件基础设施', caption: '边缘加速计算节点与缓存层 (100% 纯本地离线矢量)' }
      ];
      const current = safeItems[currentIndex] || safeItems[0] || {};

      return h('div', { className: 'dgen-gallery-block' },
        h('div', { className: 'dgen-node-card-head' },
          h('h3', { className: 'dgen-node-title' }, title || '多媒体画廊 (Image Gallery)'),
          h('span', { className: 'dgen-version-badge' }, (currentIndex + 1) + ' / ' + safeItems.length)
        ),
        h(SafeImage, {
          src: current.src,
          alt: current.title,
          caption: current.caption || current.title,
          aspectRatio: '16/9'
        }),
        safeItems.length > 1 && h('div', { className: 'dgen-gallery-thumbs' },
          safeItems.map((it, idx) =>
            h('div', {
              key: idx,
              className: 'dgen-gallery-thumb' + (idx === currentIndex ? ' active' : ''),
              onClick: () => setCurrentIndex(idx)
            },
              h('img', { src: it.src, alt: it.title || ('图 ' + (idx + 1)) })
            )
          )
        )
      );
    }

    /**
     * Component: AudioPlayer (Waveform, Scrub Bar & Safe Controls)
     */
    function AudioPlayer({ src, title, duration, author }) {
      const [playing, setPlaying] = useState(false);
      const [progress, setProgress] = useState(30);

      return h('div', { className: 'dgen-media-block' },
        h('div', { className: 'dgen-node-card-head' },
          h('div', null,
            h('h3', { className: 'dgen-node-title' }, title || '音频多媒体播放器 (Audio Player)'),
            author && h('p', { className: 'dgen-node-desc' }, author)
          ),
          h('span', { className: 'dgen-version-badge' }, duration || '03:12')
        ),
        h('div', { className: 'dgen-audio-box' },
          h('button', {
            type: 'button',
            className: 'dgen-btn-primary',
            style: { width: '36px', height: '36px', borderRadius: '50%', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' },
            onClick: () => setPlaying(!playing)
          }, playing ? '⏸' : '▶'),
          h('div', { style: { flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' } },
            h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--dsw-alias-label-secondary)' } },
              h('span', null, playing ? '播放中...' : '已暂停'),
              h('span', null, duration || '03:12')
            ),
            h('input', {
              type: 'range',
              min: 0,
              max: 100,
              value: progress,
              className: 'dgen-range-input',
              style: { width: '100%', margin: 0 },
              onChange: (e) => setProgress(Number(e.target.value))
            })
          ),
          h('div', { className: 'dgen-audio-wave' },
            [1, 2, 3, 4, 5, 6].map((bar, i) =>
              h('span', {
                key: i,
                className: 'dgen-audio-bar',
                style: {
                  animationPlayState: playing ? 'running' : 'paused',
                  animationDelay: (i * 0.15) + 's',
                  height: playing ? undefined : '6px'
                }
              })
            )
          )
        )
      );
    }

    /**
     * Component: VideoPlayer (Native Container with Poster & Fallback)
     */
    function VideoPlayer({ src, poster, title, duration }) {
      const safeSrc = useMemo(() => {
        if (!src || typeof src !== 'string') return '';
        const clean = src.trim().toLowerCase();
        const ok = clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:video/') || clean.startsWith('/') || clean.startsWith('./');
        return ok ? src : '';
      }, [src]);

      return h('div', { className: 'dgen-media-block' },
        h('div', { className: 'dgen-node-card-head' },
          h('h3', { className: 'dgen-node-title' }, title || '视频多媒体播放器 (Video Player)'),
          duration && h('span', { className: 'dgen-version-badge' }, duration)
        ),
        h('div', { className: 'dgen-video-wrap' },
          safeSrc ? h('video', {
            src: safeSrc,
            poster,
            controls: true,
            style: { width: '100%', maxHeight: '320px', borderRadius: '6px' }
          }) : h('div', {
            style: {
              aspectRatio: '16/9',
              background: 'var(--dsw-alias-bg-layer-1)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              color: 'var(--dsw-alias-label-secondary)'
            }
          },
            h('span', { style: { fontSize: '32px' } }, '🎬'),
            h('strong', null, '视频媒体载入容器 (Video Player Ready)'),
            h('span', { style: { fontSize: '11px', opacity: 0.8 } }, '支持 MP4、WebM、HLS 流式协议播放')
          )
        )
      );
    }

    /**
     * Component: DiffViewer (Git-Style Split/Unified Code Difference)
     */
    function DiffViewer({ title, oldHeader, newHeader, diffText, lines, oldCode, newCode, filename }) {
      const parsedLines = useMemo(() => {
        if (lines && Array.isArray(lines)) return lines;
        if (diffText && typeof diffText === 'string') {
          return diffText.split('\n').map((l, i) => {
            if (l.startsWith('+')) return { type: 'add', content: l.slice(1), oldNum: null, newNum: i + 1 };
            if (l.startsWith('-')) return { type: 'del', content: l.slice(1), oldNum: i + 1, newNum: null };
            return { type: 'same', content: l.startsWith(' ') ? l.slice(1) : l, oldNum: i + 1, newNum: i + 1 };
          });
        }
        if (typeof oldCode === 'string' || typeof newCode === 'string') {
          const oldList = (oldCode || '').split('\n');
          const newList = (newCode || '').split('\n');
          const res = [];
          oldList.forEach((l, i) => res.push({ type: 'del', content: l, oldNum: i + 1, newNum: null }));
          newList.forEach((l, i) => res.push({ type: 'add', content: l, oldNum: null, newNum: i + 1 }));
          return res;
        }
        return [
          { type: 'same', content: 'const server = express();', oldNum: 1, newNum: 1 },
          { type: 'del', content: 'server.use(cors({ origin: "*" })); // ⚠️ 存在通配符安全隐患', oldNum: 2, newNum: null },
          { type: 'add', content: 'server.use(cors({ origin: allowedOrigins, credentials: true })); // ✓ 精确放行白名单', oldNum: null, newNum: 2 },
          { type: 'same', content: 'server.listen(port);', oldNum: 3, newNum: 3 },
        ];
      }, [lines, diffText, oldCode, newCode]);

      return h('div', { className: 'dgen-diff-card' },
        h('div', { className: 'dgen-node-card-head' },
          h('h3', { className: 'dgen-node-title' }, title || '代码变更版本对比 (Diff Viewer)'),
          h('div', { style: { display: 'flex', gap: '8px', fontSize: '11px' } },
            h('span', { style: { color: '#dc2626', fontWeight: 600 } }, '- ' + (oldHeader || '源版本 (v1.0)')),
            h('span', { style: { color: '#16a34a', fontWeight: 600 } }, '+ ' + (newHeader || '修复后版本 (v1.1)'))
          )
        ),
        h('div', { className: 'dgen-diff-box' },
          parsedLines.map((line, idx) =>
            h('div', { key: idx, className: 'dgen-diff-row dgen-diff-' + line.type },
              h('span', { className: 'dgen-diff-num' }, line.type === 'add' ? '+' : line.type === 'del' ? '-' : (line.newNum || line.oldNum || ' ')),
              h('span', { className: 'dgen-diff-content' }, line.content)
            )
          )
        )
      );
    }

    /**
     * Component: JsonViewer (Collapsible Interactive JSON Explorer)
     */
    function JsonViewer({ title, data }) {
      const [collapsed, setCollapsed] = useState({});
      const [copied, setCopied] = useState(false);

      const toggle = (path) => {
        setCollapsed(prev => ({ ...prev, [path]: !prev[path] }));
      };

      const jsonStr = useMemo(() => {
        try {
          return JSON.stringify(data, null, 2);
        } catch (_) {
          return String(data);
        }
      }, [data]);

      const handleCopy = () => {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(jsonStr);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }
      };

      const renderValue = (val, path = 'root', depth = 0) => {
        if (val === null) return h('span', { style: { color: '#a0aec0' } }, 'null');
        if (typeof val === 'boolean') return h('span', { style: { color: '#805ad5', fontWeight: 600 } }, String(val));
        if (typeof val === 'number') return h('span', { style: { color: 'var(--dsw-alias-state-business-primary,#3b82f6)', fontWeight: 600 } }, String(val));
        if (typeof val === 'string') return h('span', { style: { color: '#38a169' } }, '"' + val + '"');

        const isArr = Array.isArray(val);
        const keys = isArr ? val : Object.keys(val);
        const isCollapsed = collapsed[path];

        return h('div', { style: { paddingLeft: depth > 0 ? '16px' : '0' } },
          h('span', {
            style: { cursor: 'pointer', userSelect: 'none', color: 'var(--dsw-alias-label-tertiary)', marginRight: '4px' },
            onClick: () => toggle(path)
          }, isCollapsed ? '▶ ' : '▼ '),
          h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, isArr ? ('Array(' + val.length + ') [') : '{'),
          isCollapsed ? (
            h('span', { style: { color: 'var(--dsw-alias-label-tertiary)', margin: '0 4px', cursor: 'pointer' }, onClick: () => toggle(path) }, '...')
          ) : (
            h('div', null,
              keys.map((k, idx) => {
                const itemKey = isArr ? idx : k;
                const itemVal = isArr ? k : val[k];
                const childPath = path + '.' + itemKey;
                return h('div', { key: idx, style: { lineHeight: '1.6' } },
                  !isArr && h('span', { style: { color: 'var(--dsw-alias-label-primary)', fontWeight: 500 } }, '"' + k + '": '),
                  renderValue(itemVal, childPath, depth + 1)
                );
              })
            )
          ),
          h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, isArr ? ']' : '}')
        );
      };

      const sampleData = data || {
        protocol: 'agent-genui',
        version: '1.0',
        metadata: { agent: 'DeepSeek-V3', latency: '38ms' },
        nodes: [
          { type: 'chart', id: 'c1', rendered: true },
          { type: 'diagram', id: 'd1', engine: 'mermaid' }
        ]
      };

      return h('div', { className: 'dgen-json-card' },
        h('div', { className: 'dgen-node-card-head' },
          h('h3', { className: 'dgen-node-title' }, title || 'JSON 数据树结构 (JSON Viewer)'),
          h('button', {
            className: 'dgen-btn-xs',
            onClick: handleCopy
          }, copied ? '✓ 已复制' : '复制 JSON')
        ),
        h('div', {
          style: {
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            fontSize: '11px',
            padding: '10px 12px',
            borderRadius: '6px',
            background: 'var(--dsw-alias-bg-layer-1)',
            border: '1px solid var(--dsw-alias-border-l4)',
            maxHeight: '300px',
            overflowY: 'auto'
          }
        },
          renderValue(sampleData)
        )
      );
    }

    /**
     * Component: TreeView (Directory & Component Hierarchy Explorer)
     */
    function TreeView({ title, items = [] }) {
      const [expanded, setExpanded] = useState({ 'root': true, '0-0': true, '0-1': true });

      const toggle = (id) => {
        setExpanded(prev => ({ ...prev, [id]: !prev[id] }));
      };

      const renderNodes = (nodes, parentPath = '0', level = 0) => {
        return nodes.map((node, i) => {
          const curPath = parentPath + '-' + i;
          const isFolder = node.children && node.children.length > 0;
          const isOpen = expanded[curPath];

          return h('div', { key: curPath },
            h('div', {
              className: 'dgen-tree-node',
              style: { paddingLeft: (level * 16 + 6) + 'px' },
              onClick: () => isFolder && toggle(curPath)
            },
              isFolder && h('span', { style: { fontSize: '10px', width: '12px', color: 'var(--dsw-alias-label-tertiary)' } }, isOpen ? '▼' : '▶'),
              h('span', null, isFolder ? (isOpen ? '📂' : '📁') : (node.icon || '📄')),
              h('span', { style: { fontWeight: isFolder ? 600 : 400, color: 'var(--dsw-alias-label-primary)' } }, node.name || node.label),
              node.badge && h('span', { className: 'dgen-version-badge', style: { marginLeft: 'auto', fontSize: '9px' } }, node.badge)
            ),
            isFolder && isOpen && renderNodes(node.children, curPath, level + 1)
          );
        });
      };

      const defaultTree = [
        {
          name: 'deepseek-genui',
          children: [
            {
              name: 'src/components',
              children: [
                { name: 'HeatmapChart.jsx', badge: 'v1.0' },
                { name: 'MermaidEngine.jsx', badge: 'offline' },
                { name: 'SafeImage.jsx', badge: 'fault-tolerant' },
                { name: 'DiffViewer.jsx' }
              ]
            },
            {
              name: 'dsl/runtime',
              children: [
                { name: 'validator.js' },
                { name: 'normalizer.js' }
              ]
            },
            { name: 'package.json', badge: 'v1.0.0' },
            { name: 'README.md' }
          ]
        }
      ];

      return h('div', { className: 'dgen-tree-card' },
        h('div', { className: 'dgen-node-card-head' },
          h('h3', { className: 'dgen-node-title' }, title || '项目文件目录树 (Tree View)'),
          h('span', { className: 'dgen-version-badge' }, 'File Tree')
        ),
        h('div', { className: 'dgen-tree-box' },
          renderNodes(items.length > 0 ? items : defaultTree)
        )
      );
    }

    /**
     * Component: TerminalViewer (Simulated Bash Console)
     */
    function TerminalViewer({ title, logs = [], cwd }) {
      const defaultLogs = [
        { type: 'command', text: '$ agy plugin reload deepseek-genui' },
        { type: 'info', text: '[INFO] Initializing GenUI runtime with 7-dimensional component system...' },
        { type: 'success', text: '[SUCCESS] HeatmapChart and SafeRendererHost registered.' },
        { type: 'success', text: '[SUCCESS] Host slot isolation boundary verified (0 uncaught exceptions).' },
        { type: 'info', text: '[READY] Local static vendor ready on /deepseek-genui/vendor/mermaid.min.js' }
      ];

      const logList = logs.length > 0 ? logs : defaultLogs;

      return h('div', { className: 'dgen-terminal-box' },
        h('div', { className: 'dgen-terminal-head' },
          h('div', { className: 'dgen-terminal-dots' },
            h('span', { className: 'dgen-terminal-dot', style: { background: '#ff5f56' } }),
            h('span', { className: 'dgen-terminal-dot', style: { background: '#ffbd2e' } }),
            h('span', { className: 'dgen-terminal-dot', style: { background: '#27c93f' } })
          ),
          h('span', { style: { fontSize: '11px', color: '#8b949e' } }, title || ('bash - ' + (cwd || '~/dsh-plugins/deepseek-genui'))),
          h('span', { style: { width: '40px' } })
        ),
        h('div', { className: 'dgen-terminal-body' },
          logList.map((l, i) => {
            const text = typeof l === 'string' ? l : l.text;
            const type = typeof l === 'string' ? 'info' : (l.type || 'info');
            const color = type === 'success' ? '#3fb950' : type === 'error' ? '#f85149' : type === 'command' ? '#58a6ff' : '#c9d1d9';
            return h('div', { key: i, className: 'dgen-terminal-line', style: { color } }, text);
          })
        )
      );
    }

    /**
     * Component: MarkdownRenderer (Safe Markdown parser for headers, lists, quotes)
     */
    function MarkdownRenderer({ content = '', title }) {
      const renderedElements = useMemo(() => {
        const lines = String(content || '').split('\n');
        return lines.map((line, i) => {
          if (line.startsWith('### ')) {
            return h('h4', { key: i, style: { margin: '8px 0 4px', fontSize: '13px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, renderSimpleInline(line.slice(4)));
          }
          if (line.startsWith('## ')) {
            return h('h3', { key: i, style: { margin: '10px 0 6px', fontSize: '14px', fontWeight: 700, color: 'var(--dsw-alias-label-primary)' } }, renderSimpleInline(line.slice(3)));
          }
          if (line.startsWith('# ')) {
            return h('h2', { key: i, style: { margin: '12px 0 8px', fontSize: '16px', fontWeight: 700, color: 'var(--dsw-alias-label-primary)' } }, renderSimpleInline(line.slice(2)));
          }
          if (line.startsWith('- ') || line.startsWith('* ')) {
            return h('div', { key: i, style: { display: 'flex', gap: '6px', margin: '3px 0', fontSize: '12.5px', lineHeight: '1.6', color: 'var(--dsw-alias-label-primary)' } },
              h('span', { style: { color: 'var(--dsw-alias-state-business-primary,#3b82f6)' } }, '•'),
              h('span', { style: { minWidth: 0, overflowWrap: 'anywhere' } }, renderSimpleInline(line.slice(2)))
            );
          }
          if (line.startsWith('> ')) {
            return h('blockquote', {
              key: i,
              style: {
                margin: '6px 0',
                padding: '6px 12px',
                borderLeft: '3px solid var(--dsw-alias-state-business-primary,#3b82f6)',
                background: 'var(--dsw-alias-bg-layer-1)',
                fontSize: '12.5px',
                lineHeight: '1.6',
                color: 'var(--dsw-alias-label-secondary)'
              }
            }, renderSimpleInline(line.slice(2)));
          }
          if (!line.trim()) {
            return h('div', { key: i, style: { height: '6px' } });
          }
          return h('p', { key: i, style: { margin: '4px 0', fontSize: '12.5px', lineHeight: '1.65', color: 'var(--dsw-alias-label-primary)', overflowWrap: 'anywhere' } }, renderSimpleInline(line));
        });
      }, [content]);

      return h('div', { className: 'dgen-markdown-block' },
        title && h('h3', { className: 'dgen-node-title', style: { marginBottom: '8px' } }, title),
        h('div', null, renderedElements)
      );
    }

    /**
     * Component: AccordionComponent (Collapsible Panels)
     */
    function AccordionComponent({ title, items = [], context }) {
      const [openIndex, setOpenIndex] = useState(0);

      const safeItems = items && items.length > 0 ? items : [
        { title: '1. 运行时容错与自愈机制', content: '当组件抛出异常时，通过 SafeRendererHost 与 ErrorBoundary 自动隔离，保护宿主 DSH 界面绝不崩溃。' },
        { title: '2. DSH Unified UI 设计系统对齐', content: '全局采用 --dsw-alias-* 变量映射系统主题色，支持亮色/暗色自适应切换。' },
        { title: '3. 离线双引擎图形渲染拓扑', content: '支持 Mermaid 声明式文本图表引擎与 React Flow 交互画布双向自由无缝切换。' }
      ];

      return h('div', { className: 'dgen-accordion-block' },
        title && h('h3', { className: 'dgen-node-title', style: { marginBottom: '10px' } }, title),
        safeItems.map((item, idx) => {
          const isOpen = openIndex === idx;
          return h('div', { key: idx, className: 'dgen-accordion-item' },
            h('div', {
              className: 'dgen-accordion-head',
              onClick: () => setOpenIndex(isOpen ? null : idx)
            },
              h('span', { style: { color: 'var(--dsw-alias-label-primary)' } }, item.title || item.header),
              h('span', { style: { fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)', transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' } }, '▼')
            ),
            isOpen && h('div', { className: 'dgen-accordion-body' },
              item.content || (item.children && h(RenderGenuiNode, { node: item.children, context }))
            )
          );
        })
      );
    }

    /**
     * Interactive Controls: Input, Select, Switch, Slider, DatePicker
     */
    function InputControl({ label, placeholder, value, context }) {
      const [val, setVal] = useState(value || '');
      const timerRef = useRef(null);
      const lastCommittedRef = useRef(value || '');

      useEffect(() => {
        setVal(value || '');
        lastCommittedRef.current = value || '';
      }, [value]);

      const commit = useCallback((text) => {
        if (text !== lastCommittedRef.current) {
          lastCommittedRef.current = text;
          context?.dispatchEvent?.('input_change', { value: text });
        }
      }, [context]);

      const handleChange = (e) => {
        const text = e.target.value;
        setVal(text);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          commit(text);
        }, 400);
      };

      const handleBlur = (e) => {
        if (timerRef.current) clearTimeout(timerRef.current);
        commit(e.target.value);
      };

      const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
          if (timerRef.current) clearTimeout(timerRef.current);
          commit(e.target.value);
        }
      };

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px' } },
        label && h('label', { style: { fontSize: '11px', fontWeight: 600, color: 'var(--dsw-alias-label-secondary)' } }, label),
        h('input', {
          type: 'text',
          className: 'dgen-ctrl-input',
          placeholder: placeholder || '请输入内容...',
          value: val,
          onChange: handleChange,
          onBlur: handleBlur,
          onKeyDown: handleKeyDown
        })
      );
    }

    function SelectControl({ label, options = [], value, context }) {
      const defaultVal = value ?? (typeof options[0] === 'object' ? options[0]?.value : options[0]) ?? '';
      const [val, setVal] = useState(defaultVal);
      useEffect(() => {
        setVal(value ?? (typeof options[0] === 'object' ? options[0]?.value : options[0]) ?? '');
      }, [value, options]);
      const handleChange = (e) => {
        setVal(e.target.value);
        context?.dispatchEvent?.('select_change', { value: e.target.value });
      };
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px' } },
        label && h('label', { style: { fontSize: '11px', fontWeight: 600, color: 'var(--dsw-alias-label-secondary)' } }, label),
        h('select', {
          className: 'dgen-ctrl-select',
          value: val,
          onChange: handleChange
        },
          options.map((opt, i) =>
            h('option', { key: i, value: typeof opt === 'object' ? opt.value : opt }, typeof opt === 'object' ? opt.label : opt)
          )
        )
      );
    }

    function SwitchControl({ label, checked, context }) {
      const [isOn, setIsOn] = useState(Boolean(checked));
      useEffect(() => {
        setIsOn(Boolean(checked));
      }, [checked]);
      const handleToggle = () => {
        const next = !isOn;
        setIsOn(next);
        context?.dispatchEvent?.('switch_toggle', { checked: next });
      };
      return h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 0' } },
        h('span', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-primary)' } }, label || '开关选项'),
        h('label', { className: 'dgen-switch' },
          h('input', { type: 'checkbox', checked: isOn, onChange: handleToggle }),
          h('span', { className: 'dgen-slider' })
        )
      );
    }

    function SliderControl({ label, min = 0, max = 100, step = 1, value = 50, unit = '', context }) {
      const [val, setVal] = useState(value);
      const lastCommittedRef = useRef(value);

      useEffect(() => {
        setVal(value);
        lastCommittedRef.current = value;
      }, [value]);

      const commit = useCallback((newVal) => {
        if (newVal !== lastCommittedRef.current) {
          lastCommittedRef.current = newVal;
          context?.dispatchEvent?.('slider_change', { value: newVal });
        }
      }, [context]);

      // 1. 拖动过程中：仅高频更新本地数值展示（保证 60fps 平滑视觉），不向外部事件总线抛出高频事件
      const handleInput = (e) => {
        const num = Number(e.target.value);
        setVal(num);
      };

      // 2. 释放拖动（手指抬起/松开鼠标按键/键盘调整完毕）时：仅派发一次最终确定值的提交事件
      const handleCommit = (e) => {
        const num = Number(e.target.value);
        commit(num);
      };

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px' } },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '11px' } },
          h('span', { style: { color: 'var(--dsw-alias-label-secondary)', fontWeight: 600 } }, label || '数值调节'),
          h('span', { style: { color: 'var(--dsw-alias-state-business-primary,#3b82f6)', fontWeight: 700 } }, val + (unit || ''))
        ),
        h('input', {
          type: 'range',
          min,
          max,
          step,
          value: val,
          className: 'dgen-range-input',
          style: { width: '100%', margin: '4px 0', cursor: 'pointer', accentColor: 'var(--dsw-alias-state-business-primary,#3b82f6)' },
          onInput: handleInput,
          onChange: handleInput,
          onPointerUp: handleCommit,
          onMouseUp: handleCommit,
          onTouchEnd: handleCommit,
          onKeyUp: handleCommit,
          onBlur: handleCommit
        })
      );
    }

    function DatePickerControl({ label, value, context }) {
      const [date, setDate] = useState(value || new Date().toISOString().split('T')[0]);
      useEffect(() => {
        if (value !== undefined) setDate(value || '');
      }, [value]);
      const handleChange = (e) => {
        setDate(e.target.value);
        context?.dispatchEvent?.('date_change', { date: e.target.value });
      };
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px' } },
        label && h('label', { style: { fontSize: '11px', fontWeight: 600, color: 'var(--dsw-alias-label-secondary)' } }, label),
        h('input', {
          type: 'date',
          className: 'dgen-ctrl-input',
          value: date,
          onChange: handleChange
        })
      );
    }

    /**
     * Component: SafeRendererHost (Fault-Tolerant Sandbox Host)
     * Renders component renderers as proper React components under ComponentErrorBoundary
     * so React Hooks rules are always preserved.
     */
    function SafeRendererHost({ renderer: RendererComp, node, context }) {
      const childContext = useMemo(() => ({
        ...context,
        componentId: node.id,
        dispatchEvent: (event, payload, category = 'local') => {
          context.onEvent?.({
            protocol: 'agent-genui-event',
            version: '1.0',
            eventId: 'evt_' + Math.random().toString(36).substring(2, 8),
            uiId: context.uiId,
            componentId: node.id,
            event,
            payload,
            category,
            timestamp: new Date().toLocaleTimeString(),
          });
        },
      }), [context, node.id]);

      if (RendererComp && RendererComp.__isReactComponent) {
        return h(RendererComp, { ...(node.props || {}), context: childContext });
      }
      try {
        return RendererComp(node.props || {}, childContext);
      } catch (err) {
        console.error('[GenUI Host Isolation] Renderer caught exception for node [' + node.type + ']:', err);
        return h('div', { className: 'dgen-fallback-box' },
          h('strong', null, '⚠️ 组件 [' + (node.type || 'unknown') + '] 异常已隔离保护 (宿主正常运行)'),
          h('p', { style: { margin: '4px 0 0', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, err?.message || '运行时异常')
        );
      }
    }

    /** Component Renderers with DSH Unified UI Variables */

    /** Render simple inline markdown (bold, inline-code) */
    function renderSimpleInline(text) {
      if (typeof text !== 'string') return text;
      const parts = [];
      const regex = /(\*\*.*?\*\*|`.*?`)/g;
      let lastIdx = 0;
      let match;
      while ((match = regex.exec(text)) !== null) {
        if (match.index > lastIdx) {
          parts.push(text.slice(lastIdx, match.index));
        }
        const m = match[0];
        if (m.startsWith('**') && m.endsWith('**')) {
          parts.push(h('strong', { key: 'b_' + match.index, style: { fontWeight: 700, color: 'var(--dsw-alias-label-primary)' } }, m.slice(2, -2)));
        } else if (m.startsWith('`') && m.endsWith('`')) {
          parts.push(h('code', { key: 'c_' + match.index, className: 'dgen-code-inline' }, m.slice(1, -1)));
        }
        lastIdx = regex.lastIndex;
      }
      if (lastIdx < text.length) {
        parts.push(text.slice(lastIdx));
      }
      return parts.length > 0 ? parts : text;
    }

    /**
     * Component: ApprovalCard (High-Risk Action / Command Approval)
     */
    function ApprovalCard({ title, summary, description, reason, command, target, riskLevel = 'high', impact, approveLabel = '批准执行', rejectLabel = '拒绝操作', action = 'approval_decision', context }) {
      const [decision, setDecision] = useState('');
      const riskMap = {
        high: { label: '高风险', color: 'var(--dsw-alias-state-error-primary,#f25a5a)' },
        medium: { label: '中风险', color: 'var(--dsw-alias-state-warn-primary,#f59e0b)' },
        low: { label: '低风险', color: 'var(--dsw-alias-state-business-primary,#3b82f6)' }
      };
      const risk = riskMap[riskLevel] || riskMap.high;
      const impactList = Array.isArray(impact) ? impact : (impact ? [impact] : []);
      const cmdText = command || target || '';
      const descText = summary || description || reason || '';

      const handleDecide = (next) => {
        setDecision(next);
        context?.dispatchEvent?.(action, { decision: next, command: cmdText, riskLevel }, 'agent');
      };

      return h('div', { className: 'dgen-approval-card' },
        h('div', { className: 'dgen-node-card-head', style: { marginBottom: '2px' } },
          h('h3', { className: 'dgen-node-title' }, title || '操作安全确认'),
          h('span', {
            style: {
              fontSize: '11px',
              fontWeight: 650,
              padding: '2px 9px',
              borderRadius: '999px',
              color: risk.color,
              background: `color-mix(in srgb, ${risk.color} 14%, transparent)`,
              border: `1px solid color-mix(in srgb, ${risk.color} 32%, transparent)`
            }
          }, risk.label)
        ),
        descText && h('p', { className: 'dgen-node-desc' }, descText),
        cmdText && h('div', { className: 'dgen-approval-cmd' }, h('code', null, cmdText)),
        impactList.length > 0 && h('ul', { style: { margin: '2px 0 0', paddingLeft: '18px', fontSize: '12px', color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.55 } },
          impactList.map((line, i) => h('li', { key: i }, line))
        ),
        h('div', { className: 'dgen-approval-actions' },
          h('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } },
            decision === 'approved'
              ? h('span', { style: { color: 'var(--dsw-alias-state-success-primary,#22c55e)', fontWeight: 650 } }, '✓ 已批准操作')
              : decision === 'rejected'
                ? h('span', { style: { color: 'var(--dsw-alias-state-error-primary,#f25a5a)', fontWeight: 650 } }, '✕ 已拒绝执行')
                : '等待人工确认后继续'
          ),
          h('div', { style: { display: 'flex', gap: '8px' } },
            h('button', {
              type: 'button',
              className: 'dgen-btn-secondary',
              style: decision === 'rejected' ? { borderColor: 'var(--dsw-alias-state-error-primary,#f25a5a)', color: 'var(--dsw-alias-state-error-primary,#f25a5a)' } : undefined,
              onClick: () => handleDecide('rejected')
            }, rejectLabel),
            h('button', {
              type: 'button',
              className: 'dgen-btn-primary',
              onClick: () => handleDecide('approved')
            }, approveLabel)
          )
        )
      );
    }

    /**
     * Component: TimelineCard (Chronological Audit / Incident Trail)
     */
    function TimelineCard({ title, subtitle, items, events, context }) {
      const list = items || events || [];
      const dotColors = {
        completed: 'var(--dsw-alias-state-success-primary,#22c55e)',
        running: 'var(--dsw-alias-state-business-primary,#3b82f6)',
        warning: 'var(--dsw-alias-state-warn-primary,#f59e0b)',
        failed: 'var(--dsw-alias-state-error-primary,#f25a5a)',
        pending: 'var(--dsw-alias-label-tertiary,#858585)'
      };
      return h('div', { className: 'dgen-timeline-card' },
        (title || subtitle) && h('div', { className: 'dgen-node-card-head', style: { marginBottom: '4px' } },
          h('h3', { className: 'dgen-node-title' }, title || '事件时间线'),
          subtitle && h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } }, subtitle)
        ),
        h('div', { className: 'dgen-timeline-list' },
          list.map((ev, idx) => {
            const st = ev.status || 'completed';
            const color = dotColors[st] || dotColors.completed;
            return h('div', {
              key: ev.id || idx,
              className: 'dgen-timeline-item',
              style: { cursor: 'pointer' },
              onClick: () => context?.dispatchEvent?.('timeline_inspect', { id: ev.id || idx, time: ev.time, title: ev.title, status: st }, 'local')
            },
              h('span', {
                className: 'dgen-timeline-dot',
                style: { background: color, boxShadow: `0 0 0 3px color-mix(in srgb, ${color} 20%, transparent)` }
              }),
              h('div', { style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' } },
                h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } },
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                    ev.time && h('span', { className: 'dgen-task-duration' }, ev.time),
                    h('strong', { style: { fontSize: '13px', color: 'var(--dsw-alias-label-primary)' } }, ev.title || ev.label)
                  ),
                  (ev.actor || ev.tag) && h('span', { className: 'dgen-version-badge' }, ev.actor || ev.tag)
                ),
                (ev.description || ev.details) && h('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.5 } }, ev.description || ev.details)
              )
            );
          })
        )
      );
    }

    /**
     * Component: ChecklistCard (Interactive Verification Checklist)
     */
    function ChecklistCard({ title, description, items = [], confirmLabel, context }) {
      const [checkedMap, setCheckedMap] = useState(() => {
        const init = {};
        items.forEach((it, idx) => { init[it.id || idx] = Boolean(it.checked); });
        return init;
      });
      const [submitted, setSubmitted] = useState(false);

      useEffect(() => {
        const next = {};
        items.forEach((it, idx) => { next[it.id || idx] = Boolean(it.checked); });
        setCheckedMap(next);
        setSubmitted(false);
      }, [items]);

      const doneCount = items.filter((it, idx) => checkedMap[it.id || idx]).length;
      const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;
      const missingRequired = items.some((it, idx) => it.required && !checkedMap[it.id || idx]);

      const toggle = (key, it) => {
        const nextVal = !checkedMap[key];
        setCheckedMap((prev) => ({ ...prev, [key]: nextVal }));
        setSubmitted(false);
        context?.dispatchEvent?.('checklist_toggle', { itemId: key, label: it.label, checked: nextVal }, 'local');
      };

      const handleSubmit = () => {
        setSubmitted(true);
        const checkedIds = items.filter((it, idx) => checkedMap[it.id || idx]).map((it, idx) => it.id || idx);
        context?.dispatchEvent?.('checklist_submit', { completed: doneCount, total: items.length, checkedIds }, 'agent');
      };

      return h('div', { className: 'dgen-checklist-card' },
        h('div', { className: 'dgen-node-card-head', style: { marginBottom: '2px' } },
          h('h3', { className: 'dgen-node-title' }, title || '核验检查清单'),
          h('span', { className: 'dgen-version-badge' }, `${doneCount} / ${items.length} 已完成`)
        ),
        description && h('p', { className: 'dgen-node-desc' }, description),
        h('div', { style: { width: '100%', height: '5px', background: 'color-mix(in srgb, var(--dsw-alias-border-l4) 50%, transparent)', borderRadius: '3px', overflow: 'hidden' } },
          h('div', { style: { width: `${pct}%`, height: '100%', background: 'var(--dsw-alias-state-success-primary,#22c55e)', transition: 'width .2s ease' } })
        ),
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
          items.map((it, idx) => {
            const key = it.id || idx;
            const isChecked = Boolean(checkedMap[key]);
            return h('label', { key, className: 'dgen-checklist-item' + (isChecked ? ' checked' : '') },
              h('input', {
                type: 'checkbox',
                checked: isChecked,
                onChange: () => toggle(key, it),
                style: { marginTop: '2px', accentColor: 'var(--dsw-alias-state-business-primary,#3b82f6)', cursor: 'pointer' }
              }),
              h('div', { style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                  h('span', { style: { fontSize: '13px', fontWeight: 500, color: 'var(--dsw-alias-label-primary)', textDecoration: isChecked ? 'line-through' : 'none', opacity: isChecked ? 0.72 : 1 } }, renderSimpleInline(it.label || it.title || '')),
                  it.tag && h('span', { className: 'dgen-version-badge' }, it.tag)
                ),
                it.note && h('span', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)' } }, it.note)
              )
            );
          })
        ),
        confirmLabel && h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', paddingTop: '6px' } },
          h('span', { style: { fontSize: '12px', color: submitted ? 'var(--dsw-alias-state-success-primary,#22c55e)' : 'var(--dsw-alias-label-secondary)' } },
            submitted ? '✓ 已记录核验结果' : (missingRequired ? '请先完成所有必选项' : '全部必选项已就绪')
          ),
          h('button', {
            type: 'button',
            className: 'dgen-btn-primary',
            disabled: missingRequired,
            onClick: handleSubmit
          }, confirmLabel)
        )
      );
    }

    /**
     * Component: ChoiceCard (Interactive Single/Multi Selection Card)
     */
    function ChoiceCard({ title, description, options = [], multiple = false, layout = 'grid', defaultSelected, minSelect, maxSelect, confirmLabel, instantSubmit = false, submitAction, context }) {
      const normalizedOptions = React.useMemo(() => (Array.isArray(options) ? options : []).map((opt, idx) => {
        if (typeof opt === 'string') {
          return { id: String(idx), value: opt, label: opt };
        }
        const id = String(opt?.id ?? opt?.value ?? idx);
        return {
          ...opt,
          id,
          value: opt?.value ?? id,
          label: opt?.label || opt?.title || opt?.name || id,
        };
      }), [options]);

      const initialSelected = React.useMemo(() => {
        if (Array.isArray(defaultSelected)) return defaultSelected.map(String);
        if (defaultSelected !== undefined && defaultSelected !== null) return [String(defaultSelected)];
        return [];
      }, [defaultSelected]);

      const [selectedIds, setSelectedIds] = React.useState(initialSelected);
      const [submitted, setSubmitted] = React.useState(false);

      React.useEffect(() => {
        setSelectedIds(initialSelected);
        setSubmitted(false);
      }, [initialSelected]);

      const emitSelection = (nextIds) => {
        const chosen = normalizedOptions.filter((o) => nextIds.includes(o.id));
        context?.dispatchEvent?.(submitAction || 'choice_submit', {
          multiple: Boolean(multiple),
          selectedIds: chosen.map((o) => o.id),
          values: chosen.map((o) => o.value),
          labels: chosen.map((o) => o.label),
        }, 'agent');
        setSubmitted(true);
      };

      const toggleOption = (opt) => {
        if (opt.disabled) return;
        let nextIds;
        if (multiple) {
          const exists = selectedIds.includes(opt.id);
          if (exists) {
            nextIds = selectedIds.filter((id) => id !== opt.id);
          } else {
            if (typeof maxSelect === 'number' && selectedIds.length >= maxSelect) return;
            nextIds = [...selectedIds, opt.id];
          }
        } else {
          nextIds = [opt.id];
        }
        setSelectedIds(nextIds);
        setSubmitted(false);
        context?.dispatchEvent?.('choice_change', { optionId: opt.id, label: opt.label, selectedIds: nextIds }, 'local');
        if (!multiple && instantSubmit) {
          emitSelection(nextIds);
        }
      };

      const minRequired = typeof minSelect === 'number' ? minSelect : 1;
      const canSubmit = selectedIds.length >= minRequired;
      const selectedLabels = normalizedOptions.filter((o) => selectedIds.includes(o.id)).map((o) => o.label);

      return h('div', { className: 'dgen-choice-card' },
        h('div', { className: 'dgen-node-card-head', style: { marginBottom: '2px' } },
          h('h3', { className: 'dgen-node-title' }, title || (multiple ? '请选择（可多选）' : '请选择一项')),
          h('span', { className: 'dgen-version-badge' }, multiple ? `已选 ${selectedIds.length} 项` : (selectedLabels[0] || '单选'))
        ),
        description && h('p', { className: 'dgen-node-desc' }, description),
        h('div', {
          className: layout === 'list' ? 'dgen-choice-list' : 'dgen-choice-grid',
          role: multiple ? 'group' : 'radiogroup',
        },
          normalizedOptions.map((opt) => {
            const isSelected = selectedIds.includes(opt.id);
            return h('button', {
              key: opt.id,
              type: 'button',
              role: multiple ? 'checkbox' : 'radio',
              'aria-checked': isSelected,
              disabled: Boolean(opt.disabled),
              className: 'dgen-choice-opt' + (isSelected ? ' selected' : '') + (opt.disabled ? ' disabled' : ''),
              onClick: () => toggleOption(opt),
            },
              h('span', { className: 'dgen-choice-indicator ' + (multiple ? 'checkbox' : 'radio') },
                isSelected ? (multiple ? '✓' : '●') : ''
              ),
              h('div', { style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                  opt.icon && h('span', null, opt.icon),
                  h('span', { style: { fontSize: '13px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, opt.label),
                  opt.badge && h('span', { className: 'dgen-version-badge' }, opt.badge)
                ),
                opt.description && h('span', { style: { fontSize: '11.5px', lineHeight: '1.45', color: 'var(--dsw-alias-label-secondary)' } }, opt.description)
              )
            );
          })
        ),
        (!instantSubmit || multiple) && h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', paddingTop: '6px', borderTop: '1px dashed var(--dsw-alias-border-l4)' } },
          h('span', { style: { fontSize: '12px', color: submitted ? 'var(--dsw-alias-state-success-primary,#22c55e)' : 'var(--dsw-alias-label-secondary)' } },
            submitted ? `✓ 已提交选择：${selectedLabels.join('、')}` : (canSubmit ? `当前已选：${selectedLabels.join('、')}` : `请至少选择 ${minRequired} 项`)
          ),
          h('button', {
            type: 'button',
            className: 'dgen-btn-primary',
            disabled: !canSubmit,
            onClick: () => emitSelection(selectedIds),
          }, confirmLabel || '确认选择')
        )
      );
    }

    function useContainerWidth(ref, fallbackWidth = 640) {
      const [width, setWidth] = useState(fallbackWidth);
      useEffect(() => {
        const el = ref.current;
        if (!el || typeof window === 'undefined') return undefined;
        const measure = () => {
          const next = Math.round(el.clientWidth || el.getBoundingClientRect?.().width || 0);
          if (next > 0) setWidth(next);
        };
        measure();
        if (typeof ResizeObserver === 'function') {
          const ro = new ResizeObserver(() => measure());
          ro.observe(el);
          return () => ro.disconnect();
        }
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
      }, [ref]);
      return width;
    }

    function computeNiceScale(minRaw, maxRaw, targetTicks = 4) {
      const safeMin = minRaw >= 0 ? 0 : minRaw;
      const safeMax = maxRaw <= safeMin ? safeMin + 10 : maxRaw;
      const span = safeMax - safeMin;
      const roughStep = span / Math.max(targetTicks, 2);
      const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
      const norm = roughStep / mag;
      const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
      const step = niceNorm * mag;
      const niceMax = Math.ceil(safeMax / step) * step;
      const ticks = [];
      for (let v = safeMin; v <= niceMax + step * 0.001; v += step) {
        ticks.push(Math.round(v * 1e6) / 1e6);
      }
      return { min: safeMin, max: niceMax, step, ticks };
    }

    function formatChartTick(val) {
      if (!Number.isFinite(val)) return '0';
      if (Math.abs(val) >= 1000 && Number.isInteger(val)) {
        return val.toLocaleString('en-US');
      }
      if (Number.isInteger(val)) return String(val);
      return Number(val.toFixed(4)).toString();
    }

    function formatStatValue(val, values = []) {
      if (!Number.isFinite(val)) return '0';
      const hasFraction = values.some((v) => !Number.isInteger(v));
      if (!hasFraction && Number.isInteger(val)) {
        return Math.abs(val) >= 1000 ? val.toLocaleString('en-US') : String(val);
      }
      const maxAbs = Math.max(...values.map((v) => Math.abs(v)), Math.abs(val), 0);
      const decimals = maxAbs < 1 ? 2 : maxAbs < 20 ? 2 : 1;
      return Number(val.toFixed(decimals)).toString();
    }

    function estimateLabelPx(text, fontSize = 10.5) {
      const s = String(text || '');
      let w = 0;
      for (let i = 0; i < s.length; i++) {
        w += s.charCodeAt(i) > 255 ? fontSize : fontSize * 0.58;
      }
      return Math.max(w, fontSize);
    }

    function buildSmoothLinePath(pts, minY, maxY) {
      if (!pts.length) return '';
      if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
      if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;
      let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i === 0 ? i : i - 1];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[i + 2 < pts.length ? i + 2 : i + 1];
        const clampY = (y) => Math.max(minY, Math.min(maxY, y));
        const cp1x = p1.x + (p2.x - p0.x) / 6;
        const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
        const cp2x = p2.x - (p3.x - p1.x) / 6;
        const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);
        d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
      }
      return d;
    }

    function CartesianChart({ chartType = 'line', title, description, series = [], points = [], unit = '', xAxisTitle = '' }) {
      const stageRef = useRef(null);
      const containerW = useContainerWidth(stageRef, 640);
      const [hoverIdx, setHoverIdx] = useState(null);
      const gradId = useMemo(() => 'dgen_area_' + Math.random().toString(36).slice(2, 9), []);

      const isScatter = chartType === 'scatter';
      const svgW = Math.max(containerW, 280);
      const svgH = svgW < 460 ? 205 : 232;

      const rawYMax = isScatter
        ? Math.max(...points.map((p) => Number(p?.y) || 0), 0)
        : Math.max(...series.map((s) => Number(s?.value) || 0), 0);
      const yMaxRaw = rawYMax > 0 ? rawYMax : 10;
      const rawXMax = isScatter ? Math.max(...points.map((p) => Number(p?.x) || 0), 0) : 0;
      const xMaxRaw = rawXMax > 0 ? rawXMax : 10;

      const yScale = useMemo(() => computeNiceScale(0, yMaxRaw, 4), [yMaxRaw]);
      const xScale = useMemo(() => (isScatter ? computeNiceScale(0, xMaxRaw, 4) : null), [isScatter, xMaxRaw]);

      const maxTickWidth = useMemo(
        () => Math.max(...yScale.ticks.map((v) => estimateLabelPx(formatChartTick(v), 10.5)), 24),
        [yScale]
      );
      const lastLabelHalf = useMemo(() => {
        if (isScatter) return 18;
        const lastLbl = series.length > 0 ? series[series.length - 1]?.label : '';
        return Math.ceil(estimateLabelPx(lastLbl, 10.5) / 2);
      }, [isScatter, series]);

      const leftX = Math.max(46, Math.ceil(maxTickWidth + 14));
      const rightPad = Math.max(18, lastLabelHalf + 8);
      const topY = unit ? 26 : 16;
      const bottomPad = xAxisTitle ? 42 : 30;
      const baseY = svgH - bottomPad;
      const plotW = Math.max(svgW - leftX - rightPad, 120);
      const plotH = Math.max(baseY - topY, 80);

      const plottedPoints = useMemo(() => {
        if (isScatter) {
          return points.map((p, idx) => ({
            idx,
            label: p.label || `(${p.x}, ${p.y})`,
            value: Number(p.y) || 0,
            xVal: Number(p.x) || 0,
            color: p.color,
            cx: leftX + ((Number(p.x) || 0) / (xScale?.max || 1)) * plotW,
            cy: baseY - ((Number(p.y) || 0) / (yScale.max || 1)) * plotH,
          }));
        }
        const n = series.length;
        const barBandW = chartType === 'bar' && n <= 4 ? Math.min(plotW, Math.max(n, 1) * 150) : plotW;
        const barBandStart = leftX + (plotW - barBandW) / 2;
        return series.map((s, idx) => {
          const val = Number(s?.value) || 0;
          const cx = chartType === 'bar'
            ? barBandStart + ((idx + 0.5) / Math.max(n, 1)) * barBandW
            : leftX + (n <= 1 ? plotW / 2 : (idx / (n - 1)) * plotW);
          const cy = baseY - (val / (yScale.max || 1)) * plotH;
          return { idx, label: s?.label ?? String(idx + 1), value: val, color: s?.color, cx, cy };
        });
      }, [isScatter, points, series, chartType, leftX, baseY, plotW, plotH, xScale, yScale.max]);

      const visibleXIndices = useMemo(() => {
        const set = new Set();
        if (isScatter || plottedPoints.length === 0) return set;
        const n = plottedPoints.length;
        const minGap = 16;
        const widths = plottedPoints.map((p) => estimateLabelPx(p.label, 10.5));
        const lastRightEdge = plottedPoints[n - 1].cx - widths[n - 1] / 2 - minGap;
        let prevRight = -Infinity;
        for (let i = 0; i < n; i++) {
          const leftEdge = plottedPoints[i].cx - widths[i] / 2;
          const rightEdge = plottedPoints[i].cx + widths[i] / 2;
          if (i === 0) {
            set.add(0);
            prevRight = rightEdge;
          } else if (i === n - 1) {
            set.add(n - 1);
          } else if (leftEdge >= prevRight + minGap && rightEdge <= lastRightEdge) {
            set.add(i);
            prevRight = rightEdge;
          }
        }
        return set;
      }, [isScatter, plottedPoints]);

      const stats = useMemo(() => {
        if (isScatter || series.length === 0) return null;
        const vals = series.map((s) => Number(s?.value) || 0);
        const sum = vals.reduce((a, b) => a + b, 0);
        const rawAvg = sum / vals.length;
        const hasFraction = vals.some((v) => !Number.isInteger(v)) || rawAvg < 10;
        const avg = hasFraction ? rawAvg : Math.round(rawAvg);
        const peak = Math.max(...vals);
        const latest = vals[vals.length - 1];
        return {
          latestText: formatStatValue(latest, vals),
          avgText: formatStatValue(avg, vals),
          peakText: formatStatValue(peak, vals),
        };
      }, [isScatter, series]);

      const linePath = useMemo(() => {
        if (isScatter || chartType === 'bar' || plottedPoints.length === 0) return '';
        const coords = plottedPoints.map((p) => ({ x: p.cx, y: p.cy }));
        return buildSmoothLinePath(coords, topY, baseY);
      }, [isScatter, chartType, plottedPoints, topY, baseY]);

      const areaPath = useMemo(() => {
        if (!linePath || plottedPoints.length === 0) return '';
        const first = plottedPoints[0];
        const last = plottedPoints[plottedPoints.length - 1];
        return `${linePath} L ${last.cx.toFixed(2)} ${baseY.toFixed(2)} L ${first.cx.toFixed(2)} ${baseY.toFixed(2)} Z`;
      }, [linePath, plottedPoints, baseY]);

      const handleMouseMove = (e) => {
        const el = stageRef.current;
        if (!el || plottedPoints.length === 0) return;
        const rect = el.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        const relY = e.clientY - rect.top;
        let bestIdx = 0;
        let bestDist = Infinity;
        plottedPoints.forEach((p, idx) => {
          const dist = isScatter ? Math.hypot(p.cx - relX, p.cy - relY) : Math.abs(p.cx - relX);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = idx;
          }
        });
        setHoverIdx(bestIdx);
      };

      const activePt = hoverIdx !== null ? plottedPoints[hoverIdx] : null;
      const barBandW = chartType === 'bar' && series.length <= 4 ? Math.min(plotW, Math.max(series.length, 1) * 150) : plotW;
      const barW = chartType === 'bar' ? Math.max(Math.min((barBandW / Math.max(series.length, 1)) * 0.48, 56), 10) : 0;

      return h('div', { className: 'dgen-chart-block' },
        (title || stats) && h('div', { className: 'dgen-chart-head' },
          title ? h('h3', { className: 'dgen-node-title' }, title) : h('span'),
          stats && h('div', { className: 'dgen-chart-stats' },
            h('span', null, '当前 ', h('strong', null, `${stats.latestText}${unit ? ` ${unit}` : ''}`)),
            h('span', null, '均值 ', h('strong', null, stats.avgText)),
            h('span', null, '峰值 ', h('strong', null, stats.peakText))
          )
        ),
        description && h('p', { className: 'dgen-node-desc', style: { margin: '0 0 4px' } }, description),
        h('div', {
          className: 'dgen-chart-stage',
          ref: stageRef,
          onMouseMove: handleMouseMove,
          onMouseLeave: () => setHoverIdx(null),
        },
          activePt && h('div', {
            className: 'dgen-chart-tooltip',
            style: { left: `${Math.max(8, Math.min(activePt.cx - 56, svgW - 165))}px` }
          },
            h('div', { style: { fontWeight: 600, marginBottom: '2px', color: 'var(--dsw-alias-label-secondary)' } }, activePt.label),
            h('div', { style: { fontWeight: 700, fontVariantNumeric: 'tabular-nums' } },
              isScatter ? `X: ${activePt.xVal} · Y: ${formatChartTick(activePt.value)}${unit ? ` ${unit}` : ''}` : `${formatChartTick(activePt.value)}${unit ? ` ${unit}` : ''}`
            )
          ),
          h('svg', { viewBox: `0 0 ${svgW} ${svgH}`, width: svgW, height: svgH, style: { width: '100%', height: `${svgH}px`, display: 'block', overflow: 'visible' } },
            (chartType === 'area' || chartType === 'line') && h('defs', null,
              h('linearGradient', { id: gradId, x1: '0', y1: '0', x2: '0', y2: '1' },
                h('stop', { offset: '0%', stopColor: 'var(--dsw-alias-state-business-primary,#3b82f6)', stopOpacity: chartType === 'area' ? 0.34 : 0.16 }),
                h('stop', { offset: '100%', stopColor: 'var(--dsw-alias-state-business-primary,#3b82f6)', stopOpacity: 0.01 })
              )
            ),
            unit && h('text', { x: leftX, y: 14, textAnchor: 'start', fontSize: 10, fill: 'var(--dsw-alias-label-tertiary)' }, unit),
            yScale.ticks.map((val, i) => {
              const y = baseY - (val / (yScale.max || 1)) * plotH;
              return h('g', { key: i },
                h('line', { x1: leftX, y1: y, x2: leftX + plotW, y2: y, stroke: 'var(--dsw-alias-border-l4)', strokeDasharray: i === 0 ? 'none' : '3 3', strokeWidth: 1 }),
                h('text', { x: leftX - 8, y: y + 3.5, textAnchor: 'end', fontSize: 10.5, fill: 'var(--dsw-alias-label-tertiary)', style: { fontVariantNumeric: 'tabular-nums' } }, formatChartTick(val))
              );
            }),
            h('line', { x1: leftX, y1: topY - 4, x2: leftX, y2: baseY, stroke: 'var(--dsw-alias-border-l4)', strokeWidth: 1 }),
            h('line', { x1: leftX, y1: baseY, x2: leftX + plotW, y2: baseY, stroke: 'var(--dsw-alias-border-l4)', strokeWidth: 1 }),
            activePt && !isScatter && h('line', {
              x1: activePt.cx,
              y1: topY,
              x2: activePt.cx,
              y2: baseY,
              stroke: 'color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b82f6) 45%,transparent)',
              strokeDasharray: '3 3',
              strokeWidth: 1.2
            }),
            (chartType === 'area' || chartType === 'line') && areaPath && h('path', { d: areaPath, fill: `url(#${gradId})` }),
            (chartType === 'area' || chartType === 'line') && linePath && h('path', {
              d: linePath,
              fill: 'none',
              stroke: 'var(--dsw-alias-state-business-primary,#3b82f6)',
              strokeWidth: 2.25,
              strokeLinecap: 'round',
              strokeLinejoin: 'round'
            }),
            chartType === 'bar' && plottedPoints.map((p) => {
              const hVal = Math.max(baseY - p.cy, 2);
              const isActive = hoverIdx === p.idx;
              return h('rect', {
                key: p.idx,
                x: p.cx - barW / 2,
                y: baseY - hVal,
                width: barW,
                height: hVal,
                rx: 4,
                fill: p.color || 'var(--dsw-alias-state-business-primary,#3b82f6)',
                opacity: hoverIdx !== null && !isActive ? 0.55 : 1,
                style: { transition: 'opacity .14s ease', cursor: 'pointer' }
              });
            }),
            isScatter && xScale && xScale.ticks.map((tVal, ti) => {
              const tx = leftX + (tVal / (xScale.max || 1)) * plotW;
              return h('g', { key: ti },
                h('line', { x1: tx, y1: baseY, x2: tx, y2: baseY + 4, stroke: 'var(--dsw-alias-border-l4)' }),
                h('text', { x: tx, y: baseY + 18, textAnchor: 'middle', fontSize: 10.5, fill: 'var(--dsw-alias-label-secondary)' }, formatChartTick(tVal))
              );
            }),
            plottedPoints.map((p) => {
              const isActive = hoverIdx === p.idx;
              const showX = visibleXIndices.has(p.idx);
              return h('g', { key: p.idx },
                chartType !== 'bar' && h('circle', {
                  cx: p.cx,
                  cy: p.cy,
                  r: isActive ? 5.5 : (isScatter ? 4.5 : 3.2),
                  fill: p.color || 'var(--dsw-alias-state-business-primary,#3b82f6)',
                  stroke: 'var(--dsw-alias-bg-layer-2)',
                  strokeWidth: isActive ? 2 : 1.5,
                  style: { cursor: 'pointer', transition: 'r .12s ease' }
                }),
                showX && h('g', null,
                  h('line', { x1: p.cx, y1: baseY, x2: p.cx, y2: baseY + 4, stroke: 'var(--dsw-alias-border-l4)' }),
                  h('text', { x: p.cx, y: baseY + 18, textAnchor: 'middle', fill: isActive ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)', fontSize: 10.5, fontWeight: isActive ? 600 : 400 }, p.label)
                )
              );
            }),
            xAxisTitle && h('text', { x: leftX + plotW, y: baseY + 34, textAnchor: 'end', fontSize: 10, fill: 'var(--dsw-alias-label-tertiary)' }, xAxisTitle)
          )
        )
      );
    }

    function readHostThemeVars(isDark = false) {
      const darkDefaults = {
        '--dsw-alias-bg-layer-1': '#18181b',
        '--dsw-alias-bg-layer-2': '#232327',
        '--dsw-alias-bg-layer-3': '#2c2c32',
        '--dsw-alias-label-primary': '#f4f4f5',
        '--dsw-alias-label-secondary': '#a1a1aa',
        '--dsw-alias-label-tertiary': '#71717a',
        '--dsw-alias-border-l3': 'rgba(255,255,255,0.14)',
        '--dsw-alias-border-l4': 'rgba(255,255,255,0.08)',
        '--dsw-alias-state-business-primary': '#3b82f6',
        '--dsw-alias-state-success-primary': '#22c55e',
        '--dsw-alias-state-warn-primary': '#f59e0b',
        '--dsw-alias-state-error-primary': '#ef4444',
      };
      const lightDefaults = {
        '--dsw-alias-bg-layer-1': '#ffffff',
        '--dsw-alias-bg-layer-2': '#f8fafc',
        '--dsw-alias-bg-layer-3': '#f1f5f9',
        '--dsw-alias-label-primary': '#0f172a',
        '--dsw-alias-label-secondary': '#475569',
        '--dsw-alias-label-tertiary': '#64748b',
        '--dsw-alias-border-l3': 'rgba(15,23,42,0.14)',
        '--dsw-alias-border-l4': 'rgba(15,23,42,0.08)',
        '--dsw-alias-state-business-primary': '#2563eb',
        '--dsw-alias-state-success-primary': '#16a34a',
        '--dsw-alias-state-warn-primary': '#d97706',
        '--dsw-alias-state-error-primary': '#dc2626',
      };
      const out = { ...(isDark ? darkDefaults : lightDefaults) };
      if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return out;
      const targets = [
        document.documentElement,
        document.body,
        typeof document.querySelector === 'function' ? document.querySelector('[data-ds-dark-theme]') : null,
      ].filter(Boolean);
      for (const el of targets) {
        const cs = getComputedStyle(el);
        for (let i = 0; i < cs.length; i++) {
          const prop = cs[i];
          if (prop && (prop.startsWith('--dsw-') || prop.startsWith('--ds-') || prop.startsWith('--dsh-'))) {
            const val = cs.getPropertyValue(prop)?.trim();
            if (val) out[prop] = val;
          }
        }
        Object.keys(out).forEach((key) => {
          const val = cs.getPropertyValue(key)?.trim();
          if (val) out[key] = val;
        });
      }
      return out;
    }

    const CANVAS_SEMANTIC_CSS = [
      ':root{--bg:var(--dsw-alias-bg-layer-1);--surface:var(--dsw-alias-bg-layer-2);--surface-subtle:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);--border:var(--dsw-alias-border-l3,var(--dsw-alias-border-l4));--text:var(--dsw-alias-label-primary);--text-secondary:var(--dsw-alias-label-secondary);--text-muted:var(--dsw-alias-label-tertiary);--primary:var(--dsw-alias-state-business-primary,#3b82f6);--success:var(--dsw-alias-state-success-primary,#22c55e);--warn:var(--dsw-alias-state-warn-primary,#f59e0b);--danger:var(--dsw-alias-state-error-primary,#ef4444);--radius:var(--dsw-radius-md,10px);--radius-sm:var(--dsw-radius-sm,6px)}',
      '*{box-sizing:border-box}',
      'html,body{margin:0;padding:0;background:transparent;color:var(--text);font-family:var(--dsw-font-sans,system-ui,-apple-system,sans-serif);font-size:13px;line-height:1.5;overflow-x:hidden;-webkit-font-smoothing:antialiased}',
      '.g-card{background:var(--surface);border:0.5px solid var(--border);border-radius:var(--radius);padding:12px 14px}',
      '.g-panel{background:var(--surface-subtle);border:0.5px solid var(--border);border-radius:var(--radius-sm);padding:10px 12px}',
      '.g-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
      '.g-between{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
      '.g-col{display:flex;flex-direction:column;gap:10px}',
      '.g-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}',
      '.g-title{margin:0;font-size:14px;font-weight:650;color:var(--text)}',
      '.g-muted{font-size:12px;color:var(--text-secondary)}',
      '.g-caption{font-size:11px;color:var(--text-muted)}',
      '.g-badge{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;background:color-mix(in srgb,var(--primary) 14%,transparent);color:var(--primary);border:0.5px solid color-mix(in srgb,var(--primary) 30%,transparent)}',
      '.g-badge.success{background:color-mix(in srgb,var(--success) 14%,transparent);color:var(--success);border-color:color-mix(in srgb,var(--success) 30%,transparent)}',
      '.g-badge.warn{background:color-mix(in srgb,var(--warn) 14%,transparent);color:var(--warn);border-color:color-mix(in srgb,var(--warn) 30%,transparent)}',
      '.g-badge.danger{background:color-mix(in srgb,var(--danger) 14%,transparent);color:var(--danger);border-color:color-mix(in srgb,var(--danger) 30%,transparent)}',
      '.g-btn{appearance:none;border:0.5px solid var(--border);background:var(--surface);color:var(--text);border-radius:var(--radius-sm);padding:6px 12px;font:inherit;font-size:12px;font-weight:550;cursor:pointer;transition:border-color .15s,background-color .15s,transform .12s}',
      '.g-btn:hover{border-color:var(--primary);background:var(--surface-subtle)}',
      '.g-btn:active{transform:scale(.97)}',
      '.g-btn-primary{border-color:var(--primary);background:var(--primary);color:#fff}',
      '.g-btn-primary:hover{filter:brightness(1.08);background:var(--primary)}',
      '.g-input{width:100%;padding:7px 10px;border:0.5px solid var(--border);border-radius:var(--radius-sm);background:var(--bg);color:var(--text);font:inherit;font-size:12.5px;outline:none}',
      '.g-input:focus{border-color:var(--primary)}',
      '.g-range{width:100%;accent-color:var(--primary);cursor:pointer}',
      '.g-bar-track{height:6px;width:100%;border-radius:999px;background:color-mix(in srgb,var(--text) 10%,transparent);overflow:hidden}',
      '.g-bar-fill{height:100%;border-radius:999px;background:var(--primary);transition:width .25s ease}',
      '.g-bar-fill.success{background:var(--success)}.g-bar-fill.danger{background:var(--danger)}',
    ].join('');

    function GenuiCanvasWidget({ html = '', css = '', js = '', title, description, height = 280, maxHeight = 760, widgetId, context }) {
      const iframeRef = useRef(null);
      const resolvedId = useMemo(() => widgetId || ('canvas_' + Math.random().toString(36).slice(2, 9)), [widgetId]);
      const [frameHeight, setFrameHeight] = useState(() => Math.min(Math.max(Number(height) || 280, 140), Number(maxHeight) || 760));
      const [themeEpoch, setThemeEpoch] = useState(0);

      useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const handleMsg = (event) => {
          if (event.source !== iframeRef.current?.contentWindow) return;
          const data = event.data;
          if (!data || data.source !== 'dsh-genui-canvas' || data.widgetId !== resolvedId) return;
          if (data.type === 'resize' && Number.isFinite(data.height) && data.height > 0) {
            const clamped = Math.min(Math.max(Math.ceil(data.height) + 4, 140), Number(maxHeight) || 760);
            setFrameHeight(clamped);
          } else if (data.type === 'emit' && typeof data.actionId === 'string') {
            emitGenuiEvent(context, resolvedId, data.actionId, data.payload || {});
          }
        };
        window.addEventListener('message', handleMsg);

        const mql = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
        const bumpTheme = () => setThemeEpoch((n) => n + 1);
        if (mql && typeof mql.addEventListener === 'function') mql.addEventListener('change', bumpTheme);
        return () => {
          window.removeEventListener('message', handleMsg);
          if (mql && typeof mql.removeEventListener === 'function') mql.removeEventListener('change', bumpTheme);
        };
      }, [resolvedId, maxHeight, context]);

      const srcDoc = useMemo(() => {
        const isDark = isHostDarkTheme();
        const themeVars = readHostThemeVars(isDark);
        const varDecl = Object.entries(themeVars).map(([k, v]) => `${k}:${v};`).join('');
        const safeUserCss = String(css || '').replace(/<\/style/gi, '<\\/style');
        const safeUserJs = String(js || '').replace(/<\/script/gi, '<\\/script');
        const safeHtml = String(html || '');
        const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;";
        const bootstrap = `(function(){var id=${JSON.stringify(resolvedId)};window.genui={emit:function(a,p){window.parent.postMessage({source:'dsh-genui-canvas',widgetId:id,type:'emit',actionId:String(a||'action'),payload:p===undefined?{}:p},'*');}};function report(){var h=Math.max(document.documentElement.scrollHeight||0,document.body?document.body.scrollHeight:0);if(h>0)window.parent.postMessage({source:'dsh-genui-canvas',widgetId:id,type:'resize',height:h},'*');}if(typeof ResizeObserver==='function'){new ResizeObserver(report).observe(document.documentElement);}window.addEventListener('load',report);setTimeout(report,60);})();`;
        return `<!doctype html><html${isDark ? ' data-ds-dark-theme="true"' : ''}><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><style>:root{color-scheme:${isDark ? 'dark' : 'light'};${varDecl}}${CANVAS_SEMANTIC_CSS}${safeUserCss}</style></head><body>${safeHtml}<script>${bootstrap}<\/script>${safeUserJs ? `<script>${safeUserJs}<\/script>` : ''}</body></html>`;
      }, [html, css, js, resolvedId, themeEpoch]);

      return h('div', { className: 'dgen-canvas-shell' },
        (title || description) && h('div', { className: 'dgen-canvas-head' },
          h('span', null, title || '交互画布'),
          description && h('span', { style: { fontWeight: 400, fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } }, description)
        ),
        h('iframe', {
          ref: iframeRef,
          className: 'dgen-canvas-frame',
          sandbox: 'allow-scripts',
          srcDoc,
          title: title || 'GenUI Canvas',
          style: { height: `${frameHeight}px` }
        })
      );
    }

    const Renderers = {
      card(props, context) {
        const items = props.items || props.sections || [];
        return h('div', {
          className: 'dgen-business-card',
          style: {
            boxSizing: 'border-box'
          }
        },
          (props.title || props.header) && h('div', {
            className: 'dgen-node-card-head',
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: items.length > 0 ? '14px' : '8px'
            }
          },
            h('h3', { className: 'dgen-node-title', style: { margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--dsw-alias-label-primary)' } }, props.title || props.header),
            props.badge && h('span', { className: 'dgen-version-badge' }, props.badge),
            props.tone && h('span', { className: 'dgen-version-badge' }, props.tone)
          ),
          props.description && h('p', { className: 'dgen-node-desc', style: { margin: '0 0 12px', fontSize: '13px', color: 'var(--dsw-alias-label-secondary)' } }, props.description),
          items.length > 0 && h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
            items.map((it, idx) => (
              h('div', {
                key: idx,
                style: {
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '12px',
                  paddingTop: idx > 0 ? '12px' : '0',
                  borderTop: idx > 0 ? '1px solid var(--dsw-alias-border-l4, rgba(255,255,255,0.06))' : 'none'
                }
              },
                it.icon && h('div', {
                  style: {
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary,#3b82f6) 12%, transparent)',
                    color: 'var(--dsw-alias-state-business-primary,#3b82f6)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '15px',
                    flexShrink: 0
                  }
                }, it.icon),
                h('div', { style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' } },
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                    h('span', { style: { fontWeight: 650, fontSize: '13.5px', color: 'var(--dsw-alias-label-primary)' } }, it.title || it.label),
                    it.badge && h('span', { className: 'dgen-version-badge' }, it.badge)
                  ),
                  (it.content || it.tags || it.text) && h('div', { style: { fontSize: '12.5px', color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.5 } },
                    Array.isArray(it.tags) ? it.tags.join('、') : (it.content || it.text)
                  ),
                  it.description && h('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)', lineHeight: 1.5, marginTop: '2px' } }, it.description)
                )
              )
            ))
          ),
          props.content && h('div', { style: { marginTop: '8px', fontSize: '13px', lineHeight: 1.6, color: 'var(--dsw-alias-label-primary)' } }, renderSimpleInline(props.content))
        );
      },

      metric(props, context) {
        const isDown = props.changeType === 'down';
        // 支持反转语义：如延迟/错误率下降是正向好事
        const isGood = props.invertColor || props.goodDirection === 'down' ? isDown : !isDown;
        const trendClass = isGood ? 'dgen-metric-up' : 'dgen-metric-down';

        return h('div', { className: 'dgen-metric-tile' },
          props.title && h('span', {
            style: {
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--dsw-alias-label-secondary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }
          }, props.title),
          h('div', { className: 'dgen-metric-box' },
            h('span', { className: 'dgen-metric-val' }, props.value ?? '--'),
            props.unit && h('span', { className: 'dgen-metric-unit' }, props.unit),
            props.change && h('span', { className: `dgen-metric-change ${trendClass}` }, (isDown ? '↓ ' : '↑ ') + props.change)
          ),
          props.description && h('p', { className: 'dgen-node-desc', style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)', margin: '2px 0 0' } }, props.description)
        );
      },

      code: Object.assign(function CodeCard(props) {
        const [copied, setCopied] = useState(false);
        const handleCopy = () => {
          if (navigator.clipboard) {
            navigator.clipboard.writeText(props.code || '');
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }
        };

        const lines = (props.code || '').split('\n');

        return h('div', { className: 'dgen-code-card' },
          h('div', { className: 'dgen-code-bar' },
            h('span', { style: { fontSize: '12px', fontWeight: 600, color: 'var(--dsw-alias-label-secondary)' } }, props.language || 'text'),
            h('button', {
              className: 'dgen-btn-xs',
              onClick: handleCopy
            }, copied ? '✓ 已复制' : '复制代码')
          ),
          h('pre', { className: 'dgen-code-body' },
            lines.map((line, idx) =>
              h('div', { key: idx, style: { display: 'flex', gap: '12px' } },
                h('span', { style: { color: 'var(--dsw-alias-label-tertiary)', userSelect: 'none', width: '24px', textAlign: 'right' } }, idx + 1),
                h('span', null, line)
              )
            )
          )
        );
      }, { __isReactComponent: true }),

      chart(props, context) {
        const chartType = props.chartType || 'line';
        const series = props.series || props.data || [];
        const unit = props.unit || props.yAxisUnit || props.yAxisLabel || '';
        const xAxisTitle = props.xAxisLabel || props.xLabel || '';

        // 统一 X 轴刻度防重叠抽样计算：点数过多时等距保留 6~8 个关键刻度
        const shouldShowXLabel = (idx, total) => {
          if (total <= 7) return true;
          if (idx === 0 || idx === total - 1) return true;
          const step = Math.ceil(total / 6);
          return idx % step === 0;
        };

        // 1. Cartesian Charts (Line / Area / Bar / Scatter) via responsive CartesianChart
        if (chartType === 'line' || chartType === 'area' || chartType === 'bar' || chartType === 'scatter') {
          return h(CartesianChart, {
            chartType,
            title: props.title,
            description: props.description,
            series,
            points: props.points || [],
            unit,
            xAxisTitle,
          });
        }

        // 4. Donut / Pie Chart (12 色调色板)
        if (chartType === 'donut' || chartType === 'pie') {
          const colors = [
            '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
            '#06b6d4', '#ec4899', '#6366f1', '#14b8a6', '#f97316',
            '#84cc16', '#a855f7'
          ];
          const total = series.reduce((acc, cur) => acc + (cur.value || 0), 0) || 1;
          const strokeW = chartType === 'donut' ? 14 : 32;
          const radius = 32;
          const circumference = 2 * Math.PI * radius;

          let accumulatedPercent = 0;
          const slices = series.map((s, i) => {
            const pct = (s.value || 0) / total;
            const strokeDasharray = `${pct * circumference} ${circumference}`;
            const strokeDashoffset = -accumulatedPercent * circumference;
            accumulatedPercent += pct;
            return { ...s, color: s.color || colors[i % colors.length], strokeDasharray, strokeDashoffset, pct };
          });

          return h('div', { className: 'dgen-chart-block' },
            props.title && h('h3', { className: 'dgen-node-title' }, props.title),
            props.description && h('p', { className: 'dgen-node-desc', style: { margin: '0 0 6px' } }, props.description),
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap', marginTop: '8px' } },
              h('div', { style: { position: 'relative', width: '120px', height: '120px', flexShrink: 0 } },
                h('svg', { viewBox: '0 0 100 100', width: 120, height: 120, style: { transform: 'rotate(-90deg)' } },
                  h('circle', { cx: 50, cy: 50, r: radius, fill: 'none', stroke: 'var(--dsw-alias-border-l4)', strokeWidth: strokeW }),
                  slices.map((sl, i) =>
                    h('circle', {
                      key: i,
                      cx: 50,
                      cy: 50,
                      r: radius,
                      fill: 'none',
                      stroke: sl.color,
                      strokeWidth: strokeW,
                      strokeDasharray: sl.strokeDasharray,
                      strokeDashoffset: sl.strokeDashoffset,
                      style: { transition: 'stroke-dasharray .3s ease' }
                    },
                      h('title', null, `${sl.label}: ${sl.value} (${Math.round(sl.pct * 100)}%)`)
                    )
                  )
                ),
                chartType === 'donut' && h('div', {
                  style: {
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none'
                  }
                },
                  h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, props.centerLabel || '总计'),
                  h('span', { style: { fontSize: '14px', fontWeight: 700, color: 'var(--dsw-alias-label-primary)' } }, props.centerValue || total)
                )
              ),
              h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px', flex: 1, minWidth: '130px' } },
                series.map((s, i) =>
                  h('div', { key: i, style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
                    h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
                      h('span', { style: { width: '8px', height: '8px', borderRadius: '2px', background: s.color || colors[i % colors.length] } }),
                      h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, s.label)
                    ),
                    h('span', { style: { fontWeight: 600, color: 'var(--dsw-alias-label-primary)', fontVariantNumeric: 'tabular-nums' } }, `${s.value}${unit} (${Math.round(((s.value || 0) / total) * 100)}%)`)
                  )
                )
              )
            )
          );
        }

        // 5. Gauge Chart (带有平滑过渡)
        if (chartType === 'gauge') {
          const val = props.value || 0;
          const maxVal = props.max || 100;
          const pct = Math.min(Math.max((val / maxVal) * 100, 0), 100);

          return h('div', { className: 'dgen-chart-block', style: { alignItems: 'center', textAlign: 'center' } },
            props.title && h('h3', { className: 'dgen-node-title' }, props.title),
            props.description && h('p', { className: 'dgen-node-desc', style: { margin: '0 0 6px' } }, props.description),
            h('svg', { viewBox: '0 0 140 85', width: 160, height: 95, style: { marginTop: '8px' } },
              h('path', { d: 'M 15 75 A 55 55 0 0 1 125 75', fill: 'none', stroke: 'color-mix(in srgb, var(--dsw-alias-border-l4) 50%, transparent)', strokeWidth: 12, strokeLinecap: 'round' }),
              h('path', {
                d: 'M 15 75 A 55 55 0 0 1 125 75',
                fill: 'none',
                stroke: pct > 85 ? '#38a169' : pct > 60 ? 'var(--dsw-alias-state-business-primary,#3b82f6)' : (pct > 30 ? '#d69e2e' : '#e53e3e'),
                strokeWidth: 12,
                strokeLinecap: 'round',
                strokeDasharray: '172.78',
                strokeDashoffset: 172.78 * (1 - pct / 100),
                style: { transition: 'stroke-dashoffset 0.4s ease' }
              },
                h('title', null, `当前值: ${val}/${maxVal} (${Math.round(pct)}%)`)
              ),
              h('text', { x: 70, y: 72, textAnchor: 'middle', fontSize: 22, fontWeight: 700, fill: 'var(--dsw-alias-label-primary)' }, `${val}${unit}`)
            ),
            props.target && h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, `目标基线: ${props.target}${unit}`)
          );
        }

        // 7. Heatmap
        if (chartType === 'heatmap') {
          return h(HeatmapChart, {
            title: props.title,
            description: props.description,
            dataset: props.dataset,
            xLabels: props.xLabels,
            yLabels: props.yLabels,
            summary: props.summary,
            context
          });
        }

        // 8. Radar Chart
        if (chartType === 'radar') {
          const items = series.length > 0 ? series : [
            { label: '性能', value: 85 },
            { label: '可靠性', value: 92 },
            { label: '可维护性', value: 78 },
            { label: '安全性', value: 88 },
            { label: '成本效率', value: 75 }
          ];
          const maxVal = Math.max(...items.map((s) => s.max || s.value || 0), 100);
          const cx = 110;
          const cy = 95;
          const rMax = 68;
          const n = items.length;
          const pointAt = (idx, ratio) => {
            const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
            return [cx + Math.cos(angle) * rMax * ratio, cy + Math.sin(angle) * rMax * ratio];
          };
          const polyPts = items.map((s, idx) => pointAt(idx, Math.min(Math.max((s.value || 0) / maxVal, 0), 1)).join(',')).join(' ');
          return h('div', { className: 'dgen-chart-block', style: { alignItems: 'center' } },
            props.title && h('h3', { className: 'dgen-node-title' }, props.title),
            props.description && h('p', { className: 'dgen-node-desc', style: { margin: '0 0 6px' } }, props.description),
            h('svg', { viewBox: '0 0 220 195', style: { width: '100%', maxWidth: '280px', height: '190px' } },
              [0.25, 0.5, 0.75, 1].map((lv, li) =>
                h('polygon', {
                  key: li,
                  fill: 'none',
                  stroke: 'var(--dsw-alias-border-l4)',
                  strokeWidth: 1,
                  points: items.map((_, idx) => pointAt(idx, lv).join(',')).join(' ')
                })
              ),
              items.map((s, idx) => {
                const [ex, ey] = pointAt(idx, 1);
                const [lx, ly] = pointAt(idx, 1.22);
                return h('g', { key: idx },
                  h('line', { x1: cx, y1: cy, x2: ex, y2: ey, stroke: 'var(--dsw-alias-border-l4)', strokeWidth: 1 }),
                  h('text', { x: lx, y: ly + 3, textAnchor: 'middle', fontSize: 9, fill: 'var(--dsw-alias-label-secondary)' }, s.label)
                );
              }),
              h('polygon', {
                fill: 'color-mix(in srgb, var(--dsw-alias-state-business-primary,#3b82f6) 24%, transparent)',
                stroke: 'var(--dsw-alias-state-business-primary,#3b82f6)',
                strokeWidth: 2,
                points: polyPts
              }),
              items.map((s, idx) => {
                const [px, py] = pointAt(idx, Math.min(Math.max((s.value || 0) / maxVal, 0), 1));
                return h('circle', { key: idx, cx: px, cy: py, r: 3.5, fill: 'var(--dsw-alias-state-business-primary,#3b82f6)' },
                  h('title', null, `${s.label}: ${s.value}${unit}`)
                );
              })
            )
          );
        }

        return h('div', null, '未知图表格式');
      },

      diagram(props) {
        const diagramType = props.diagramType || (props.mermaidCode ? 'mermaid' : 'flowchart');

        // 0. Direct Raw Mermaid Code
        if (props.mermaidCode || diagramType === 'mermaid') {
          return h(MermaidDiagram, {
            code: props.mermaidCode || 'flowchart LR\n  A --> B',
            title: props.title || 'Mermaid 架构图表',
          });
        }

        // 1. Flowchart
        if (diagramType === 'flowchart') {
          const nodes = props.nodes || [];
          const edges = props.edges || [];
          const mmdCode = compileFlowchartToMermaid(nodes, edges, props.direction || 'LR');

          const fallbackSvg = () => h('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', padding: '12px 0' } },
            nodes.map((n, i) =>
              h(React.Fragment, { key: n.id },
                h('div', {
                  style: {
                    padding: '8px 14px',
                    borderRadius: n.shape === 'round' ? '999px' : '8px',
                    background: 'var(--dsw-alias-bg-layer-1)',
                    border: '1px solid var(--dsw-alias-border-l4)',
                    color: 'var(--dsw-alias-label-primary)',
                    fontSize: '12px',
                    fontWeight: 500,
                  },
                }, n.label),
                i < nodes.length - 1 && h('span', { style: { color: 'var(--dsw-alias-state-business-primary,#3b82f6)', fontWeight: 700 } }, '➔')
              )
            )
          );

          return h(MermaidDiagram, {
            code: mmdCode,
            fallbackSvg,
            title: props.title || '业务流程链路图 (Flowchart)',
          });
        }

        // 2. Architecture Diagram (Mermaid DAG & Interactive Canvas)
        if (diagramType === 'architecture') {
          return h(ReactFlowArchitecture, {
            tiers: props.tiers,
            edges: props.edges,
            title: props.title || '分布式系统架构拓扑 (Architecture)',
          });
        }

        // 3. Sequence Diagram (Compiles to Mermaid sequenceDiagram with SVG Lifelines Fallback)
        if (diagramType === 'sequence') {
          const actors = props.actors || ['User 用户', 'Agent 核心', 'GenUI 运行时', 'Tool 服务端'];
          const steps = props.steps || [];
          const mmdCode = compileSequenceToMermaid(actors, steps);

          const fallbackSvg = () => {
            const svgWidth = 600;
            const actorCount = actors.length;
            const spacing = (svgWidth - 100) / Math.max(actorCount - 1, 1);
            const actorPositions = actors.map((_, i) => 50 + i * spacing);
            const totalHeight = 80 + steps.length * 48;

            return h('svg', {
              viewBox: `0 0 ${svgWidth} ${totalHeight}`,
              style: { width: '100%', height: 'auto', display: 'block', margin: '10px 0' }
            },
              h('defs', null,
                h('marker', { id: 'dgen-seq-arr', viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '6', markerHeight: '6', orient: 'auto' },
                  h('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: 'var(--dsw-alias-state-business-primary,#3b82f6)' })
                )
              ),
              actors.map((act, i) => {
                const x = actorPositions[i];
                return h('g', { key: i },
                  h('line', { x1: x, y1: 34, x2: x, y2: totalHeight - 20, stroke: 'var(--dsw-alias-border-l4)', strokeDasharray: '4 4' }),
                  h('rect', { x: x - 45, y: 6, width: 90, height: 28, rx: 6, fill: 'var(--dsw-alias-bg-layer-2)', stroke: 'var(--dsw-alias-border-l4)' }),
                  h('text', { x: x, y: 24, textAnchor: 'middle', fontSize: '11', fontWeight: '600', fill: 'var(--dsw-alias-label-primary)' }, act)
                );
              }),
              steps.map((st, i) => {
                const y = 64 + i * 46;
                const fromIdx = Math.max(0, actors.indexOf(st.from));
                const toIdx = Math.max(0, actors.indexOf(st.to));
                const x1 = actorPositions[fromIdx];
                const x2 = actorPositions[toIdx];
                const isReturn = (st.msg || '').includes('返回') || (st.msg || '').includes('响应');

                if (x1 === x2) {
                  return h('g', { key: i },
                    h('path', { d: `M ${x1} ${y} h 28 v 16 h -28`, fill: 'none', stroke: 'var(--dsw-alias-state-business-primary,#3b82f6)', markerEnd: 'url(#dgen-seq-arr)' }),
                    h('text', { x: x1 + 34, y: y + 12, fontSize: '10', fill: 'var(--dsw-alias-label-secondary)' }, st.msg)
                  );
                }

                return h('g', { key: i },
                  h('line', {
                    x1, y1: y, x2, y2: y,
                    stroke: 'var(--dsw-alias-state-business-primary,#3b82f6)',
                    strokeWidth: '1.6',
                    strokeDasharray: isReturn ? '4 3' : 'none',
                    markerEnd: 'url(#dgen-seq-arr)'
                  }),
                  h('rect', {
                    x: Math.min(x1, x2) + Math.abs(x1 - x2) / 2 - 75,
                    y: y - 16,
                    width: 150,
                    height: 18,
                    rx: 4,
                    fill: 'var(--dsw-alias-bg-layer-2)',
                    stroke: 'var(--dsw-alias-border-l4)'
                  }),
                  h('text', {
                    x: Math.min(x1, x2) + Math.abs(x1 - x2) / 2,
                    y: y - 3,
                    textAnchor: 'middle',
                    fontSize: '10',
                    fontWeight: '500',
                    fill: 'var(--dsw-alias-label-primary)'
                  }, (i + 1) + '. ' + st.msg)
                );
              })
            );
          };

          return h(MermaidDiagram, {
            code: mmdCode,
            fallbackSvg,
            title: props.title || '通信时序交互流 (Sequence Diagram)',
          });
        }

        // 4. ER Diagram (Compiles to Mermaid erDiagram)
        if (diagramType === 'er') {
          const tables = props.tables || [];
          const relations = props.relations || [];
          const mmdCode = compileErToMermaid(tables, relations);

          return h(MermaidDiagram, {
            code: mmdCode,
            title: props.title || '数据库实体关系模型 (ER Diagram)',
          });
        }

        // 5. State Machine (Compiles to Mermaid stateDiagram-v2)
        if (diagramType === 'stateMachine') {
          const states = props.states || [];
          const transitions = props.transitions || [];
          const mmdCode = compileStateToMermaid(states, transitions);

          return h(MermaidDiagram, {
            code: mmdCode,
            title: props.title || '生命周期状态机 (State Machine)',
          });
        }

        return h('div', null, '未知图表格式');
      },

      table: Object.assign(function TableCard(props) {
        const formatTableCell = (val) => {
          if (val === undefined || val === null) return '—';
          if (typeof val === 'boolean') return val ? '✓' : '✕';
          if (Array.isArray(val)) return val.map((item) => formatTableCell(item)).join('、');
          if (typeof val === 'object') {
            return String(val.label ?? val.text ?? val.title ?? val.name ?? val.value ?? JSON.stringify(val));
          }
          return String(val);
        };

        const rawInputRows = useMemo(() => {
          if (Array.isArray(props.rows)) return props.rows;
          if (Array.isArray(props.data)) return props.data;
          if (Array.isArray(props.dataSource)) return props.dataSource;
          if (Array.isArray(props.items)) return props.items;
          if (Array.isArray(props.records)) return props.records;
          if (Array.isArray(props.tableData)) return props.tableData;
          return [];
        }, [props.rows, props.data, props.dataSource, props.items, props.records, props.tableData]);

        const normalizedColumns = useMemo(() => {
          const colSpec = Array.isArray(props.columns) && props.columns.length > 0
            ? props.columns
            : (Array.isArray(props.headers) && props.headers.length > 0
              ? props.headers
              : (Array.isArray(props.cols) && props.cols.length > 0 ? props.cols : null));

          if (colSpec) {
            return colSpec.map((c, i) => {
              if (typeof c === 'string') return { key: c, label: c, index: i };
              const key = c.key || c.dataIndex || c.id || c.field || c.name || `col_${i}`;
              const label = c.label || c.title || c.header || c.name || key;
              return { key, label, width: c.width, align: c.align, index: i };
            });
          }
          if (rawInputRows.length > 0) {
            if (Array.isArray(rawInputRows[0])) {
              return rawInputRows[0].map((_, i) => ({ key: `col_${i}`, label: `列 ${i + 1}`, index: i }));
            }
            if (typeof rawInputRows[0] === 'object' && rawInputRows[0] !== null) {
              return Object.keys(rawInputRows[0]).map((k, i) => ({ key: k, label: k, index: i }));
            }
          }
          return [];
        }, [props.columns, props.headers, props.cols, rawInputRows]);

        // 将数组行 [["a", "b"]] 与对象行 [{ col1: "a" }] 统一成按 column.key 取值的对象
        const rawRows = useMemo(() => {
          return rawInputRows.map((row) => {
            if (Array.isArray(row)) {
              const obj = {};
              normalizedColumns.forEach((c, idx) => {
                obj[c.key] = row[c.index ?? idx];
              });
              return obj;
            }
            if (row && typeof row === 'object') return row;
            if (normalizedColumns.length > 0) {
              return { [normalizedColumns[0].key]: row };
            }
            return {};
          });
        }, [rawInputRows, normalizedColumns]);

        const [sortKey, setSortKey] = useState(null);
        const [sortOrder, setSortOrder] = useState('asc');

        const sortedRows = useMemo(() => {
          const list = [...rawRows];
          if (!sortKey) return list;
          return list.sort((a, b) => {
            const va = a?.[sortKey] ?? '';
            const vb = b?.[sortKey] ?? '';
            if (typeof va === 'number' && typeof vb === 'number') {
              return sortOrder === 'asc' ? va - vb : vb - va;
            }
            return sortOrder === 'asc'
              ? formatTableCell(va).localeCompare(formatTableCell(vb))
              : formatTableCell(vb).localeCompare(formatTableCell(va));
          });
        }, [rawRows, sortKey, sortOrder]);

        const handleSort = (key) => {
          const nextOrder = sortKey === key && sortOrder === 'asc' ? 'desc' : 'asc';
          setSortKey(key);
          setSortOrder(nextOrder);
        };

        const maxHeight = props.maxHeight || (rawRows.length > 8 ? '420px' : 'auto');

        return h('div', { className: 'dgen-table-wrap' },
          props.title && h('div', {
            style: {
              padding: '10px 14px',
              borderBottom: '1px solid var(--dsw-alias-border-l4)',
              background: 'color-mix(in srgb, var(--dsw-alias-bg-layer-1) 50%, transparent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px'
            }
          },
            h('span', { style: { fontWeight: 650, fontSize: '13px', color: 'var(--dsw-alias-label-primary)' } }, props.title),
            h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)', flexShrink: 0 } }, `共 ${rawRows.length} 条记录`)
          ),
          h('div', { className: 'dgen-table-scroll', style: { maxHeight } },
            h('table', { className: 'dgen-table' },
              normalizedColumns.length > 0 && h('thead', null,
                h('tr', null,
                  normalizedColumns.map((c) =>
                    h('th', {
                      key: c.key,
                      style: {
                        textAlign: c.align || 'left',
                        width: c.width
                      },
                      onClick: () => handleSort(c.key),
                      title: '点击切换升序/降序'
                    },
                      c.label,
                      sortKey === c.key ? (sortOrder === 'asc' ? ' ▲' : ' ▼') : ''
                    )
                  )
                )
              ),
              h('tbody', null,
                sortedRows.length > 0 ? (
                  sortedRows.map((r, ri) =>
                    h('tr', { key: ri },
                      normalizedColumns.map((c) =>
                        h('td', {
                          key: c.key,
                          style: {
                            textAlign: c.align || 'left'
                          }
                        },
                          renderSimpleInline(formatTableCell(r?.[c.key]))
                        )
                      )
                    )
                  )
                ) : (
                  h('tr', null,
                    h('td', {
                      colSpan: Math.max(normalizedColumns.length, 1),
                      style: { textAlign: 'center', padding: '36px 14px', color: 'var(--dsw-alias-label-tertiary)', fontSize: '12px' }
                    },
                      h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' } },
                        h('span', { style: { fontSize: '24px' } }, '📄'),
                        h('span', null, props.emptyText || '暂无数据行记录')
                      )
                    )
                  )
                )
              )
            )
          ),
          sortedRows.length > 0 && h('div', { className: 'dgen-table-footer' },
            h('span', null, sortKey ? `按 ${sortKey} (${sortOrder === 'asc' ? '升序' : '降序'}) 排序` : '默认顺序'),
            h('span', null, `显示 1-${sortedRows.length} 条，共 ${rawRows.length} 条`)
          )
        );
      }, { __isReactComponent: true }),

      form: Object.assign(function FormCard(props) {
        const context = props.context;
        const fields = props.fields || [];
        const [formData, setFormData] = useState({});

        const handleChange = (name, value) => {
          setFormData((prev) => ({ ...prev, [name]: value }));
        };

        const handleSubmit = (e) => {
          e.preventDefault();
          context.dispatchEvent(props.submitAction || 'submit', formData, 'action');
        };

        return h('form', { className: 'dgen-business-card dgen-form', onSubmit: handleSubmit },
          props.title && h('h3', { className: 'dgen-node-title' }, props.title),
          props.description && h('p', { className: 'dgen-node-desc', style: { margin: '0 0 8px' } }, props.description),
          fields.map((f) => {
            return h('div', { key: f.name, className: 'dgen-form-group' },
              h('label', { className: 'dgen-form-label', style: { display: 'flex', alignItems: 'center', gap: '4px' } },
                f.label || f.name,
                f.required && h('span', { style: { color: 'var(--dsw-alias-status-danger,#ef4444)' } }, '*')
              ),
              f.type === 'select'
                ? h('select', {
                    className: 'dgen-form-input',
                    value: formData[f.name] || '',
                    onChange: (e) => handleChange(f.name, e.target.value),
                  },
                  (f.options || []).map((opt) => h('option', { key: opt.value, value: opt.value }, opt.label))
                )
                : f.type === 'radio'
                ? h('div', { style: { display: 'flex', gap: '14px', marginTop: '4px', flexWrap: 'wrap' } },
                    (f.options || []).map((opt) =>
                      h('label', { key: opt.value, style: { fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' } },
                        h('input', {
                          type: 'radio',
                          name: f.name,
                          value: opt.value,
                          checked: formData[f.name] === opt.value,
                          onChange: () => handleChange(f.name, opt.value),
                        }),
                        opt.label
                      )
                    )
                  )
                : h('input', {
                    type: f.type === 'number' ? 'number' : (f.type === 'password' ? 'password' : 'text'),
                    className: 'dgen-form-input',
                    placeholder: f.placeholder || '',
                    value: formData[f.name] || '',
                    onChange: (e) => handleChange(f.name, e.target.value),
                  }),
              f.error && h('div', { className: 'dgen-form-error' }, '⚠ ' + f.error)
            );
          }),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', marginTop: '8px' } },
            h('button', {
              type: 'submit',
              className: 'dgen-btn-primary',
            }, props.submitText || '提交保存'),
            props.resetText && h('button', {
              type: 'button',
              className: 'dgen-btn-secondary',
              onClick: () => setFormData({})
            }, props.resetText)
          )
        );
      }, { __isReactComponent: true }),

      comparison(props, context) {
        return h(ComparisonCard, {
          options: props.options || [],
          criteria: props.criteria || [],
          recommendedOptionId: props.recommendedOptionId,
          recommendationReason: props.recommendationReason,
          onSelect: (chosen) => {
            context.dispatchEvent('choose_option', { optionId: chosen.id, label: chosen.label || chosen.name }, 'agent');
          }
        });
      },

      taskPlan(props, context) {
        const items = props.items || props.steps || [];
        const completedCount = items.filter((i) => i.status === 'completed').length;
        const percent = Math.round((completedCount / (items.length || 1)) * 100);

        return h('div', { className: 'dgen-task-card' },
          h('div', { className: 'dgen-node-card-head' },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
              h('h3', { className: 'dgen-node-title' }, props.title || 'Agent 任务执行进展'),
              props.subtitle && h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, props.subtitle)
            ),
            h('span', { className: 'dgen-version-badge' }, `${percent}% 完成 (${completedCount}/${items.length})`)
          ),
          h('div', { style: { width: '100%', height: '5px', background: 'color-mix(in srgb, var(--dsw-alias-border-l4) 50%, transparent)', borderRadius: '3px', overflow: 'hidden' } },
            h('div', { style: { width: `${percent}%`, height: '100%', background: '#38a169', transition: 'width .2s ease' } })
          ),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' } },
            items.map((it) =>
              h('div', {
                key: it.id,
                className: 'dgen-task-item',
                style: { cursor: 'pointer' },
                onClick: () => context.dispatchEvent('task_inspect', { stepId: it.id, status: it.status, label: it.label }, 'local'),
              },
                h('span', { className: `dgen-task-dot dgen-task-${it.status || 'pending'}` }),
                h('div', { style: { display: 'flex', flexDirection: 'column', flex: 1, gap: '2px' } },
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                    h('span', { style: { fontSize: '12px', fontWeight: 650, color: 'var(--dsw-alias-label-primary)' } }, it.label || it.title),
                    it.duration && h('span', { className: 'dgen-task-duration' }, it.duration)
                  ),
                  (it.details || it.description) && h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.4 } }, it.details || it.description)
                ),
                h('span', { style: { fontSize: '11px', textTransform: 'capitalize', fontWeight: 600, color: it.status === 'completed' ? '#38a169' : (it.status === 'running' ? 'var(--dsw-alias-state-business-primary,#3b82f6)' : (it.status === 'failed' ? '#e53e3e' : 'var(--dsw-alias-label-secondary)')) } },
                  it.status === 'completed' ? '✓ 完成' : (it.status === 'running' ? '● 进行中' : (it.status === 'failed' ? '✕ 失败' : '○ 待就绪'))
                )
              )
            )
          )
        );
      },

      callout(props) {
        const tone = ['success', 'warning', 'danger'].includes(props.tone) ? ` dgen-callout-${props.tone}` : '';
        return h('div', { className: `dgen-callout${tone}` },
          props.title && h('strong', { style: { display: 'block', marginBottom: '2px' } }, props.title),
          h('span', null, props.message || props.content || '')
        );
      },

      text(props) {
        return h('div', { style: { fontSize: '13px', lineHeight: '1.6', color: 'var(--dsw-alias-label-primary)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }, renderSimpleInline(props.content || props.text || ''));
      },

      // --- Dimension 1: Basic Display Components ---
      markdown(props) {
        return h(MarkdownRenderer, props);
      },

      list(props) {
        const items = props.items || [];
        return h('div', { className: 'dgen-list-block' },
          props.title && h('h3', { className: 'dgen-node-title', style: { marginBottom: '8px' } }, props.title),
          h('ul', { style: { listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' } },
            items.map((it, idx) => {
              const text = typeof it === 'string' ? it : it.text || it.label;
              const icon = typeof it === 'object' ? it.icon : '•';
              const badge = typeof it === 'object' ? it.badge : null;
              return h('li', {
                key: idx,
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 10px',
                  borderRadius: '6px',
                  background: 'var(--dsw-alias-bg-layer-1)',
                  border: '1px solid var(--dsw-alias-border-l4)',
                  fontSize: '12px'
                }
              },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                  h('span', { style: { color: 'var(--dsw-alias-state-business-primary,#3b82f6)' } }, icon || '•'),
                  h('span', null, text)
                ),
                badge && h('span', { className: 'dgen-version-badge' }, badge)
              );
            })
          )
        );
      },

      badge(props) {
        const toneColors = {
          success: '#38a169',
          warning: '#d69e2e',
          danger: '#e53e3e',
          info: 'var(--dsw-alias-state-business-primary,#3b82f6)'
        };
        const color = toneColors[props.tone] || toneColors.info;
        return h('span', {
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 9px',
            borderRadius: '999px',
            fontSize: '11px',
            fontWeight: 600,
            background: 'color-mix(in srgb, ' + color + ' 12%, transparent)',
            color: color,
            border: '1px solid color-mix(in srgb, ' + color + ' 25%, transparent)'
          }
        }, props.icon && h('span', null, props.icon), props.label || props.text || '状态标签');
      },

      accordion(props, context) {
        return h(AccordionComponent, { ...props, context });
      },

      // --- Dimension 2: Layout Containers ---
      grid(props, context) {
        const cols = props.columns || 2;
        return h('div', {
          style: {
            display: 'grid',
            gridTemplateColumns: 'repeat(' + cols + ', minmax(0, 1fr))',
            gap: props.gap || '12px',
            width: '100%'
          }
        },
          (props.children || []).map((child, idx) =>
            h(RenderGenuiNode, { key: child.id || idx, node: child, context })
          )
        );
      },

      stack(props, context) {
        const noDiv = props.divider === false || props.noDivider === true;
        return h('div', {
          className: noDiv ? 'dgen-layout-stack-nodiv' : '',
          style: {
            display: 'flex',
            flexDirection: props.direction === 'horizontal' ? 'row' : 'column',
            gap: props.gap || '12px',
            alignItems: props.align || 'stretch',
            justifyContent: props.justify || 'flex-start',
            width: '100%'
          }
        },
          (props.children || []).map((child, idx) =>
            h(RenderGenuiNode, { key: child.id || idx, node: child, context })
          )
        );
      },

      split(props, context) {
        const ratio = props.ratio || '1fr 1fr';
        return h('div', {
          style: {
            display: 'grid',
            gridTemplateColumns: ratio,
            gap: props.gap || '12px',
            width: '100%'
          }
        },
          (props.children || []).map((child, idx) =>
            h(RenderGenuiNode, { key: child.id || idx, node: child, context })
          )
        );
      },

      container(props, context) {
        return h('div', {
          style: {
            padding: props.padding || '12px',
            borderRadius: '8px',
            background: props.bordered ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
            border: props.bordered ? '1px solid var(--dsw-alias-border-l4)' : 'none',
            width: '100%'
          }
        },
          (props.children || []).map((child, idx) =>
            h(RenderGenuiNode, { key: child.id || idx, node: child, context })
          )
        );
      },

      // --- Dimension 3: Interactive Controls ---
      button(props, context) {
        const handleClick = () => {
          context.dispatchEvent?.(props.action || 'button_click', { buttonId: props.id, label: props.label });
        };
        return h('button', {
          type: 'button',
          className: props.variant === 'primary' ? 'dgen-btn-primary' : 'dgen-btn-xs',
          disabled: props.disabled,
          onClick: handleClick,
          style: props.style
        }, props.icon && h('span', { style: { marginRight: '4px' } }, props.icon), props.label || '操作按钮');
      },

      input(props, context) {
        return h(InputControl, { ...props, context });
      },

      select(props, context) {
        return h(SelectControl, { ...props, context });
      },

      switch(props, context) {
        return h(SwitchControl, { ...props, context });
      },

      slider(props, context) {
        return h(SliderControl, { ...props, context });
      },

      datePicker(props, context) {
        return h(DatePickerControl, { ...props, context });
      },

      // --- Dimension 6: Developer UI ---
      diffViewer(props) {
        return h(DiffViewer, props);
      },
      diff(props) {
        return h(DiffViewer, props);
      },

      jsonViewer(props) {
        return h(JsonViewer, props);
      },

      treeView(props) {
        return h(TreeView, props);
      },

      terminal(props) {
        return h(TerminalViewer, props);
      },

      // --- Dimension 7: Multimedia Components ---
      image(props) {
        return h(SafeImage, props);
      },

      imageGallery(props) {
        return h(ImageGallery, props);
      },

      audio(props) {
        return h(AudioPlayer, props);
      },

      video(props) {
        return h(VideoPlayer, props);
      },

      approval(props, context) {
        return h(ApprovalCard, { ...props, context });
      },

      timeline(props, context) {
        return h(TimelineCard, { ...props, context });
      },

      checklist(props, context) {
        return h(ChecklistCard, { ...props, context });
      },

      choice(props, context) {
        return h(ChoiceCard, { ...props, context });
      },

      canvas(props, context) {
        return h(GenuiCanvasWidget, { ...props, context });
      },

      html(props, context) {
        return h(GenuiCanvasWidget, { ...props, context });
      },

      widget(props, context) {
        return h(GenuiCanvasWidget, { ...props, context });
      },

    };

    /** Render Single Node with Fallback */
    function RenderGenuiNode({ node, context }) {
      if (!node) return null;
      const renderer = Renderers[node.type];
      if (!renderer) {
        return h('div', { className: 'dgen-fallback-box' },
          h('strong', null, `未知组件 [${node.type || 'unknown'}] 降级展示`),
          h('div', { style: { marginTop: '4px', opacity: 0.8, fontSize: '11px' } }, JSON.stringify(node.props || {}))
        );
      }

      return h(ComponentErrorBoundary, null,
        h(SafeRendererHost, { renderer, node, context })
      );
    }

    /**
     * Component: GenuiCardTree
     * Recursively renders full DSL node tree with layout container.
     */
    function GenuiCardTree({ dsl, onEvent, suppressTitle }) {
      if (!dsl || !Array.isArray(dsl.children)) {
        return h('div', { style: { padding: '12px', color: 'var(--dsw-alias-label-tertiary)', fontSize: '12px' } }, '无有效子组件');
      }
      const layoutType = dsl.layout?.type || 'stack';
      const layoutClass = layoutType === 'grid' ? 'dgen-layout-grid' : (layoutType === 'row' ? 'dgen-layout-row' : 'dgen-layout-stack');
      const firstChildHasSameTitle = dsl.children.length === 1 && (dsl.children[0]?.props?.title === dsl.title || dsl.children[0]?.props?.header === dsl.title);
      const suppressedMatchesTitle = Boolean(suppressTitle && dsl.title && String(suppressTitle).trim() === String(dsl.title).trim());
      const shouldShowDslTitle = Boolean(dsl.title && !firstChildHasSameTitle && !suppressedMatchesTitle);

      // Smart Auto-Grouping: Group consecutive metric nodes into a responsive KPI grid
      const renderedItems = useMemo(() => {
        const items = [];
        let metricGroup = [];

        const flushMetrics = () => {
          if (metricGroup.length > 0) {
            const mgId = 'mg_' + metricGroup[0].id;
            const count = metricGroup.length;
            const colCount = Math.min(count, 4);
            const minCol = count === 1 ? '180px' : (colCount >= 3 ? '140px' : '170px');
            const maxCol = count === 1 ? '260px' : '1fr';
            items.push(h('div', {
              key: mgId,
              className: 'dgen-metric-kpi-grid',
              style: {
                display: 'grid',
                gridTemplateColumns: `repeat(auto-fit, minmax(${minCol}, ${maxCol}))`,
                gap: '10px',
                width: '100%'
              }
            },
              metricGroup.map((m) =>
                h(RenderGenuiNode, {
                  key: m.id,
                  node: m,
                  context: { uiId: dsl.id, isTile: true, onEvent: onEvent || (() => {}) }
                })
              )
            ));
            metricGroup = [];
          }
        };

        dsl.children.forEach((child) => {
          if (child && child.type === 'metric') {
            metricGroup.push(child);
          } else {
            flushMetrics();
            items.push(h(RenderGenuiNode, {
              key: child.id,
              node: child,
              context: { uiId: dsl.id, onEvent: onEvent || (() => {}) }
            }));
          }
        });
        flushMetrics();
        return items;
      }, [dsl.children, dsl.id, layoutType, onEvent]);

      return h('div', { className: `dgen-canvas-inner ${layoutClass}`, style: { width: '100%' } },
        shouldShowDslTitle && h('div', {
          style: {
            fontSize: '15px',
            fontWeight: 700,
            color: 'var(--dsw-alias-label-primary)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }
        },
          h('span', null, dsl.title)
        ),
        renderedItems
      );
    }

    /**
     * Component: GenuiSkeletonCard (Clean, Headerless Skeleton Screen)
     */
    function GenuiSkeletonCard({ rawCode }) {
      let tempTitle = '';
      try {
        const match = (rawCode || '').match(/"title"\s*:\s*"([^"]+)"/);
        if (match && match[1]) tempTitle = match[1];
      } catch (_) {}

      return h('div', {
        className: 'dgen-skeleton-card',
        style: {
          margin: '10px 0',
          width: '100%',
          padding: '16px',
          borderRadius: '10px',
          background: 'var(--dsw-alias-bg-layer-2, #ffffff)',
          border: '1px solid var(--dsw-alias-border-l4, #e2e8f0)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          boxSizing: 'border-box'
        }
      },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
          h('span', { className: 'dgen-skeleton-dot' }),
          h('div', { className: 'dgen-skeleton-box', style: { width: tempTitle ? '140px' : '100px', height: '14px' } }),
          tempTitle && h('span', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } }, tempTitle)
        ),
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
          h('div', { className: 'dgen-skeleton-box', style: { width: '100%', height: '32px' } }),
          h('div', { className: 'dgen-skeleton-box', style: { width: '100%', height: '32px' } }),
          h('div', { className: 'dgen-skeleton-box', style: { width: '100%', height: '32px' } })
        )
      );
    }

    /**
     * Helper: Detect Conversation Retry Attempts from DOM History
     * Checks if this block follows a previously dispatched retry prompt.
     */
    function detectConversationRetryAttempt(hostEl) {
      if (!hostEl || typeof document === 'undefined') return 0;
      try {
        const attrCount = hostEl.getAttribute('data-dgen-retry-count');
        if (attrCount !== null && attrCount !== undefined) {
          return parseInt(attrCount, 10) || 0;
        }

        const allRetries = document.querySelectorAll('[data-dgen-retry-marker="true"]');
        let count = 0;
        allRetries.forEach((el) => {
          if (el.compareDocumentPosition(hostEl) & Node.DOCUMENT_POSITION_FOLLOWING) {
            count++;
          }
        });
        if (count > 0) return Math.min(count, 3);

        const messages = document.querySelectorAll('[data-role="user"], .user-message, [class*="userMessage"], [data-message-author="user"]');
        let promptCount = 0;
        messages.forEach((msg) => {
          if ((msg.compareDocumentPosition(hostEl) & Node.DOCUMENT_POSITION_FOLLOWING) &&
              msg.textContent && msg.textContent.includes('GenUI 模型输入校验失败')) {
            promptCount++;
          }
        });
        if (promptCount > 0) return Math.min(promptCount, 3);
      } catch (_) {}
      return 0;
    }

    /**
     * Formats a structured model repair prompt for invalid GenUI DSL
     */
    function buildModelRepairPrompt({ error, errorType, path, repairs, attempt, rawCode }) {
      const nextAttempt = attempt + 1;
      const lines = [
        `【GenUI 模型输入校验失败 - 请求重新生成 (第 ${nextAttempt} 次/共 3 次)】`,
        `你刚才输出的 \`\`\`agent-genui\`\`\` 可视化组件数据未能通过系统的协议与输入校验，无法正常解析渲染：`,
        `- 错误类型：${errorType || 'DATA_PARSE_ERROR'}`,
        `- 错误详情：${error || 'JSON 数据无法解析或结构不符合协议规范'}`,
      ];
      if (path) {
        lines.push(`- 错误定位：${path}`);
      }
      if (repairs && repairs.length > 0) {
        lines.push(`- 自动自愈项：${repairs.join('；')}`);
      }
      lines.push(
        ``,
        `【格式规范与修复要求】：`,
        `1. 必须输出完整闭合、可被 JSON.parse 解析的合法 JSON，严格包裹在 \`\`\`agent-genui 代码块中；`,
        `2. 严禁出现未闭合大括号、多余的末尾逗号（如 {"a": 1,}）、单引号或未转义双引号；`,
        `3. 顶层根对象必须完整包含 "protocol": "agent-genui", "version": "1.0", "id", "layout", "children"；`,
        `4. children 数组中每个组件节点必须具备有效 id、合法 type 以及符合组件规范的 props 配置；`,
        `5. 这是第 ${nextAttempt} 次重试（最多重试 3 次）。请针对上述报错精准修复，直接重新输出修正后的完整 \`\`\`agent-genui 代码块。`
      );
      return lines.join('\n');
    }

    /**
     * Injects repair prompt into DSH Composer and triggers submit
     */
    function dispatchModelRetryPrompt(promptText, hostEl, nextAttempt) {
      if (typeof document === 'undefined') return false;

      const candidates = [
        document.querySelector('[data-composer-input="true"]'),
        document.querySelector('[data-composer-input]'),
        document.querySelector('[data-composer-card] [contenteditable="true"]'),
        document.querySelector('[data-composer-card] textarea:not([readonly])'),
        document.querySelector('div[role="textbox"][contenteditable="true"]'),
        document.querySelector('[contenteditable="true"][role="textbox"]'),
      ].filter(Boolean);

      const target = candidates[0];
      if (!target) {
        try {
          if (navigator.clipboard) navigator.clipboard.writeText(promptText);
        } catch (_) {}
        return false;
      }

      if (hostEl) {
        hostEl.setAttribute('data-dgen-retry-count', String(nextAttempt));
        hostEl.setAttribute('data-dgen-retry-marker', 'true');
      }

      target.focus();

      let inserted = false;
      try {
        inserted = document.execCommand('insertText', false, promptText);
      } catch (_) {}

      if (!inserted) {
        if (target.isContentEditable || target.getAttribute('contenteditable') === 'true') {
          try {
            const evt = new InputEvent('beforeinput', {
              bubbles: true,
              cancelable: true,
              inputType: 'insertText',
              data: promptText,
            });
            target.dispatchEvent(evt);
            inserted = true;
          } catch (_) {}
          if (!inserted) {
            target.textContent = promptText;
            target.dispatchEvent(new Event('input', { bubbles: true }));
          }
        } else if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) {
          const prev = target.value || '';
          const start = target.selectionStart ?? prev.length;
          const end = target.selectionEnd ?? prev.length;
          target.value = prev.slice(0, start) + promptText + prev.slice(end);
          target.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: promptText }));
          target.dispatchEvent(new Event('change', { bubbles: true }));
          inserted = true;
        }
      }

      setTimeout(() => {
        const composerRoot = target.closest('[data-composer-card]') || document;
        const sendBtn = composerRoot.querySelector(
          '[data-composer-send="true"], button[aria-label*="发送"], button[aria-label*="Send"], button[title*="发送"], button[title*="Send"]'
        );

        if (sendBtn && !sendBtn.disabled) {
          sendBtn.click();
        } else {
          target.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13,
            bubbles: true,
            cancelable: true,
          }));
        }
      }, 120);

      return true;
    }

    /**
     * Component: ModelRetryCard (Interactive Model Repair & Bounded Retry)
     * Handles model input validation failures with deterministic diagnostics and bounded retry.
     */
    function ModelRetryCard({ rawCode, parseError, errorType, errorPath, repairs, hostPre, config, onOpenInPlayground }) {
      const maxRetries = Math.min(Math.max(Number(config?.maxRepairAttempts) || 3, 1), 5);
      const delayMs = typeof config?.autoRetryDelayMs === 'number' ? config.autoRetryDelayMs : 1500;
      const initialCountdown = Math.max(1, Math.ceil(delayMs / 1000));
      const autoDisabled = config?.modelRetryEnabled === false || config?.autoTriggerModelRetry === false || delayMs <= 0;

      const [attempt, setAttempt] = useState(() => detectConversationRetryAttempt(hostPre));
      const [isRetrying, setIsRetrying] = useState(false);
      const [countdown, setCountdown] = useState(initialCountdown);
      const [autoRetryPaused, setAutoRetryPaused] = useState(autoDisabled);
      const [showRaw, setShowRaw] = useState(false);
      const [copied, setCopied] = useState(false);
      const [dispatchError, setDispatchError] = useState('');

      const isExhausted = attempt >= maxRetries;

      const handleTriggerRetry = useCallback(() => {
        if (isRetrying || attempt >= maxRetries) return;
        setDispatchError('');
        const nextAttempt = attempt + 1;

        const prompt = buildModelRepairPrompt({
          error: parseError,
          errorType,
          path: errorPath,
          repairs,
          attempt,
          rawCode,
        });

        const success = dispatchModelRetryPrompt(prompt, hostPre, nextAttempt);
        if (success) {
          setAttempt(nextAttempt);
          setIsRetrying(true);
        } else {
          setAutoRetryPaused(true);
          setDispatchError('未找到聊天输入框，已将修复指令复制至剪贴板，请手动粘贴发送。');
          try {
            navigator.clipboard?.writeText(prompt);
          } catch (_) {}
        }
      }, [isRetrying, attempt, maxRetries, parseError, errorType, errorPath, repairs, rawCode, hostPre]);

      // Auto retry countdown timer
      useEffect(() => {
        if (isExhausted || isRetrying || autoRetryPaused) return;

        if (countdown > 0) {
          const timer = setTimeout(() => {
            setCountdown((c) => c - 1);
          }, 1000);
          return () => clearTimeout(timer);
        } else if (countdown === 0) {
          handleTriggerRetry();
        }
      }, [countdown, isExhausted, isRetrying, autoRetryPaused, handleTriggerRetry]);

      const handleCopyPrompt = () => {
        const prompt = buildModelRepairPrompt({
          error: parseError,
          errorType,
          path: errorPath,
          repairs,
          attempt,
          rawCode,
        });
        if (navigator.clipboard) {
          navigator.clipboard.writeText(prompt).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          });
        }
      };

      const handleResetAndRetry = () => {
        setAttempt(0);
        setIsRetrying(false);
        setAutoRetryPaused(autoDisabled);
        setCountdown(initialCountdown);
        setDispatchError('');
        if (hostPre) {
          hostPre.removeAttribute('data-dgen-retry-count');
          hostPre.removeAttribute('data-dgen-retry-marker');
        }
      };

      return h('div', {
        className: `dgen-chat-retry-wrap ${isExhausted ? 'dgen-retry-exhausted' : ''}`,
        style: {
          margin: '8px 0',
          width: '100%',
          boxSizing: 'border-box'
        }
      },
        // Header
        h('div', { className: 'dgen-retry-head' },
          h('div', { className: 'dgen-retry-title-row' },
            h('span', { style: { fontSize: '16px' } }, isExhausted ? '❌' : '⚠️'),
            h('h4', { className: 'dgen-retry-title' },
              isExhausted ? '模型输入校验失败（已达最大重试上限）' : '模型输入数据校验未通过'
            )
          ),
          h('span', {
            className: `dgen-retry-badge ${isExhausted ? 'dgen-retry-badge-exhausted' : ''}`
          },
            isExhausted ? `重试熔断 (${maxRetries}/${maxRetries})` : `重试进度: ${attempt + 1} / ${maxRetries} 次`
          )
        ),

        // Error message box
        h('div', { className: 'dgen-retry-error-box' },
          h('div', { className: 'dgen-retry-error-text' },
            `解析异常: ${parseError || 'DSL 数据格式不满足 agent-genui 协议规范'}`
          ),
          errorPath && h('div', { className: 'dgen-retry-error-meta' },
            `问题路径: ${errorPath}`
          ),
          repairs && repairs.length > 0 && h('div', { className: 'dgen-retry-error-meta', style: { marginTop: '2px' } },
            `自愈处理: ${repairs.join('；')}`
          ),
          dispatchError && h('div', { className: 'dgen-retry-error-meta', style: { marginTop: '4px', color: '#d97706' } },
            dispatchError
          )
        ),

        // Retrying status indicator
        isRetrying && h('div', { className: 'dgen-retry-status-row' },
          h('div', { className: 'dgen-skeleton-dot' }),
          h('span', null, `已向模型发送修复指令，等待模型重新输出合规数据 (第 ${attempt}/${maxRetries} 次)...`)
        ),

        // Auto retry countdown & progress bar
        !isExhausted && !isRetrying && !autoRetryPaused && countdown > 0 && h('div', null,
          h('div', { className: 'dgen-retry-status-row' },
            h('span', null, `🤖 即将在 ${countdown} 秒后自动请求模型重新生成 (第 ${attempt + 1}/${maxRetries} 次)...`)
          ),
          h('div', { className: 'dgen-retry-progress-bar' },
            h('div', {
              className: 'dgen-retry-progress-inner',
              style: { width: `${(countdown / initialCountdown) * 100}%` }
            })
          )
        ),

        // Explanations for exhausted state
        isExhausted && h('p', {
          style: {
            fontSize: '12px',
            color: 'var(--dsw-alias-label-secondary)',
            margin: '0 0 12px',
            lineHeight: 1.5
          }
        },
          `已连续 ${maxRetries} 次尝试让模型重试修复该输入数据，但模型生成的内容仍未能通过协议校验。为避免死循环消耗 Token，已终止自动重试。您可以展开查看原始数据排查问题，或手动重置后重新发起。`
        ),

        // Action Buttons Row
        h('div', { className: 'dgen-retry-actions' },
          !isExhausted && !isRetrying && h('button', {
            type: 'button',
            className: 'dgen-retry-btn-primary',
            onClick: handleTriggerRetry,
            title: `立即向模型发送重试提示词 (${maxRetries - attempt} 次机会剩余)`
          },
            '🚀 立即让模型重试',
            h('span', { style: { opacity: 0.85, fontSize: '11px' } }, `(${maxRetries - attempt}次剩余)`)
          ),

          !isExhausted && !isRetrying && !autoRetryPaused && countdown > 0 && h('button', {
            type: 'button',
            className: 'dgen-retry-btn-secondary',
            onClick: () => setAutoRetryPaused(true),
            title: '暂停自动重试倒计时'
          },
            '⏸️ 暂停自动重试'
          ),

          isExhausted && h('button', {
            type: 'button',
            className: 'dgen-retry-btn-primary',
            onClick: handleResetAndRetry,
            title: '重置重试计数并重新发起'
          },
            '🔄 重置并重新发起'
          ),

          h('button', {
            type: 'button',
            className: 'dgen-retry-btn-secondary',
            onClick: handleCopyPrompt,
            title: '复制发送给模型的修复提示词'
          },
            copied ? '✅ 已复制修复指令' : '📋 复制修复指令'
          ),

          h('button', {
            type: 'button',
            className: 'dgen-retry-btn-secondary',
            onClick: () => setShowRaw(!showRaw),
            title: '查看模型输出的原始 DSL 代码'
          },
            showRaw ? '🔼 收起原始数据' : '💻 查看原始数据'
          )
        ),

        // Collapsible raw code view
        showRaw && h('div', { className: 'dgen-retry-raw-box' },
          h('pre', { style: { margin: 0, font: 'inherit', whiteSpace: 'pre-wrap' } }, rawCode)
        )
      );
    }

    /**
     * Component: ChatGenuiCard (Native In-Flow Card via DSH markdown.fence slot)
     */
    function ChatGenuiCard({ rawCode, hostPre, isSettled, sessionId, onOpenInPlayground }) {
      const [runtimeConfig, setRuntimeConfig] = useState(() => loadRuntimeConfig());
      const [pinned, setPinned] = useState(false);

      useEffect(() => {
        const refreshConfig = () => setRuntimeConfig(loadRuntimeConfig());
        window.addEventListener('dsh-genui-config-updated', refreshConfig);
        window.addEventListener('storage', refreshConfig);
        return () => {
          window.removeEventListener('dsh-genui-config-updated', refreshConfig);
          window.removeEventListener('storage', refreshConfig);
        };
      }, []);

      const parsed = useMemo(() => {
        return validateModelInput(rawCode, runtimeConfig);
      }, [rawCode, runtimeConfig]);

      const dsl = parsed.dsl;
      const isStreaming = !parsed.valid && !isSettled;

      if (isStreaming) {
        return h(GenuiSkeletonCard, { rawCode });
      }

      if (!parsed.valid || !dsl) {
        if (runtimeConfig.modelRetryEnabled === false) {
          return h('div', { className: 'dgen-fallback-box', style: { margin: '8px 0' } },
            h('strong', null, '⚠️ GenUI 数据校验未通过'),
            h('p', { style: { margin: '4px 0 0', fontSize: '12px' } }, parsed.error || 'DSL 格式不满足 agent-genui 协议规范')
          );
        }
        return h(ModelRetryCard, {
          rawCode,
          parseError: parsed.error,
          errorType: parsed.errorType,
          errorPath: parsed.path,
          repairs: parsed.repairs,
          hostPre,
          config: runtimeConfig,
          onOpenInPlayground,
        });
      }

      const handlePinToBoard = async () => {
        try {
          const sid = sessionId || (typeof window !== 'undefined' ? (window.__DSH_ACTIVE_SESSION_ID__ || 'default') : 'default');
          const res = await callBoardApi('board.upsert', {
            sessionId: sid,
            tabId: dsl.id || `pinned_${Date.now()}`,
            title: dsl.title || '固定卡片',
            icon: '📌',
            dsl,
          });
          if (res && res.ok !== false) {
            setPinned(true);
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('dsh-genui:board-updated', { detail: { sessionId: sid } }));
            }
            openLiveBoardPanel(sid);
          }
        } catch (_) {}
      };

      const isPureCanvasCard = Array.isArray(dsl.children) && dsl.children.length === 1 && ['canvas', 'html', 'widget'].includes(dsl.children[0]?.type);

      return h('div', { className: 'dgen-chat-direct-wrap' + (isPureCanvasCard ? ' dgen-chat-canvas-wrap' : '') },
        h('button', {
          type: 'button',
          className: 'dgen-chat-pin-btn' + (pinned ? ' pinned' : ''),
          onClick: handlePinToBoard,
          title: '固定到右侧实时面板',
        }, pinned ? '✓ 已固定' : '固定到面板'),
        h(ComponentErrorBoundary, null,
          h(GenuiCardTree, { dsl })
        )
      );
    }

    /**
     * Native DSH Markdown Fence Layer (`conversation.chat.markdown.fence`)
     * Replaces global DOM MutationObserver hijacking inside ChatView.
     */
    function GenuiFenceLayer({ lang, code, streaming, sessionId, children }) {
      useEffect(() => {
        ensureGlobalStyles();
      }, []);

      const runtimeCfg = loadRuntimeConfig();
      if (runtimeCfg.chatInPlaceEnabled === false) {
        return children || null;
      }

      const normalizedLang = String(lang || '').toLowerCase();
      const rawCode = String(code || '');

      if (normalizedLang === 'genui-html' || normalizedLang === 'agent-genui-html') {
        if (streaming) {
          return h(GenuiSkeletonCard, { rawCode });
        }
        const handlePinHtmlToBoard = async () => {
          try {
            const sid = sessionId || (typeof window !== 'undefined' ? (window.__DSH_ACTIVE_SESSION_ID__ || 'default') : 'default');
            const canvasDsl = {
              protocol: 'agent-genui',
              version: '1.0',
              id: `canvas_${Date.now()}`,
              title: '交互画布',
              layout: { type: 'stack' },
              children: [{ id: 'canvas-1', type: 'canvas', props: { html: rawCode } }],
            };
            const res = await callBoardApi('board.upsert', {
              sessionId: sid,
              tabId: canvasDsl.id,
              title: canvasDsl.title,
              icon: '🎨',
              dsl: canvasDsl,
            });
            if (res && res.ok !== false) {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('dsh-genui:board-updated', { detail: { sessionId: sid } }));
              }
              openLiveBoardPanel(sid);
            }
          } catch (_) {}
        };
        return h('div', { className: 'dgen-chat-direct-wrap dgen-chat-canvas-wrap' },
          h('button', {
            type: 'button',
            className: 'dgen-chat-pin-btn',
            onClick: handlePinHtmlToBoard,
            title: '固定到右侧实时面板',
          }, '固定到面板'),
          h(ComponentErrorBoundary, null,
            h(GenuiCanvasWidget, { html: rawCode })
          )
        );
      }

      if (normalizedLang === 'json') {
        if (!rawCode.includes('agent-genui')) {
          return children || null;
        }
        if (!streaming) {
          const check = validateModelInput(rawCode, runtimeCfg);
          if (!check.valid || check.dsl?.protocol !== 'agent-genui') {
            return children || null;
          }
        }
      }

      return h(ChatGenuiCard, {
        rawCode,
        isSettled: !streaming,
        sessionId,
      });
    }

    /**
     * Native DSH Tool Call Row (`tool.call.toolview`) for GenUI Live Board & Validator tools.
     */
    const GENUI_TOOL_LABELS = {
      genui_board_upsert: '更新实时面板',
      genui_board_remove: '移除面板页签',
      genui_board_get: '读取实时面板',
      genui_validate: '校验 GenUI 协议',
    };

    function parseToolBlockJson(raw) {
      if (typeof raw !== 'string' || !raw.trim()) return null;
      try {
        return JSON.parse(raw);
      } catch (_) {
        return null;
      }
    }

    const _autoOpenedCalls = new Set();

    function openLiveBoardPanel(targetSessionId) {
      if (!_sidebarRight) return false;
      try {
        const sid = targetSessionId || (typeof window !== 'undefined' ? window.__DSH_ACTIVE_SESSION_ID__ : undefined);
        if (sid && typeof _sidebarRight.openTabIn === 'function') {
          _sidebarRight.openTabIn(sid, LIVE_BOARD_KIND);
          return true;
        }
        if (typeof _sidebarRight.openTab === 'function') {
          _sidebarRight.openTab(LIVE_BOARD_KIND);
          return true;
        }
      } catch (_) {}
      return false;
    }

    function GenuiToolRow({ toolName, phase, callId, block, useDisclosure, sessionId }) {
      const { expanded, toggle } = typeof useDisclosure === 'function'
        ? useDisclosure()
        : { expanded: false, toggle: () => {} };
      const syncedRef = useRef('');
      const sawLivePhaseRef = useRef(false);

      useEffect(() => {
        ensureGlobalStyles();
      }, []);

      const args = useMemo(() => {
        if (block?.args && typeof block.args === 'object') return block.args;
        if (block?.call?.args && typeof block.call.args === 'object') return block.call.args;
        const raw = block?.call?.argsRaw || block?.argsRaw || '';
        return parseToolBlockJson(raw) || {};
      }, [block]);

      const outputText = useMemo(() => {
        const blocks = Array.isArray(block?.content)
          ? block.content
          : (Array.isArray(block?.result?.content) ? block.result.content : []);
        const joined = blocks
          .filter((item) => item && item.type === 'text' && typeof item.text === 'string')
          .map((item) => item.text)
          .join('\n');
        if (joined) return joined;
        return typeof block?.error === 'string' ? block.error : '';
      }, [block]);

      const resultObj = useMemo(() => parseToolBlockJson(outputText), [outputText]);

      useEffect(() => {
        const resolvedCallId = callId || block?.callId || block?.call?.callId || '';
        if (phase === 'preparing' || phase === 'start') {
          sawLivePhaseRef.current = true;
          if (phase === 'start' && toolName === 'genui_board_upsert' && args?.openPanel !== false && resolvedCallId && !_autoOpenedCalls.has(resolvedCallId)) {
            if (openLiveBoardPanel(sessionId)) {
              _autoOpenedCalls.add(resolvedCallId);
            }
          }
          return;
        }
        if (phase === 'result' && !block?.isError && (toolName === 'genui_board_upsert' || toolName === 'genui_board_remove')) {
          const sig = `${resolvedCallId || toolName}:${args?.tabId || ''}:${resultObj?.version || ''}`;
          if (syncedRef.current !== sig && typeof window !== 'undefined') {
            syncedRef.current = sig;
            window.dispatchEvent(new CustomEvent('dsh-genui:board-updated', { detail: { sessionId } }));
          }
          if (toolName === 'genui_board_upsert' && resultObj?.ok !== false && resultObj?.openPanel !== false && args?.openPanel !== false) {
            const isRecentLiveResult = typeof resultObj?.updatedAt === 'number' && Math.abs(Date.now() - resultObj.updatedAt) < 15000;
            if ((sawLivePhaseRef.current || isRecentLiveResult) && (!resolvedCallId || !_autoOpenedCalls.has(resolvedCallId))) {
              if (openLiveBoardPanel(sessionId) && resolvedCallId) {
                _autoOpenedCalls.add(resolvedCallId);
              }
            }
          }
        }
      }, [phase, callId, block, toolName, args, resultObj, sessionId]);

      const isError = Boolean(block?.isError || resultObj?.ok === false || (toolName === 'genui_validate' && resultObj?.valid === false));
      const isRunning = phase === 'preparing' || phase === 'start';
      const title = GENUI_TOOL_LABELS[toolName] || toolName;
      const errLine = (resultObj?.error || outputText.split('\n').find((line) => line.trim()) || '').trim();

      let summary = '';
      if (toolName === 'genui_board_upsert') {
        const label = resultObj?.title || args?.title || args?.tabId || '看板页签';
        const ver = resultObj?.version ? ` · v${resultObj.version}` : '';
        summary = isError ? (errLine || '更新失败') : `${label}${ver}`;
      } else if (toolName === 'genui_board_remove') {
        summary = isError ? (errLine || '移除失败') : (args?.tabId || '页签');
      } else if (toolName === 'genui_board_get') {
        const count = isError
          ? (errLine || '读取失败')
          : (Array.isArray(resultObj?.tabs) ? `${resultObj.tabs.length} 个页签` : (args?.tabId || '实时面板'));
        summary = isRunning ? '读取中...' : count;
      } else if (toolName === 'genui_validate') {
        summary = isRunning ? '校验中...' : (resultObj?.valid ? '协议校验通过' : (errLine || '校验未通过'));
      }

      return h('div', { className: 'dgen-tool-row' },
        h('button', {
          type: 'button',
          className: 'dgen-tool-head',
          'aria-expanded': expanded,
          onClick: toggle,
        },
          h('span', { className: 'dgen-tool-icon' }, h(GenuiBoardIcon, { size: 14 })),
          h('span', { className: 'dgen-tool-title' }, title),
          h('span', { className: 'dgen-tool-sep', 'aria-hidden': true }),
          h('span', {
            className: 'dgen-tool-summary' + (isError ? ' error' : isRunning ? ' running' : ''),
          }, summary || (isRunning ? '执行中...' : '已完成')),
          h('span', { className: 'dgen-tool-chevron' + (expanded ? ' open' : '') }, '▸')
        ),
        expanded && h('div', { className: 'dgen-tool-body' },
          resultObj?.summary
            ? h('div', null, resultObj.summary)
            : h('div', null, outputText || JSON.stringify(args || {}, null, 2))
        )
      );
    }

    function ensureGlobalStyles() {
      if (typeof document === 'undefined') return;
      let styleEl = document.getElementById('dgen-global-styles');
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'dgen-global-styles';
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = Array.isArray(PAGE_CSS) ? PAGE_CSS.join('\n') : PAGE_CSS;
    }

    let _liveConnection = null;
    let _sidebarRight = null;
    const LIVE_BOARD_ID = 'deepseek-genui-live-board';
    const LIVE_BOARD_KIND = 'deepseek-genui-live-board';

    async function callBoardApi(method, args = {}) {
      if (_liveConnection?.rpc?.call) {
        const res = await _liveConnection.rpc.call('/deepseek-genui', method, args);
        if (res && res.ok) return res.value;
        if (res && res.ok === false) {
          throw new Error(res.error?.message || res.error || '实时面板操作失败');
        }
        return res;
      }
      if (typeof fetch === 'function') {
        const res = await fetch('/deepseek-genui/api/board', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ method, args }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (json && json.ok === false) {
          throw new Error(json.error?.message || json.error || '实时面板操作失败');
        }
        return json && json.ok === true && 'value' in json ? json.value : json;
      }
      throw new Error('实时面板连接不可用');
    }

    function GenuiBoardIcon({ size = 16, style, className }) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        className,
        style: { flexShrink: 0, ...style },
      },
        h('rect', { x: 3, y: 3, width: 18, height: 18, rx: 3 }),
        h('path', { d: 'M3 9h18' }),
        h('path', { d: 'M9 21V9' }),
      );
    }

    function LiveBoardTabTitle() {
      return h(React.Fragment, null,
        h(GenuiBoardIcon, { size: 15 }),
        h('span', {
          style: {
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            paddingRight: '26px',
          },
        }, '实时面板')
      );
    }

    function LiveBoardTabBody({ sessionId }) {
      const effectiveSessionId = sessionId || 'default';
      const [board, setBoard] = useState({ sessionId: effectiveSessionId, activeTabId: null, tabs: [], revision: 0 });
      const [localActiveId, setLocalActiveId] = useState(null);
      const [boardError, setBoardError] = useState('');
      const revRef = React.useRef(-1);

      useEffect(() => {
        ensureGlobalStyles();
      }, []);

      useEffect(() => {
        if (sessionId && typeof window !== 'undefined') {
          window.__DSH_ACTIVE_SESSION_ID__ = sessionId;
        }
      }, [sessionId]);

      const fetchBoard = React.useCallback(async (force = false) => {
        try {
          const data = await callBoardApi('board.get', { sessionId: effectiveSessionId });
          if (data) {
            setBoardError('');
            if (force || data.revision !== revRef.current) {
              revRef.current = data.revision;
              setBoard(data);
              setLocalActiveId((prev) => {
                if (data.activeTabId && data.tabs.some((t) => t.tabId === data.activeTabId)) {
                  return data.activeTabId;
                }
                if (prev && data.tabs.some((t) => t.tabId === prev)) return prev;
                return data.tabs[0]?.tabId ?? null;
              });
            }
          }
        } catch (err) {
          setBoardError(err?.message || '同步失败');
        }
      }, [effectiveSessionId]);

      useEffect(() => {
        revRef.current = -1;
        fetchBoard(true);
        const onBoardUpdated = (evt) => {
          const targetSid = evt?.detail?.sessionId;
          if (!targetSid || targetSid === effectiveSessionId) {
            void fetchBoard(true);
          }
        };
        if (typeof window !== 'undefined') {
          window.addEventListener('dsh-genui:board-updated', onBoardUpdated);
        }
        const timer = setInterval(() => {
          if (typeof document === 'undefined' || !document.hidden) {
            void fetchBoard(false);
          }
        }, 4000);
        return () => {
          if (typeof window !== 'undefined') {
            window.removeEventListener('dsh-genui:board-updated', onBoardUpdated);
          }
          clearInterval(timer);
        };
      }, [fetchBoard, effectiveSessionId]);

      const handleSelectTab = async (tabId) => {
        setLocalActiveId(tabId);
        try {
          await callBoardApi('board.setActive', { sessionId: effectiveSessionId, tabId });
        } catch (_) {}
      };

      const handleRemoveTab = async (e, tabId) => {
        e.stopPropagation();
        try {
          await callBoardApi('board.remove', { sessionId: effectiveSessionId, tabId });
          fetchBoard(true);
        } catch (err) {
          setBoardError(err?.message || '关闭页签失败');
        }
      };

      const tabs = Array.isArray(board.tabs) ? board.tabs : [];
      const currentTab = tabs.find((t) => t.tabId === localActiveId) || tabs[0] || null;

      return h('div', { className: 'dgen-board-shell' },
        tabs.length > 1 && h('div', { className: 'dgen-board-bar' },
          h('div', { className: 'dgen-board-tabs', role: 'tablist' },
            tabs.map((tab) => {
              const isActive = currentTab && tab.tabId === currentTab.tabId;
              return h('div', {
                key: tab.tabId,
                role: 'tab',
                'aria-selected': isActive,
                className: 'dgen-board-tab' + (isActive ? ' active' : ''),
                onClick: () => handleSelectTab(tab.tabId),
              },
                tab.icon && h('span', null, tab.icon),
                h('span', null, tab.title || tab.tabId),
                h('button', {
                  type: 'button',
                  className: 'dgen-board-tab-close',
                  title: '关闭页签',
                  onClick: (e) => handleRemoveTab(e, tab.tabId),
                }, '×')
              );
            })
          ),
          h('button', {
            type: 'button',
            className: 'dgen-board-icon-btn',
            title: '刷新',
            onClick: () => fetchBoard(true),
          }, '↻')
        ),
        tabs.length === 1 && currentTab && h('div', { className: 'dgen-board-single-bar' },
          h('span', { className: 'dgen-board-single-title' },
            currentTab.icon && h('span', null, currentTab.icon),
            h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, currentTab.title || currentTab.tabId)
          ),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 } },
            h('button', {
              type: 'button',
              className: 'dgen-board-icon-btn',
              title: '刷新',
              onClick: () => fetchBoard(true),
            }, '↻'),
            h('button', {
              type: 'button',
              className: 'dgen-board-icon-btn',
              title: '关闭页签',
              onClick: (e) => handleRemoveTab(e, currentTab.tabId),
            }, '×')
          )
        ),
        h('div', { className: 'dgen-board-body' },
          boardError && h('div', { className: 'dgen-callout dgen-callout-danger', style: { marginBottom: '10px' } }, `实时面板同步异常: ${boardError}`),
          currentTab
            ? h(ComponentErrorBoundary, { key: `${currentTab.tabId}:${currentTab.version}` },
                h(GenuiCardTree, { dsl: currentTab.dsl, suppressTitle: currentTab.title || '' })
              )
            : h('div', { className: 'dgen-board-empty' },
                h(GenuiBoardIcon, { size: 22, style: { opacity: 0.55 } }),
                h('div', { style: { fontSize: '13px', fontWeight: 500, color: 'var(--dsw-alias-label-secondary)' } }, '暂无实时视图'),
                h('div', { style: { fontSize: '12px', maxWidth: '280px', lineHeight: 1.5, color: 'var(--dsw-alias-label-tertiary)' } }, '对话中生成的可视化看板或固定的卡片会显示在这里')
              )
        )
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, 'en', en), 'deepseek-genui: en dictionary');
        ctx.effect(() => ctx.locale.register(NS, 'zh', zh), 'deepseek-genui: zh dictionary');
        const t = ctx.locale.bind(NS);

        // 0. Right-Pane Live Board (optional inject for connection & sidebarRightTabs)
        if (typeof ctx.inject === 'function') {
          ctx.inject(['connection'], (scope) => {
            _liveConnection = scope.connection;
            scope.effect(() => () => {
              if (_liveConnection === scope.connection) {
                _liveConnection = null;
              }
            });
          });

          ctx.inject(['sidebarRight'], (scope) => {
            _sidebarRight = scope.sidebarRight;
            scope.effect(() => () => {
              if (_sidebarRight === scope.sidebarRight) {
                _sidebarRight = null;
              }
            });
          });

          ctx.inject(['sidebarRightTabs'], (scope) => {
            if (!scope.sidebarRightTabs?.register) return;
            scope.effect(() => scope.sidebarRightTabs.register({
              id: LIVE_BOARD_ID,
              kind: LIVE_BOARD_KIND,
              priority: 'extension',
              keepMounted: true,
              title: () => '实时面板',
              guide: [{
                id: 'genui-live-board',
                commandId: 'workspace.genuiLiveBoard',
                order: 25,
                title: () => 'GenUI 实时面板',
                description: () => '查看模型持续维护的多页签实时看板、架构图与交互状态',
                icon: GenuiBoardIcon,
              }],
            }), 'deepseek-genui: live board tab definition');
          });
        }

        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () =>
          ctx.slots.register(
            { name: 'sidebar.right.pane.tab', key: LIVE_BOARD_ID },
            LiveBoardTabBody,
          ),
        ), 'deepseek-genui: live board tab body');

        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab.title', () =>
          ctx.slots.register(
            { name: 'sidebar.right.pane.tab.title', key: LIVE_BOARD_ID },
            LiveBoardTabTitle,
          ),
        ), 'deepseek-genui: live board tab title');

        // 1. Native Markdown Fence Layers (`conversation.chat.markdown.fence`)
        for (const fenceLang of ['agent-genui', 'genui', 'json', 'genui-html', 'agent-genui-html']) {
          ctx.effect(() => ctx.slots.inject('conversation.chat.markdown.fence', () =>
            ctx.slots.register(
              {
                name: 'conversation.chat.markdown.fence',
                key: fenceLang,
                id: `@civilization/deepseek-genui/fence/${fenceLang}`,
              },
              GenuiFenceLayer,
            ),
          ), `deepseek-genui: fence ${fenceLang}`);
        }

        // 3. Native Tool Call Rows (`tool.call.toolview`)
        for (const genuiTool of ['genui_board_upsert', 'genui_board_get', 'genui_board_remove', 'genui_validate']) {
          ctx.effect(() => ctx.slots.inject('tool.call.toolview', () =>
            ctx.slots.register(
              {
                name: 'tool.call.toolview',
                key: genuiTool,
              },
              GenuiToolRow,
            ),
          ), `deepseek-genui: toolview ${genuiTool}`);
        }

        if (typeof document !== 'undefined') {
          ensureGlobalStyles();
          ctx.effect(() => () => {
            const styleEl = document.getElementById('dgen-global-styles');
            if (styleEl) styleEl.remove();
          });
        }
      },
    };
  },
});
