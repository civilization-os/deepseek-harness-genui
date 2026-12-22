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

    let conversationScope = null;
    const NS = 'deepseek-genui';
    const STORAGE_CONFIG_KEY = 'dsh_genui_runtime_config';

    /** Default Runtime Configuration */
    const DEFAULT_CONFIG = {
      chatInPlaceEnabled: true,
      autoRepairEnabled: true,
      strictMode: false,
      maxNodesLimit: 50,
      maxDslBytes: 128 * 1024,
      enforceUrlWhitelist: true,
      actionAllowlistCheck: true,
      enableVisualEngines: true,
      logEvents: true,
      modelInputValidation: true,
      modelRetryEnabled: true,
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

    // @include styles


    // @include validation

    // @include diagrams

    // @include heatmap

    // @include media

    // @include controls

    // @include interaction

    // @include charts

    // @include canvas

    // @include renderers

    // @include tree

    // @include chat

    // @include board

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, 'en', en), 'deepseek-genui: en dictionary');
        ctx.effect(() => ctx.locale.register(NS, 'zh', zh), 'deepseek-genui: zh dictionary');
        const t = ctx.locale.bind(NS);

        // 0. Right-Pane Live Board (optional inject for connection & sidebarRightTabs)
        if (typeof ctx.inject === 'function') {
          ctx.inject(['sessions', 'conversation'], scope => {
            conversationScope = scope;
            scope.effect(() => () => {
              if (conversationScope === scope) conversationScope = null;
            });
          });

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
