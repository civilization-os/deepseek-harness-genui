    function useControlValue(context, value) {
      const controls = context?.controls;
      const id = context?.componentId;
      useEffect(() => {
        if (!controls || !id) return;
        controls.set(id, value);
        return () => { controls.delete(id); };
      }, [controls, id, value]);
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
      useControlValue(context, val);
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
      useControlValue(context, val);
      useEffect(() => {
        setVal(value ?? (typeof options[0] === 'object' ? options[0]?.value : options[0]) ?? '');
      }, [value, JSON.stringify(options)]);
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
      useControlValue(context, isOn);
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
      useControlValue(context, val);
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
      useControlValue(context, date);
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
