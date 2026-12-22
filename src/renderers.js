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
              color: 'var(--dsw-alias-label-secondary)'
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
          const outside = chartType === 'donut' && (estimateLabelPx(props.centerLabel || '总计',11)>50 || estimateLabelPx(props.centerValue ?? total,14)>50);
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
            outside && h('div', null, props.centerLabel || '总计', ' · ', h('strong', null, props.centerValue ?? total)),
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
                chartType === 'donut' && !outside && h('div', {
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
                  h('span', { style: { fontSize: '14px', fontWeight: 700, color: 'var(--dsw-alias-label-primary)' } }, props.centerValue ?? total)
                )
              ),
              h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px', flex: 1, minWidth: '130px' } },
                series.map((s, i) =>
                  h('div', { key: i, style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
                    h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
                      h('span', { style: { flexShrink:0, width: '8px', height: '8px', borderRadius: '2px', background: s.color || colors[i % colors.length] } }),
                      h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, s.label)
                    ),
                    h('span', { style: { flexShrink:0, maxWidth:'50%',fontWeight: 600, color: 'var(--dsw-alias-label-primary)', fontVariantNumeric: 'tabular-nums' } }, `${s.value}${unit} (${Math.round(((s.value || 0) / total) * 100)}%)`)
                  )
                )
              )
            )
          );
        }

        // 5. Gauge Chart (带有平滑过渡)
        if (chartType === 'gauge') {
          const val = props.value || 0;
          const outside = estimateLabelPx(String(val) + unit,22) > 86;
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
              !outside && h('text', { x: 70, y: 72, textAnchor: 'middle', fontSize: 22, fontWeight: 700, fill: 'var(--dsw-alias-label-primary)' }, `${val}${unit}`)
            ),
            outside && h('strong', null, String(val) + unit),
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
          const items = series;
          const maxVal = Math.max(...items.map((s) => s.max || s.value || 0), 100);
          const cx = 110;
          const cy = 95;
          const rMax = 68;
          const n = items.length;
          const numbered = n > 8 || items.some(item => estimateLabelPx(item.label,9) > 46);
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
                  (!numbered || n <= 18) && h('text', { x: lx, y: ly + 3, textAnchor: 'middle', fontSize: 9, fill: 'var(--dsw-alias-label-secondary)' }, numbered ? idx + 1 : s.label)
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
            ),
            numbered && h('div',{className:'dgen-chart-data',style:{width:'100%'}},
              h('ol',null,items.map((item,i)=>h('li',{key:i},item.label + ' · ' + item.value + unit))))
          );
        }

        return h('div', null, '未知图表格式');
      },

      diagram(props) {
        const diagramType = props.diagramType || (props.mermaidCode ? 'mermaid' : 'flowchart');

        // 0. Direct Raw Mermaid Code
        if (props.mermaidCode || diagramType === 'mermaid') {
          return h(MermaidDiagram, {
            code: props.mermaidCode,
            title: props.title,
          });
        }

        // 1. Flowchart
        if (diagramType === 'flowchart') {
          const nodes = props.nodes || [];
          const edges = props.edges || [];
          // Only implicit, ordered steps can use the compact layout. Keep graph semantics for branches.
          const sequential = !edges.length || (edges.length === nodes.length - 1 &&
            edges.every((e,i) => !e.label && e.from === nodes[i].id && e.to === nodes[i+1].id));
          if (!props.direction && sequential && nodes.length >= 2 && nodes.length <= 4 &&
              nodes.every(n => !n.shape || n.shape === 'rect')) {
            return h('div', {className:'dgen-flow-wrap'},
              h('ol', {className:'dgen-flow-steps', style:{'--count':nodes.length}},
                nodes.map((n,i) => h('li', {key:n.id ?? i},
                  h('span', {className:'dgen-step-index','aria-hidden':true}, i+1),
                  h('span', null, String(n.label ?? n.id).replace(/<br\s*\/?>/gi,'\n'))
                ))
              )
            );
          }
          const mmdCode = compileFlowchartToMermaid(nodes, edges, props.direction);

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
            title: props.title,
          });
        }

        // 2. Architecture Diagram (Mermaid DAG & Interactive Canvas)
        if (diagramType === 'architecture') {
          return h(ReactFlowArchitecture, {
            tiers: props.tiers,
            edges: props.edges,
            title: props.title,
          });
        }

        // 3. Sequence Diagram (Compiles to Mermaid sequenceDiagram with SVG Lifelines Fallback)
        if (diagramType === 'sequence') {
          const steps = props.steps || [];
          const actors = props.actors?.length ? props.actors : [...new Set(steps.flatMap(step => [step.from,step.to]).filter(Boolean))];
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
            title: props.title,
          });
        }

        // 4. ER Diagram (Compiles to Mermaid erDiagram)
        if (diagramType === 'er') {
          const tables = props.tables || [];
          const relations = props.relations || [];
          const mmdCode = compileErToMermaid(tables, relations);

          return h(MermaidDiagram, {
            code: mmdCode,
            title: props.title,
          });
        }

        // 5. State Machine (Compiles to Mermaid stateDiagram-v2)
        if (diagramType === 'stateMachine') {
          const states = props.states || [];
          const transitions = props.transitions || [];
          const mmdCode = compileStateToMermaid(states, transitions);

          return h(MermaidDiagram, {
            code: mmdCode,
            title: props.title,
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

        const [query, setQuery] = useState('');
        const [page, setPage] = useState(0);
        const [notice, setNotice] = useState('');
        const scroll = useRef(null);
        const pageSize = Math.max(1, Math.min(100, Math.floor(Number(props.pageSize) || 20)));

        const sortedRows = useMemo(() => {
          const term = query.trim().toLowerCase();
          const list = term ? rawRows.filter(row => normalizedColumns.some(c =>
            formatTableCell(row[c.key]).toLowerCase().includes(term)
          )) : [...rawRows];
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
        }, [rawRows, sortKey, sortOrder, query, normalizedColumns]);

        const current = Math.min(page, Math.max(0, Math.ceil(sortedRows.length / pageSize) - 1));
        const start = current * pageSize;
        const rows = sortedRows.slice(start, start + pageSize);
        useEffect(() => { if (scroll.current) scroll.current.scrollTop = 0; }, [current, sortKey, sortOrder, query]);
        const exportRows = async (copy) => {
          const cells = [normalizedColumns.map(c => c.label), ...sortedRows.map(row =>
            normalizedColumns.map(c => formatTableCell(row[c.key])))];
          try {
            const text = encodeSheet(cells, copy ? '\t' : ',');
            if (copy) await navigator.clipboard.writeText(text);
            else downloadText('genui.csv', '\ufeff' + text, 'text/csv;charset=utf-8');
            setNotice((copy ? '已复制 ' : '已导出 ') + sortedRows.length + ' 条');
          } catch {
            setNotice(copy ? '复制失败，请尝试导出 CSV' : '下载失败，请检查浏览器权限');
          }
        };
        const handleSort = (key) => {
          const nextOrder = sortKey === key && sortOrder === 'asc' ? 'desc' : 'asc';
          setPage(0); setNotice('');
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
          h('div', { className: 'dgen-actions' },
            h('input', { type: 'search', value: query, className: 'dgen-form-input', placeholder: '筛选全部列',
              'aria-label': '筛选全部列', onChange: e => { setQuery(e.target.value); setPage(0); setNotice(''); } }),
            actionButton('复制', () => exportRows(true), !sortedRows.length),
            actionButton('导出 CSV', () => exportRows(false), !sortedRows.length),
            notice && h('small', { role: 'status' }, notice)
          ),
          h('div', { className: 'dgen-table-scroll', ref: scroll, style: { maxHeight } },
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
                      tabIndex: 0,
                      'aria-sort': sortKey === c.key ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none',
                      onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort(c.key); } },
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
                  rows.map((r, ri) =>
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
            h('span', null, (start + 1) + '–' + (start + rows.length) + ' / ' + sortedRows.length + ' 条'),
            sortedRows.length > pageSize && h('div', { className: 'dgen-actions' },
              actionButton('上一页', () => setPage(current - 1), current === 0),
              actionButton('下一页', () => setPage(current + 1), start + pageSize >= sortedRows.length)
            )
          )
        );
      }, { __isReactComponent: true }),

      form: Object.assign(function FormCard(props) {
        const context = props.context;
        const fields = props.fields || [];
        const formId = React.useId();
        const initial = Object.fromEntries(fields.map(f => [f.name, f.defaultValue ?? f.value ?? '']));
        const [formData, setFormData] = useState(initial);
        const [error, setError] = useState('');
        const confidential = fields.some(f => f.type === 'password');

        const handleChange = (name, value) => {
          setError('');
          context.dismiss?.();
          setFormData((prev) => ({ ...prev, [name]: value }));
        };

        const handleSubmit = (e) => {
          e.preventDefault();
          const missing = fields.find(f => f.required && !String(formData[f.name] ?? '').trim());
          if (missing) return setError('请填写' + (missing.label || missing.name));
          const values = Object.fromEntries(fields.filter(f => f.type !== 'password').map(f => {
            const value = formData[f.name] ?? '';
            return [f.name, f.type === 'number' && value !== '' ? Number(value) : value];
          }));
          context.dispatchEvent(props.submitAction || 'submit', values, 'action');
        };

        return h('form', { className: 'dgen-business-card dgen-form', onSubmit: handleSubmit },
          props.title && h('h3', { className: 'dgen-node-title' }, props.title),
          props.description && h('p', { className: 'dgen-node-desc' }, props.description),
          confidential && h('small', null, '密码只在此表单中使用，不会放入结果。'),
          error && h('div', { role: 'alert', className: 'dgen-form-error' }, error),
          h('div', {className:'dgen-form-fields'}, fields.map((f,index) => {
            const id = formId + '-' + index;
            const common = { id, required: !!f.required, 'aria-label': f.label || f.name };
            const options = (f.options || []).map(o => typeof o === 'object' ? o : { value: o, label: o });
            return h('div', { key: f.name, className: 'dgen-form-group' + (f.type === 'radio' || (fields.length % 2 && index === fields.length - 1) ? ' wide' : '') },
              h(f.type === 'radio' ? 'span' : 'label', { id:id+'-label', htmlFor:f.type === 'radio' ? undefined : id, className:'dgen-form-label' },
                f.label || f.name,
                f.required && h('span', { style: { color: 'var(--dsw-alias-status-danger,#ef4444)' } }, '*')
              ),
              f.type === 'select'
                ? h('select', {
                    className: 'dgen-form-input',
                    ...common, value: formData[f.name] ?? '',
                    onChange: (e) => handleChange(f.name, e.target.value),
                  },
                  h('option', { value: '' }, '请选择'),
                  options.map((opt) => h('option', { key: opt.value, value: opt.value }, opt.label))
                )
                : f.type === 'radio'
                ? h('div', { className:'dgen-form-radio',role:'radiogroup','aria-labelledby':id+'-label' },
                    options.map((opt) =>
                      h('label', { key: opt.value },
                        h('input', {
                          required: !!f.required, type: 'radio',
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
                    type: ['number','password','date','email'].includes(f.type) ? f.type : 'text',
                    step: f.type === 'number' ? f.step ?? 'any' : undefined,
                    className: 'dgen-form-input',
                    placeholder: f.placeholder || '',
                    ...common, value: formData[f.name] ?? '',
                    onChange: (e) => handleChange(f.name, e.target.value),
                  }),
              f.error && h('div', { className: 'dgen-form-error' }, '⚠ ' + f.error)
            );
          })),
          h('div', { className:'dgen-action-row' },
            props.resetText && h('button', {
              type: 'button',
              className: 'dgen-btn-secondary',
              onClick: () => { setFormData(initial); setError(''); context.dismiss?.(); }
            }, props.resetText),
            h('button', { type:'submit', className:'dgen-btn-primary' }, props.submitText || '预览结果')
          )
        );
      }, { __isReactComponent: true }),

      comparison(props) {
        return h(ComparisonCard, props);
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
        const cols = Math.max(1, Math.floor(Number(props.columns) || 2));
        return h('div', {
          className: 'dgen-columns',
          style: {
            '--dgen-columns': 'repeat(' + cols + ', minmax(0, 1fr))',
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
          className: [noDiv && 'dgen-layout-stack-nodiv', props.direction === 'horizontal' && 'dgen-horizontal'].filter(Boolean).join(' '),
          style: {
            display: 'flex',
            flexWrap: props.direction === 'horizontal' ? 'wrap' : 'nowrap',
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
          className: 'dgen-columns',
          style: {
            '--dgen-columns': ratio,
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
          const values = Object.fromEntries(context.controls || []);
          context.dispatchEvent?.(props.action || 'button_click', { buttonId: context.componentId, label: props.label, values }, 'action');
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
        return h(MediaPlayer, { ...props, kind:'audio' });
      },

      video(props) {
        return h(MediaPlayer, { ...props, kind:'video' });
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
        // Comparison data sometimes arrives under the wrong component type.
        if (Array.isArray(props.options) && (props.criteria?.length || props.recommendedOptionId != null ||
            props.recommendationReason || props.options.some(o => o?.pros?.length || o?.cons?.length))) {
          return h(ComparisonCard, props);
        }
        return h(ChoiceCard, { ...props, context, key: JSON.stringify([context.sessionId, context.uiId, context.componentId, props.title, props.options, props.defaultSelected, props.multiple]) });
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
