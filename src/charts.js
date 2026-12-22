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
      const safeMin = Math.min(0, minRaw);
      const safeMax = Math.max(0, maxRaw) || (safeMin < 0 ? 0 : 1);
      const span = safeMax - safeMin;
      const roughStep = span / Math.max(targetTicks, 2);
      const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
      const norm = roughStep / mag;
      const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
      const step = niceNorm * mag;
      const first = Math.floor(safeMin / step);
      const last = Math.ceil(safeMax / step);
      const ticks = Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(14)));
      return { min: ticks[0], max: ticks.at(-1), step, ticks };
    }

    function formatChartTick(val) {
      if (!Number.isFinite(val)) return '0';
      if (val && (Math.abs(val) < 0.001 || Math.abs(val) >= 1e9)) return val.toExponential(2);
      if (Math.abs(val) >= 1000 && Number.isInteger(val)) {
        return val.toLocaleString('en-US');
      }
      if (Number.isInteger(val)) return String(val);
      return Number(val.toFixed(4)).toString();
    }


    let labelContext;
    function estimateLabelPx(text, fontSize = 10.5) {
      const label = String(text ?? '');
      if (typeof document !== 'undefined') {
        labelContext ||= document.createElement('canvas').getContext('2d');
        if (labelContext) {
          labelContext.font = '600 ' + fontSize + 'px system-ui, sans-serif';
          return Math.ceil(labelContext.measureText(label).width) + 3;
        }
      }
      return label.length * fontSize;
    }

    function BarRows({ series, width, scale, suffix }) {
      const layout = useMemo(() => {
        let y = 0;
        const rows = series.map(item => {
          const value = formatChartTick(item.value) + suffix;
          const available = width - estimateLabelPx(value, 13) - 28;
          const lines = [];
          let line = '';
          const append = part => {
            if (line && estimateLabelPx(line + part, 13) > available) {
              lines.push(line.trimEnd());
              line = '';
            }
            line += part;
          };
          for (const part of String(item.label).split(/(?<=[_\s./-])/u)) {
            if (estimateLabelPx(part,13) <= available) append(part);
            else for (const char of part) append(char);
          }
          lines.push(line);
          const top = y;
          y += lines.length * 17 + 23;
          return { item, top, lines, value };
        });
        return { rows, height:y };
      }, [series, width, suffix]);
      const x = v => 2 + (width - 4) * (v - scale.min) / (scale.max - scale.min);
      return h('svg', { width, height:layout.height, viewBox:'0 0 ' + width + ' ' + layout.height, style:{display:'block',width:'100%',height:'auto',fontFamily:'system-ui,sans-serif'} },
        layout.rows.map(({item,top,lines,value},i) => {
          const y = top + lines.length * 17 + 4;
          return h('g', { key:i, fontSize:13 },
            h('title', null, item.label + ' · ' + item.value),
            ...lines.map((line,j) => h('text',{key:j,x:2,y:top+13+j*17,fill:'var(--dsw-alias-label-primary)'},line)),
            h('text',{x:width-2,y:top+13,textAnchor:'end',fontWeight:600,fill:'var(--dsw-alias-label-primary)'},value),
            h('rect',{x:2,y,width:width-4,height:7,rx:3,fill:'color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent)'}),
            h('rect',{x:Math.min(x(0),x(item.value)),y,width:Math.abs(x(item.value)-x(0)),height:7,rx:3,fill:item.color || 'var(--dsw-alias-state-business-primary,#3b82f6)'}),
            scale.min < 0 && h('line',{x1:x(0),x2:x(0),y1:y-2,y2:y+9,stroke:'var(--dsw-alias-label-secondary)'})
          );
        })
      );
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
        const low = Math.max(minY, Math.min(p1.y, p2.y));
        const high = Math.min(maxY, Math.max(p1.y, p2.y));
        const clampY = y => Math.max(low, Math.min(high, y));
        const cp1x = p1.x + (p2.x - p0.x) / 6;
        const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
        const cp2x = p2.x - (p3.x - p1.x) / 6;
        const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);
        d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
      }
      return d;
    }

    const EMPTY_DATA = [];
    function chartNumber(value) {
      if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return null;
      const n = Number(value);
      return Number.isFinite(n) && Math.abs(n) <= 1e300 && (!n || Math.abs(n) >= 1e-300) ? n : null;
    }

    function preparePlot(input, scatter, limit) {
      const all = [];
      let min = 0, max = 0, left = 0, right = 0, avg = 0;
      for (const [index, item] of input.entries()) {
        const value = chartNumber(scatter ? item?.y : (typeof item === 'object' ? item?.value : item));
        const x = scatter ? chartNumber(item?.x) : 0;
        if (value === null || x === null) continue;
        all.push(scatter ? { ...item, x, y: value } : { ...item, value, label: item?.label ?? String(index + 1) });
        min = Math.min(min, value);
        max = Math.max(max, value);
        left = Math.min(left, x);
        right = Math.max(right, x);
        avg += (value - avg) / all.length;
      }
      // Keep endpoints and both extrema per bucket. Statistics use the original valid data.
      let sample = all;
      if (all.length > limit) {
        sample = [all[0]];
        const size = Math.ceil((all.length - 2) / Math.floor((limit - 2) / 2));
        const key = scatter ? 'y' : 'value';
        for (let i = 1; i < all.length - 1; i += size) {
          let lo = i, hi = i;
          for (let j = i + 1; j < Math.min(i + size, all.length - 1); j++) {
            if (all[j][key] < all[lo][key]) lo = j;
            if (all[j][key] >= all[hi][key]) hi = j;
          }
          sample.push(all[Math.min(lo, hi)]);
          if (hi !== lo) sample.push(all[Math.max(lo, hi)]);
        }
        sample.push(all.at(-1));
      }
      return { all, sample, min, max, left, right, avg, skipped: input.length - all.length };
    }

    function CartesianChart({ chartType = 'line', title, description, series: rawSeries, points: rawPoints, unit = '', xAxisTitle = '' }) {
      const stageRef = useRef(null);
      const containerW = useContainerWidth(stageRef, 640);
      const [hoverIdx, setHoverIdx] = useState(null);
      const gradId = useMemo(() => 'dgen_area_' + Math.random().toString(36).slice(2, 9), []);

      const isScatter = chartType === 'scatter';
      const svgW = Math.max(containerW, 280);
      const svgH = svgW < 460 ? 205 : 232;

      const source = isScatter ? rawPoints : rawSeries;
      const limit = chartType === 'bar' ? Math.min(600, Math.max(20, Math.floor(svgW / 5))) : Math.min(1200, svgW * 2);
      const plot = useMemo(() => preparePlot(Array.isArray(source) ? source : [], isScatter, limit), [source, isScatter, limit]);
      const series = isScatter ? EMPTY_DATA : plot.sample;
      const points = isScatter ? plot.sample : EMPTY_DATA;
      const yScale = useMemo(() => computeNiceScale(plot.min, plot.max), [plot.min, plot.max]);
      const xScale = useMemo(() => isScatter ? computeNiceScale(plot.left, plot.right) : null, [isScatter, plot.left, plot.right]);

      const maxTickWidth = useMemo(
        () => Math.max(...yScale.ticks.map((v) => estimateLabelPx(formatChartTick(v), 10.5)), 24),
        [yScale]
      );
      // Keep labels from consuming the plot. Number oversized categories and show a full key below.
      const numbered = !isScatter && series.some(s => estimateLabelPx(s?.label, 11) > Math.min(78, svgW / 4));
      const lastLabelHalf = isScatter ? estimateLabelPx(formatChartTick(xScale.max)) / 2 : numbered ? 16 : Math.ceil(estimateLabelPx(series.at(-1)?.label, 11) / 2);

      const leftX = Math.max(46, Math.ceil(maxTickWidth + 14));
      const rightPad = Math.max(18, lastLabelHalf + 8);
      const topY = 16;
      const bottomPad = 30;
      const baseY = svgH - bottomPad;
      const plotW = Math.max(svgW - leftX - rightPad, 120);
      const plotH = Math.max(baseY - topY, 80);

      const yPos = v => baseY - ((v - yScale.min) / (yScale.max - yScale.min)) * plotH;
      const xPos = v => leftX + ((v - xScale.min) / (xScale.max - xScale.min)) * plotW;
      const zeroY = yPos(0);
      const plottedPoints = useMemo(() => {
        if (isScatter) {
          return points.map((p, idx) => ({
            idx,
            label: p.label || `(${p.x}, ${p.y})`,
            value: Number(p.y) || 0,
            xVal: Number(p.x) || 0,
            color: p.color,
            cx: xPos(p.x), cy: yPos(p.y),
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
          const cy = yPos(val);
          return { idx, label: s?.label ?? String(idx + 1), value: val, color: s?.color, cx, cy };
        });
      }, [isScatter, points, series, chartType, leftX, baseY, plotW, plotH, xScale, yScale]);

      const visibleXIndices = useMemo(() => {
        const set = new Set();
        if (isScatter || plottedPoints.length === 0) return set;
        const n = plottedPoints.length;
        const minGap = 16;
        const widths = plottedPoints.map((p) => estimateLabelPx(numbered ? p.idx + 1 : p.label, 11));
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
      }, [isScatter, plottedPoints, numbered]);

      const rows = chartType === 'bar' && series.length <= 30 && (numbered || visibleXIndices.size < series.length);
      const suffix = rows && unit && estimateLabelPx(unit,12) < 48 ? unit : '';
      const stats = useMemo(() => {
        if (isScatter || rows || series.length === 0) return null;
        return {
          latestText: formatChartTick(plot.all.at(-1).value),
          avgText: formatChartTick(Math.abs(plot.avg) < 0.01 ? plot.avg : Number(plot.avg.toFixed(2))),
          peakText: formatChartTick(plot.max || plot.all.reduce((v,p) => Math.max(v,p.value), -Infinity)),
        };
      }, [isScatter, rows, plot]);

      const linePath = useMemo(() => {
        if (isScatter || chartType === 'bar' || plottedPoints.length === 0) return '';
        const coords = plottedPoints.map((p) => ({ x: p.cx, y: p.cy }));
        return buildSmoothLinePath(coords, topY, baseY);
      }, [isScatter, chartType, plottedPoints, topY, baseY]);

      const areaPath = useMemo(() => {
        if (!linePath || plottedPoints.length === 0) return '';
        const first = plottedPoints[0];
        const last = plottedPoints[plottedPoints.length - 1];
        return `${linePath} L ${last.cx.toFixed(2)} ${zeroY.toFixed(2)} L ${first.cx.toFixed(2)} ${zeroY.toFixed(2)} Z`;
      }, [linePath, plottedPoints, zeroY]);

      const handleMouseMove = (e) => {
        const el = stageRef.current;
        if (!el || plottedPoints.length === 0) return;
        const rect = el.getBoundingClientRect();
        const relX = (e.clientX - rect.left) * svgW / rect.width;
        const relY = (e.clientY - rect.top) * svgH / rect.height;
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
      const barW = chartType === 'bar' ? Math.max(Math.min((barBandW / Math.max(series.length, 1)) * 0.48, 56), 1) : 0;

      if (!plot.all.length) return h('div', { className: 'dgen-fallback-box', role: 'status' },
        title && h('strong', null, title), h('div', null, '没有可绘制的有效数据')
      );
      return h('div', { className: 'dgen-chart-block' },
        plot.skipped > 0 && h('small', null, '已略过 ' + plot.skipped + ' 条无效数据'),
        plot.sample !== plot.all && h('small', null, '已抽样显示 ' + plot.sample.length + ' / ' + plot.all.length + ' 个点，统计使用全部有效数据。'),
        (title || stats) && h('div', { className: 'dgen-chart-head' },
          title ? h('h3', { className: 'dgen-node-title' }, title) : h('span'),
          stats && h('div', { className: 'dgen-chart-stats' },
            chartType !== 'bar' && h('span', null, '当前 ', h('strong', null, `${stats.latestText}${unit ? ` ${unit}` : ''}`)),
            h('span', null, '均值 ', h('strong', null, stats.avgText)),
            h('span', null, '峰值 ', h('strong', null, stats.peakText))
          )
        ),
        description && h('p', { className: 'dgen-node-desc', style: { margin: '0 0 4px' } }, description),
        unit && !suffix && h('div', { className: 'dgen-node-desc' }, unit),
        h('div', {
          className: 'dgen-chart-stage' + (rows ? ' dgen-bar-rows' : ''),
          ref: stageRef,
          onMouseMove: rows ? undefined : handleMouseMove,
          onMouseLeave: () => setHoverIdx(null),
        },
          !rows && activePt && h('div', {
            className: 'dgen-chart-tooltip',
            style: { left: `${Math.max(8, Math.min(activePt.cx - 56, containerW - 228))}px` }
          },
            h('div', { style: { fontWeight: 600, marginBottom: '2px', color: 'var(--dsw-alias-label-secondary)' } }, numbered ? '#' + (activePt.idx + 1) : activePt.label),
            h('div', { style: { fontWeight: 700, fontVariantNumeric: 'tabular-nums' } },
              isScatter ? `X: ${activePt.xVal} · Y: ${formatChartTick(activePt.value)}${unit ? ` ${unit}` : ''}` : `${formatChartTick(activePt.value)}${unit ? ` ${unit}` : ''}`
            )
          ),
          rows ? h(BarRows, { series, width:svgW, scale:yScale, suffix }) : h('svg', { viewBox: `0 0 ${svgW} ${svgH}`, width: svgW, height: svgH, style: { width: '100%', height: `${svgH}px`, display: 'block', overflow: 'visible' } },
            (chartType === 'area' || chartType === 'line') && h('defs', null,
              h('linearGradient', { id: gradId, x1: '0', y1: '0', x2: '0', y2: '1' },
                h('stop', { offset: '0%', stopColor: 'var(--dsw-alias-state-business-primary,#3b82f6)', stopOpacity: chartType === 'area' ? 0.34 : 0.16 }),
                h('stop', { offset: '100%', stopColor: 'var(--dsw-alias-state-business-primary,#3b82f6)', stopOpacity: 0.01 })
              )
            ),
            yScale.ticks.map((val, i) => {
              const y = yPos(val);
              return h('g', { key: i },
                h('line', { x1: leftX, y1: y, x2: leftX + plotW, y2: y, stroke: 'var(--dsw-alias-border-l4)', strokeDasharray: val === 0 ? 'none' : '3 3', strokeWidth: 1 }),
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
              const hVal = Math.abs(zeroY - p.cy);
              const isActive = hoverIdx === p.idx;
              return h('rect', {
                key: p.idx,
                x: p.cx - barW / 2,
                y: Math.min(zeroY, p.cy),
                width: barW,
                height: hVal,
                rx: 4,
                fill: p.color || 'var(--dsw-alias-state-business-primary,#3b82f6)',
                opacity: hoverIdx !== null && !isActive ? 0.55 : 1,
                style: { transition: 'opacity .14s ease', cursor: 'pointer' }
              });
            }),
            isScatter && xScale && xScale.ticks.map((tVal, ti) => {
              const tx = xPos(tVal);
              const gap = plotW / (xScale.ticks.length - 1);
              const stride = Math.ceil((Math.max(...xScale.ticks.map(v => estimateLabelPx(formatChartTick(v)))) + 10) / gap);
              if (ti && ti !== xScale.ticks.length - 1 && (ti % stride || ti + stride >= xScale.ticks.length)) return null;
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
                  h('text', { x: p.cx, y: baseY + 18, textAnchor: 'middle', fill: isActive ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)', fontSize: 10.5, fontWeight: isActive ? 600 : 400 }, numbered ? p.idx + 1 : p.label)
                )
              );
            }),
          )
        ),
        xAxisTitle && h('div', { className: 'dgen-node-desc', style: { textAlign: 'right' } }, xAxisTitle),
        !rows && (numbered || (!isScatter && visibleXIndices.size < plottedPoints.length)) && h('details', { className: 'dgen-chart-data', open: numbered },
          h('summary', null, '查看图中数据'),
          h('ol', null, plottedPoints.map(p => h('li', { key: p.idx }, String(p.label) + ' · ' + p.value)))
        )
      );
    }
