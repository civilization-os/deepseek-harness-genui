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
        flowchart: { htmlLabels: false, useMaxWidth: false },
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

    function compileFlowchartToMermaid(nodes, edges, direction) {
      // Break labels before layout so Mermaid reserves space for every line.
      const wrap = (value, limit = 28) => {
        const lines = [];
        for (const part of String(value).split(/<br\s*\/?>|\r?\n/i)) {
          let line = '', width = 0;
          for (const char of sanitize(part)) {
            const size = char.codePointAt(0) > 255 ? 2 : 1;
            if (width + size > limit) {
              lines.push(line);
              line = '';
              width = 0;
            }
            line += char;
            width += size;
          }
          if (line) lines.push(line);
        }
        return lines.join('<br/>');
      };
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

      const long = nodes.length > 4 || [...nodes, ...edges].some(n => wrap(n.label || n.id, 20).includes('<br/>'));
      let code = 'flowchart ' + (direction || (long ? 'TD' : 'LR')) + '\n';
      (nodes || []).forEach((n) => {
        const sid = safeId(n.id);
        const shape = n.shape || 'rect';
        const label = wrap(n.label || n.id, shape === 'diamond' ? 20 : 28);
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
            code += '  ' + fromSid + ' -->|' + wrap(e.label, 20) + '| ' + toSid + '\n';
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

    function compileArchitectureToMermaid(tiers, edges) {
      let code = 'flowchart LR\n';
      const nodeMap = [];
      const quote = text => String(text).replace(/"/g, '#quot;').replace(/[\r\n]+/g, ' ');

      tiers.forEach((t, ti) => {
        const tierId = 'T' + ti;
        const tierTitle = t.name || `层级 ${ti + 1}`;
        code += `  subgraph ${tierId}["${quote(tierTitle)}"]\n`;
        const tierNodeIds = [];
        (t.nodes || []).forEach((n, ni) => {
          const nodeName = typeof n === 'string' ? n : (n.name || n.label || `节点 ${ni + 1}`);
          const nodeId = `T${ti}_N${ni}`;
          tierNodeIds.push(nodeId);

          const isStorage = tierTitle.includes('存储') || tierTitle.includes('DB') || tierTitle.includes('数据库')
            || nodeName.includes('Redis') || nodeName.includes('SQL') || nodeName.includes('库');
          if (isStorage) {
            code += `    ${nodeId}[("${quote(nodeName)}")]\n`;
          } else {
            code += `    ${nodeId}["${quote(nodeName)}"]\n`;
          }
        });
        code += '  end\n';
        nodeMap.push(tierNodeIds);
      });

      for (const { from, to, dashed } of edges) {
        const start = nodeMap[from[0]]?.[from[1]];
        const end = nodeMap[to[0]]?.[to[1]];
        if (start && end) code += '  ' + start + (dashed ? ' -.-> ' : ' --> ') + end + '\n';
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
          h('span', null, '正在绘制…')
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
        title && h('h3', { className: 'dgen-node-title' }, title),
        h(MermaidDiagramBody, { code, fallbackSvg })
      );
    }

    /**
     * Component: ReactFlowArchitecture (Persistent Toolbars & Scrollable Swimlanes)
     */

    /**
     * Component: ComparisonCard (read-only)
     */
    function ComparisonCard({ title, description, options = [], criteria = [], recommendedOptionId, recommendationReason }) {
      const plans = options.map(item => typeof item === 'string' ? { name:item } : item || {});
      if (!plans.length) return emptyVisual(title || '方案对比');
      const rows = [];
      const add = (label, values) => {
        if (values.some(v => v != null && v !== '')) rows.push({label, values});
      };
      add('说明', plans.map(p => p.description));
      add('评分', plans.map(p => p.score == null ? null : p.score + ' 分'));
      for (const c of criteria) {
        if (c && typeof c === 'object') add(c.label || c.key, plans.map(p => c.values?.[p.id]));
      }
      for (const [key,label] of [['pros','优势'],['cons','限制']]) {
        add(label, plans.map(p => Array.isArray(p[key]) && p[key].length
          ? p[key].map((text,i) => h('div',{key:i},text)) : null));
      }
      const dimensions = criteria.filter(c => typeof c === 'string').join('、');
      return h('section', { className:'dgen-comparison-card' },
        title && h('h3', {className:'dgen-node-title'}, title),
        description && h('p', {className:'dgen-node-desc'}, description),
        dimensions && h('div',{className:'dgen-node-desc'}, '对比维度 · ' + dimensions),
        h('div', {className:'dgen-compare-scroll'},
          h('table',{className:'dgen-compare-table','aria-label':title || '方案对比',
            style:{minWidth: (plans.length > 2 ? 84 + plans.length * 134 : 0) + 'px'}},
            h('thead',null,h('tr',null,
              h('th',{scope:'col'},'方案'),
              plans.map((p,i) => h('th',{scope:'col',key:i},
                h('span',null,p.label || p.name || p.title || p.id),
                recommendedOptionId != null && p.id === recommendedOptionId && h('span',{className:'dgen-badge-recom'},'推荐')
              ))
            )),
            h('tbody',null,rows.map(({label,values},i) => h('tr',{key:i},
              h('th',{scope:'row'},label),
              values.map((v,j) => h('td',{key:j}, v == null || v === '' ? '—' : Array.isArray(v) ? v : String(v)))
            )))
          )
        ),
        recommendationReason && h('div',{className:'dgen-reason'},h('strong',null,'推荐理由'),recommendationReason)
      );
    }

    function ReactFlowArchitecture({ tiers, title, edges }) {
      const boxRef = useRef(null);
      const containerWidth = useContainerWidth(boxRef, 760);
      const [mode, setMode] = useState('topology');
      const [hoveredNode, setHoveredNode] = useState(null);
      const [copied, setCopied] = useState(false);

      const safeTiers = useMemo(() => {
        return (tiers || []).map((tier, ti) => ({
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

      const handleCopyMermaid = () => {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(mmdCode);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }
      };

      const dynamicEdges = Array.isArray(edges) ? edges : EMPTY_DATA;
      const mmdCode = useMemo(() => compileArchitectureToMermaid(safeTiers, dynamicEdges), [safeTiers, dynamicEdges]);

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
      const defaultRole = (ti, ni) => {
        if (ti === 0) return '客户端接入';
        if (ti === 1) return ni === 0 ? '安全过滤与防护' : ni === 1 ? '动态路由分发' : '鉴权与凭证校验';
        if (ti === 2) return ni === 0 ? '智能 Agent 核心' : ni === 1 ? '动态界面渲染' : '流程与调度引擎';
        return ni === 0 ? '高速分布式缓存' : ni === 1 ? '核心关系型业务库' : '高维语义向量存储';
      };
      // Fixed SVG anchors only fit single-line nodes.
      const tierWidth = (gridInnerW + gridGap) / safeTiers.length - gridGap;
      const isNarrow = containerWidth < 680 || safeTiers.some((tier, ti) =>
        estimateLabelPx(tier.name, 12) + 44 > tierWidth ||
        tier.nodes.some((node, ni) =>
          estimateLabelPx(node.name, 13) + 48 > tierWidth ||
          estimateLabelPx(node.role || defaultRole(ti, ni), 11) + 48 +
            (node.badge ? estimateLabelPx(node.badge, 11) + 18 : 0) > tierWidth
        )
      );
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



      return h('div', { className: 'dgen-diagram-block' },
        h('div', { className: 'dgen-rf-toolbar' },
          title && h('h3', { className: 'dgen-node-title' }, title),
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
            actionButton('导出 Mermaid', () => downloadText('architecture.mmd', mmdCode, 'text/plain;charset=utf-8')),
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
              style: isNarrow ? undefined : { minHeight: `${desktopCanvasH}px` }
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
                            h('span', null, node.name)
                          ),
                          h('div', { className: 'dgen-rf-node-sub' },
                            h('span', null, node.role || defaultRole(ti, ni)),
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
