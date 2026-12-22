    /**
     * Component: HeatmapChart (Full Thermal Matrix with Day/Hour Axes & Tooltip)
     */
    function HeatmapChart({ title, description, dataset, xLabels, yLabels, summary, context }) {
      const [hoveredCell, setHoveredCell] = useState(null);

      const MATRIX = dataset;
      const WEEKDAYS = MATRIX.map((_,i) => yLabels?.[i] ?? String(i+1));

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

      const columns = MATRIX.reduce((n,row)=>Math.max(n,row.length), xLabels?.length || 1);
      const TIME_SLOTS = Array.from({ length:columns }, (_,i) => xLabels?.[i] ?? String(i+1));
      const slotWidth = Math.min(96,Math.max(36,...TIME_SLOTS.map(slot => estimateLabelPx(slot,10) + 6)));
      return h('div', { className: 'dgen-chart-block' },
        h('div', { className: 'dgen-node-card-head' },
          h('div', null,
            title && h('h3', { className: 'dgen-node-title' }, title),
            description && h('p', { className: 'dgen-node-desc' }, description)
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
          h('div', { className: 'dgen-heatmap-grid', style:{gridTemplateColumns:'minmax(68px, 100px) repeat(' + columns + ', minmax(' + slotWidth + 'px, 1fr))'} },
            h('div', null),
            TIME_SLOTS.map((slot, ci) =>
              h('div', { key: ci, className: 'dgen-heatmap-hcell' }, slot)
            ),
            MATRIX.map((rowVals, ri) =>
              h(React.Fragment, { key: ri },
                h('div', { className: 'dgen-heatmap-ylabel' }, WEEKDAYS[ri] ?? String(ri+1)),
                TIME_SLOTS.map((_, ci) => {
                  const val = rowVals[ci];
                  if (val == null) return h('div', {key:ci});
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
