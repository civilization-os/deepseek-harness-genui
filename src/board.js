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
      const dragging = useRef(null);
      const [widthDraft, setWidthDraft] = useState(null);
      const requestId = useRef(0);
      const sessionRef = useRef(effectiveSessionId);
      sessionRef.current = effectiveSessionId;
      const updateLayout = async (tabId, patch) => {
        try {
          const result = await callBoardApi('board.layout', { sessionId: effectiveSessionId, tabId, ...patch });
          if (sessionRef.current !== effectiveSessionId) return;
          if (!result?.ok) throw new Error(result?.error || '布局保存失败');
          await fetchBoard(true);
        } catch (err) { if (sessionRef.current === effectiveSessionId) setBoardError(err.message); }
        finally { if (sessionRef.current === effectiveSessionId) setWidthDraft(null); }
      };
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
        const request = ++requestId.current;
        try {
          const data = await callBoardApi('board.get', { sessionId: effectiveSessionId });
          if (request !== requestId.current || sessionRef.current !== effectiveSessionId) return;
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
          if (request === requestId.current) setBoardError(err?.message || '同步失败');
        }
      }, [effectiveSessionId]);

      useEffect(() => {
        revRef.current = -1;
        setBoard({ tabs: [] });
        setWidthDraft(null);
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

      const width = widthDraft && widthDraft.id === currentTab?.tabId ? widthDraft.value : currentTab?.widthPercent || 100;
      const move = (from, to) => {
        dragging.current = null;
        if (from && from !== to) updateLayout(from, { targetId: to });
      };
      return h('div', { className: 'dgen-board-shell' },
        tabs.length > 1 && h('div', { className: 'dgen-board-bar' },
          h('div', { className: 'dgen-board-tabs', role: 'tablist' },
            tabs.map((tab) => {
              const isActive = currentTab && tab.tabId === currentTab.tabId;
              return h('div', {
                key: tab.tabId,
                role: 'tab',
                draggable: true, tabIndex: 0,
                title: '拖动排序，或按 Alt + 左右方向键移动',
                onDragStart: e => { dragging.current = tab.tabId; e.dataTransfer.setData('text/plain', tab.tabId); },
                onDragOver: e => { if (dragging.current) e.preventDefault(); },
                onDrop: e => { e.preventDefault(); move(dragging.current, tab.tabId); },
                onDragEnd: () => { dragging.current = null; },
                onKeyDown: e => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSelectTab(tab.tabId); }
                  if (e.altKey && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
                    e.preventDefault();
                    const target = tabs[tabs.indexOf(tab) + (e.key === 'ArrowLeft' ? -1 : 1)];
                    if (target) move(tab.tabId, target.tabId);
                  }
                },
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
            h('span', null, currentTab.title || currentTab.tabId)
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
        currentTab && h('label', { className: 'dgen-actions' }, '内容宽度',
          h('input', { type: 'range', min: 50, max: 100, step: 5, value: width,
            onChange: e => setWidthDraft({ id: currentTab.tabId, value: Number(e.target.value) }),
            onPointerUp: e => updateLayout(currentTab.tabId, { widthPercent: Number(e.target.value) }),
            onKeyUp: e => { if (widthDraft) updateLayout(currentTab.tabId, { widthPercent: Number(e.target.value) }); },
            onPointerCancel: () => setWidthDraft(null)
          }), width + '%'
        ),
        h('div', { className: 'dgen-board-body' },
          boardError && h('div', { className: 'dgen-callout dgen-callout-danger', style: { marginBottom: '10px' } }, `实时面板同步异常: ${boardError}`),
          currentTab
            ? h(ComponentErrorBoundary, { key: JSON.stringify([effectiveSessionId, currentTab.tabId]), resetKey: currentTab.version },
                h('div', { style: { width: width + '%', margin: '0 auto', container: 'dgen-surface / inline-size' } }, h(GenuiCardTree, { dsl: currentTab.dsl, sessionId: board.sessionId === sessionId ? sessionId : undefined, suppressTitle: currentTab.title || '' }))
              )
            : h('div', { className: 'dgen-board-empty' },
                h(GenuiBoardIcon, { size: 22, style: { opacity: 0.55 } }),
                h('div', { style: { fontSize: '13px', fontWeight: 500, color: 'var(--dsw-alias-label-secondary)' } }, '暂无实时视图'),
                h('div', { style: { fontSize: '12px', maxWidth: '280px', lineHeight: 1.5, color: 'var(--dsw-alias-label-tertiary)' } }, '对话中生成的可视化看板或固定的卡片会显示在这里')
              )
        )
      );
    }
