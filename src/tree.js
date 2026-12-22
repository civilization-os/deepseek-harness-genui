    /** Shared view and export controls */
    function actionButton(label, onClick, disabled = false) {
      return h('button', { type: 'button', className: 'dgen-btn-xs', disabled, onClick }, label);
    }

    function encodeSheet(rows, separator) {
      return rows.map(row => row.map(value => {
        let s = String(value ?? '');
        if (/^\s*[=+@-]/.test(s) && !/^[+-]?\d+(?:\.\d+)?$/.test(s)) s = "'" + s;
        if (separator === '\t') return s.replace(/[\t\r\n]+/g, ' ');
        return '"' + s.replace(/"/g, '""') + '"';
      }).join(separator)).join('\r\n');
    }

    function downloadText(name, text, type) {
      const url = URL.createObjectURL(new Blob([text], { type }));
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // Only serialize native chart primitives, never arbitrary model-supplied HTML.
    function exportPlot(svg) {
      const clone = svg.cloneNode(true);
      const originals = svg.querySelectorAll('*');
      clone.querySelectorAll('*').forEach((el, i) => {
        const style = getComputedStyle(originals[i]);
        for (const key of ['fill', 'stroke', 'stop-color', 'font-family']) {
          const value = style.getPropertyValue(key);
          if (!value.includes('url(')) el.style.setProperty(key, value);
        }
      });
      clone.style.width = clone.getAttribute('width') + 'px';
      clone.style.background = getComputedStyle(svg).getPropertyValue('--dsw-alias-bg-layer-1') || '#fff';
      downloadText('chart.svg', new XMLSerializer().serializeToString(clone), 'image/svg+xml');
    }

    function emptyVisual(title, message = '暂无可展示的数据') {
      return h('div', {className:'dgen-node-desc', role:'status'}, title && title + ' · ', message);
    }

    function missingVisualData({type,props:p = {}}) {
      if (type === 'chart') {
        if (p.chartType === 'gauge') return chartNumber(p.value) == null;
        if (p.chartType === 'heatmap') return !Array.isArray(p.dataset) || !p.dataset.some(row => Array.isArray(row) && row.some(v => chartNumber(v) != null));
        const data = p.chartType === 'scatter' ? p.points : p.series || p.data;
        return !Array.isArray(data) || !data.length;
      }
      if (p.mermaidCode?.trim()) return false;
      switch (p.diagramType || 'flowchart') {
        case 'mermaid': return true;
        case 'architecture': return !p.tiers?.some(t => t.nodes?.length);
        case 'sequence': return !p.steps?.length;
        case 'er': return !p.tables?.length;
        case 'stateMachine': return !p.states?.length;
        case 'flowchart': return !p.nodes?.length;
        default: return false;
      }
    }

    function VisualFrame({ node, children, title }) {
      const ref = useRef(null);
      const [zoom, setZoom] = useState(100);
      const [full, setFull] = useState(false);
      const [message, setMessage] = useState('');
      useEffect(() => {
        const sync = () => setFull(document.fullscreenElement === ref.current);
        document.addEventListener('fullscreenchange', sync);
        return () => document.removeEventListener('fullscreenchange', sync);
      }, []);
      const toggle = async () => {
        try {
          if (full) await document.exitFullscreen();
          else await ref.current.requestFullscreen();
          setMessage('');
        } catch { setMessage('当前环境不支持全屏，可使用缩放。'); }
      };
      return h('section', { ref, className: 'dgen-view' },
        h('div', {className:'dgen-visual-head'},
          title && h('h3', { className:'dgen-node-title' }, title),
          h('details', { className: 'dgen-tools' },
            h('summary', null, zoom === 100 ? '工具' : zoom + '% · 工具'),
            h('div', { className: 'dgen-actions' },
              actionButton('缩小', () => setZoom(zoom - 25), zoom <= 50),
              actionButton(zoom + '%', () => setZoom(100)),
              actionButton('放大', () => setZoom(zoom + 25), zoom >= 250),
              actionButton(full ? '退出全屏' : '全屏', toggle),
              node.type === 'chart' && ['line', 'bar', 'area', 'scatter'].includes(node.props?.chartType || 'line') &&
                actionButton('导出 SVG', () => {
                  const svg = ref.current.querySelector('.dgen-chart-stage > svg');
                  if (svg) exportPlot(svg);
                  else setMessage('暂无可导出的图形。');
                }),
              actionButton('导出 JSON', () => downloadText(node.type + '.json', JSON.stringify(node, null, 2), 'application/json')),
              message && h('small', { role: 'status' }, message)
          ))
        ),
        h('div', { className: 'dgen-view-scroll' },
          h('div', { style: { zoom: zoom / 100 } }, children)
        )
      );
    }

    function RenderGenuiNode({ node, context }) {
      if (!node) return null;
      const renderer = Object.hasOwn(Renderers, node.type) ? Renderers[node.type] : null;
      if (!renderer) {
        return h('div', { className: 'dgen-fallback-box' },
          h('strong', null, `未知组件 [${node.type || 'unknown'}] 降级展示`),
          h('div', { style: { marginTop: '4px', opacity: 0.8, fontSize: '11px' } }, JSON.stringify(node.props || {}))
        );
      }

      const visual = node.type === 'chart' || node.type === 'diagram';
      const title = node.props?.title;
      if (visual && missingVisualData(node)) {
        return emptyVisual(title);
      }
      const content = h(SafeRendererHost, { key: node.type, renderer, node, context, hideTitle:visual });
      return h(ComponentErrorBoundary, { resetKey: node },
        visual ? h(VisualFrame, { node, title }, content) : content
      );
    }

    /**
     * Component: GenuiCardTree
     * Recursively renders full DSL node tree with layout container.
     */
    function useAdaptiveLayout(children) {
      const root = useRef(null);
      useEffect(() => {
        const el = root.current;
        if (!el || typeof ResizeObserver !== 'function') return;
        const grids = [...el.querySelectorAll('.dgen-columns, .dgen-metric-kpi-grid, .dgen-choice-grid')];
        if (el.classList.contains('dgen-layout-grid')) grids.unshift(el);
        const observer = new ResizeObserver(entries => {
          for (const { target, contentRect } of entries) {
            const width = Math.floor(contentRect.width);
            if (!width) continue;
            if (target.dataset.fitWidth !== String(width)) {
              target.dataset.fitWidth = String(width);
              target.classList.remove('dgen-single');
            }
            if (target.classList.contains('dgen-single')) continue;
            const minCell = target.classList.contains('dgen-metric-kpi-grid') ? 120 : 145;
            const cells = Array.from(target.children);
            if (target.scrollWidth > width + 2 || cells.some((cell, i) => {
              const rect = cell.getBoundingClientRect();
              const prev = cells[i - 1]?.getBoundingClientRect();
              return (rect.width < minCell && width > rect.width * 1.5) ||
                (cell.scrollWidth > cell.clientWidth + 2 && getComputedStyle(cell).overflowX === 'visible') ||
                (prev && rect.top < prev.bottom - 2 && rect.left < prev.right - 2 && rect.right > prev.left + 2);
            })) target.classList.add('dgen-single');
          }
        });
        for (const grid of grids) {
          delete grid.dataset.fitWidth;
          observer.observe(grid);
        }
        return () => observer.disconnect();
      }, [children]);
      return root;
    }

    function GenuiCardTree({ dsl, sessionId, onEvent, suppressTitle, headerAction }) {
      if (!dsl || !Array.isArray(dsl.children)) {
        return h('div', { style: { padding: '12px', color: 'var(--dsw-alias-label-tertiary)', fontSize: '12px' } }, '无有效子组件');
      }
      const root = useAdaptiveLayout(dsl.children);
      const controls = useRef(new Map());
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
            const maxCol = count === 1 ? 'min(100%, 260px)' : '1fr';
            items.push(h('div', {
              key: mgId,
              className: 'dgen-metric-kpi-grid',
              style: {
                display: 'grid',
                gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${minCol}), ${maxCol}))`,
                gap: '10px',
                width: '100%'
              }
            },
              metricGroup.map((m) =>
                h(RenderGenuiNode, {
                  key: m.id,
                  node: m,
                  context: { sessionId, uiId: dsl.id, isTile: true, onEvent, controls: controls.current }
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
              context: { sessionId, uiId: dsl.id, onEvent, controls: controls.current }
            }));
          }
        });
        flushMetrics();
        return items;
      }, [dsl.children, dsl.id, layoutType, sessionId, onEvent]);

      return h('div', { ref: root, className: `dgen-canvas-inner ${layoutClass}`, style: { width: '100%' } },
        (shouldShowDslTitle || Boolean(headerAction)) && h('div', {
          style: {
            gridColumn: '1 / -1', flexWrap: 'wrap',
            fontSize: '15px',
            fontWeight: 700,
            color: 'var(--dsw-alias-label-primary)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }
        },
          shouldShowDslTitle && h('span', {style:{minWidth:0,overflowWrap:'anywhere'}}, dsl.title),
          headerAction
        ),
        renderedItems
      );
    }
