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

    function buildModelRepairPrompt({ parseError: error, errorType, errorPath: path, repairs }) {
      const lines = [
        '【GenUI 数据校验失败，请修复上一条可视化】',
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
        '5. 请直接输出修正后的完整 agent-genui 代码块。'
      );
      return lines.join('\n');
    }

    // A repair is a draft only. Never submit, replace user text or target unrelated editors.
    async function insertRepairDraft(prompt, kind = '修复指令') {
      const targets = document.querySelectorAll(
        'textarea[data-composer-input], [data-composer-input][contenteditable="true"], ' +
        '[data-composer-card] textarea, [data-composer-card] [contenteditable="true"]'
      );
      const editors = Array.from(targets).filter(el =>
        !el.disabled && !el.readOnly && el.getClientRects().length
      );
      if (editors.length !== 1) return '无法确定当前输入框，请复制' + kind + '。';
      const target = editors[0];
      const read = () => target.value ?? target.textContent ?? '';
      if (read()) return '已保留输入框中的草稿，请复制' + kind + '。';
      target.focus();
      // DSH's Lexical editor handles multiline text through its paste command.
      // Native insertText drops line breaks and standalone braces in that editor.
      if (document.activeElement === target && !read()) {
        if (target.hasAttribute?.('data-lexical-editor')) {
          const clipboardData = new DataTransfer();
          clipboardData.setData('text/plain', prompt);
          target.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
          await new Promise(resolve => setTimeout(resolve, 50));
        } else {
          document.execCommand?.('insertText', false, prompt);
        }
      }
      return read().trim() === prompt.trim()
        ? '已填入' + kind + '，请检查后手动发送。'
        : '未能完整填入，请检查输入框或复制' + kind + '。';
    }

    function ModelRetryCard(props) {
      const { rawCode, parseError, errorPath, repairs } = props;
      const [status, setStatus] = useState('');
      const [manualCopy, setManualCopy] = useState(false);
      const prompt = buildModelRepairPrompt(props);
      const copy = async () => {
        try {
          await navigator.clipboard.writeText(prompt);
          setManualCopy(false);
          setStatus('已复制修复指令。');
        } catch {
          setManualCopy(true);
          setStatus('无法访问剪贴板，请手动复制下方指令。');
        }
      };
      const fill = async () => {
        try {
          setStatus(await insertRepairDraft(prompt));
        } catch {
          setStatus('无法填入输入框，请复制修复指令。');
        }
      };
      return h('div', { className: 'dgen-chat-retry-wrap' },
        h('div', { className: 'dgen-retry-head' },
          h('h4', { className: 'dgen-retry-title' }, 'GenUI 数据校验未通过')
        ),
        h('div', { className: 'dgen-retry-error-box' },
          h('div', { className: 'dgen-retry-error-text' }, parseError || '无法解析组件数据'),
          errorPath && h('div', { className: 'dgen-retry-error-meta' }, '错误位置：' + errorPath),
          repairs?.length > 0 && h('div', { className: 'dgen-retry-error-meta' }, '已尝试：' + repairs.join('、'))
        ),
        h('div', { className: 'dgen-retry-actions' },
          h('button', { type: 'button', className: 'dgen-retry-btn-primary', onClick: fill }, '填入修复指令'),
          h('button', { type: 'button', className: 'dgen-retry-btn-secondary', onClick: copy }, '复制修复指令')
        ),
        h('div', { className: 'dgen-retry-status-row', role: 'status' }, status || '不会自动发送，可忽略此提示。'),
        manualCopy && h('pre', { className: 'dgen-retry-raw-box' }, prompt),
        h('details', null,
          h('summary', null, '查看原始输出'),
          h('pre', { className: 'dgen-retry-raw-box' }, rawCode)
        )
      );
    }

    /**
     * Component: ChatGenuiCard (Native In-Flow Card via DSH markdown.fence slot)
     */
    function ChatGenuiCard({ rawCode, isSettled, sessionId }) {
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

      const pin = h('button', {
          type: 'button',
          className: 'dgen-chat-pin-btn' + (pinned ? ' pinned' : ''),
          onClick: handlePinToBoard,
          title: '固定到右侧实时面板',
        }, pinned ? '✓ 已固定' : '固定到面板');
      return h('div', { className: 'dgen-chat-direct-wrap' + (isPureCanvasCard ? ' dgen-chat-canvas-wrap' : '') },
        h(ComponentErrorBoundary, { resetKey: dsl },
          h(GenuiCardTree, { dsl, headerAction:pin, sessionId: isSettled ? sessionId : undefined })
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
