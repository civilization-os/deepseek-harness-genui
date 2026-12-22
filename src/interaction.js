    function choiceMessage(title, labels) {
      return [title, '我选择了「' + labels.join('、') + '」，请按这个选择继续分析。'].filter(Boolean).join('\n');
    }

    // Only explicit choice confirmations can use this path. Never infer the
    // destination from the active window, the model payload or a "default" tab.
    function scopedConversation(sessionId) {
      if (!conversationScope || !sessionId || sessionId === 'default') return null;
      try {
        // DSH 0.3 creates a separate injection context for the addressed session.
        const session = conversationScope.sessions.scope(sessionId);
        const conversation = typeof session.get === 'function' ? session.get('conversation') : session.conversation;
        return typeof conversation?.send === 'function' ? conversation : null;
      } catch { return null; }
    }

    // A local result is never proof of delivery or authorization.
    function ActionPreview({ result, dismiss }) {
      const [status, setStatus] = useState('');
      const [manual, setManual] = useState(false);
      const { title, event, componentId, payload, uiId } = result;
      let data;
      try { data = JSON.stringify(payload) ?? 'null'; }
      catch { return h('div', { role: 'alert' }, '结果无法序列化，请检查组件数据。'); }
      if (data.length > 32000) return h('div', { role: 'alert' }, '结果过长，请缩小选择范围。');
      const summary = result.type === 'choice' ? payload.labels.join('、')
        : result.type === 'checklist' ? payload.completed + ' / ' + payload.total + ' 项完成 · ' + payload.labels.join('、')
        : result.type === 'approval' ? (payload.decision === 'approved' ? '同意' : '拒绝') + ' · 尚未执行'
        : result.type === 'form' ? Object.entries(payload).map(([key, val]) =>
            (result.labels[key] || key) + '　' + String(val ?? '')).join('\n')
        : result.type === 'button' ? [title, ...Object.entries(payload.values).map(([key,val]) => key + '　' + val)].join('\n')
        : '';
      const message = result.type === 'choice' && event === 'choice_submit'
        ? choiceMessage(title, payload.labels)
        : ['请根据以下 GenUI 交互结果继续分析。', title,
        '卡片 ' + uiId + ' · 组件 ' + componentId + ' · ' + event, data].filter(Boolean).join('\n');
      const copy = async () => {
        try { await navigator.clipboard.writeText(message); setStatus('已复制'); }
        catch { setManual(true); setStatus('请手动复制下方内容'); }
      };
      const fill = async () => {
        try { setStatus(await insertRepairDraft(message, '结果')); }
        catch { setStatus('无法填入，请复制结果。'); }
      };
      return h('section', { className: 'dgen-result', 'aria-label': '交互结果' },
        h('div', { className: 'dgen-result-head' },
          h('strong', null, '结果预览'),
          h('span', { role: 'status' }, status || '尚未发送'),
          actionButton('关闭', dismiss)
        ),
        summary && !manual && h('div', { className: 'dgen-summary' }, summary),
        manual ? h('pre', null, message) : h('details', { open: !summary },
          h('summary', null, '查看将填入的内容'), h('pre', null, message)
        ),
        h('div', { className: 'dgen-actions' },
          actionButton('复制结果', copy),
          h('button', { type: 'button', className: 'dgen-btn-primary', onClick: fill }, '填入对话')
        )
      );
    }

    function SafeRendererHost({ renderer: RendererComp, node, context, hideTitle }) {
      const [result, setResult] = useState(null);
      // An unrelated board refresh must not invalidate another component's result.
      const source = useRef(null);
      useEffect(() => {
        if (result && JSON.stringify(source.current) !== JSON.stringify(node.props)) setResult(null);
      }, [node.props, result]);
      const childContext = useMemo(() => ({
        ...context,
        componentId: node.id,
        dismiss: () => setResult(null),
        dispatchEvent(event, payload, category = 'local') {
          const detail = {
            protocol: 'agent-genui-event', version: '1.0',
            type: node.type,
            labels: node.type === 'form' ? Object.fromEntries(node.props.fields.map(f => [f.name, f.label])) : undefined,
            eventId: 'evt_' + Math.random().toString(36).slice(2),
            uiId: context.uiId, componentId: node.id, event, payload, category,
            title: String(node.props?.title || node.props?.label || ''),
            timestamp: new Date().toISOString(),
          };
          source.current = node.props;
          if (category !== 'local' || /_inspect$/.test(event)) setResult(detail);
          else setResult(null);
          context.onEvent?.(detail);
        },
      }), [context, node]);
      const props = hideTitle ? { ...node.props, title:undefined } : node.props || {};
      const content = RendererComp.__isReactComponent
        ? h(RendererComp, { ...props, context: childContext })
        : RendererComp(props, childContext);
      if (!['form','button','choice','checklist','approval','timeline','taskPlan','canvas','html','widget','chart'].includes(node.type)) return content;
      return h('div', { className: 'dgen-interactive' }, content,
        result && h(ActionPreview, { key: result.eventId, result, dismiss: childContext.dismiss })
      );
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
    function ApprovalCard({ title, summary, description, reason, command, target, riskLevel = 'high', impact, approveLabel = '同意', rejectLabel = '拒绝操作', action = 'approval_decision', context }) {
      const [decision, setDecision] = useState('');
      useEffect(() => setDecision(''), [command, target, riskLevel, action]);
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
              ? h('span', { style: { color: 'var(--dsw-alias-state-success-primary,#22c55e)', fontWeight: 650 } }, '已选择同意，未执行')
              : decision === 'rejected'
                ? h('span', { style: { color: 'var(--dsw-alias-state-error-primary,#f25a5a)', fontWeight: 650 } }, '已选择拒绝，未执行')
                : '仅记录你的选择，不会执行命令'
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
    function ChecklistCard({ title, description, items = [], confirmLabel = '整理结果', context }) {
      const [checkedMap, setCheckedMap] = useState(() => {
        const init = {};
        items.forEach((it, idx) => { init[it.id ?? idx] = Boolean(it.checked); });
        return init;
      });
      const [submitted, setSubmitted] = useState(false);

      useEffect(() => {
        const next = {};
        items.forEach((it, idx) => { next[it.id ?? idx] = Boolean(it.checked); });
        setCheckedMap(next);
        setSubmitted(false);
      }, [JSON.stringify(items)]);

      const doneCount = items.filter((it, idx) => checkedMap[it.id ?? idx]).length;
      const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;
      const missingRequired = items.filter((it, idx) => it.required && !checkedMap[it.id ?? idx]).length;

      const toggle = (key, it) => {
        const nextVal = !checkedMap[key];
        setCheckedMap((prev) => ({ ...prev, [key]: nextVal }));
        setSubmitted(false);
        context?.dispatchEvent?.('checklist_toggle', { itemId: key, label: it.label, checked: nextVal }, 'local');
      };

      const handleSubmit = () => {
        setSubmitted(true);
        const checkedIds = items.flatMap((it, idx) => checkedMap[it.id ?? idx] ? [it.id ?? idx] : []);
        context?.dispatchEvent?.('checklist_submit', { completed: doneCount, total: items.length, checkedIds, labels: items.filter((it, i) => checkedMap[it.id ?? i]).map(it => it.label || it.title) }, 'agent');
      };

      if (!items.length) return emptyVisual(title || '检查清单');
      return h('div', { className:'dgen-checklist-card' },
        h('div', {className:'dgen-check-head'},
          h('h3',{className:'dgen-node-title'},title || '检查清单'),
          h('span',{role:'status'},doneCount + ' / ' + items.length + ' 已完成')
        ),
        description && h('p',{className:'dgen-node-desc'},description),
        h('div',{className:'dgen-check-track','aria-hidden':true},h('div',{style:{width:pct+'%'}})),
        h('div', {className:'dgen-check-items'},
          items.map((it, idx) => {
            const key = it.id ?? idx;
            const isChecked = Boolean(checkedMap[key]);
            return h('label', { key, className: 'dgen-checklist-item' + (isChecked ? ' checked' : '') },
              h('input', {
                type: 'checkbox',
                checked: isChecked,
                onChange: () => toggle(key, it),
                'aria-required':Boolean(it.required)
              }),
              h('span', {className:'dgen-check-text'},
                h('span',null,renderSimpleInline(it.label || it.title || '')),
                it.required && h('span',{className:'dgen-required'},'必选'),
                it.tag && h('span',{className:'dgen-version-badge'},it.tag),
                it.note && h('span',{className:'dgen-node-desc'},it.note)
              )
            );
          })
        ),
        confirmLabel && h('div', {className:'dgen-action-row'},
          h('span',{className:'dgen-node-desc'},submitted ? '已整理核验结果' : missingRequired ? '还需完成 ' + missingRequired + ' 项必选检查' : ''),
          h('button', {
            type: 'button',
            className: 'dgen-btn-primary',
            disabled: Boolean(missingRequired),
            onClick: handleSubmit
          }, confirmLabel)
        )
      );
    }

    /**
     * Component: ChoiceCard (Interactive Single/Multi Selection Card)
     */
    function ChoiceCard({ title, description, options = [], multiple = false, layout = 'grid', defaultSelected, minSelect, maxSelect, confirmLabel, instantSubmit = false, submitAction, action, context }) {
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

      const [delivery, setDelivery] = useState('idle');
      const locked = useRef(false);
      const direct = !instantSubmit && (!action || action.type === 'agent');
      const emitSelection = async (nextIds, confirmed = false) => {
        if (locked.current) return;
        const chosen = normalizedOptions.filter((o) => nextIds.includes(o.id));
        if (chosen.some(o => o.disabled) || chosen.length !== nextIds.length) return;
        if (confirmed && direct) {
          const conversation = scopedConversation(context?.sessionId);
          if (conversation) {
            locked.current = true;
            setDelivery('pending');
            context.dismiss?.();
            try {
              await conversation.send(choiceMessage(title, chosen.map(o => o.label)));
              setDelivery('sent');
              return;
            } catch {
              locked.current = false;
              setDelivery('failed');
            }
          } else setDelivery('unavailable');
        }
        context?.dispatchEvent?.(submitAction || 'choice_submit', {
          multiple: Boolean(multiple),
          selectedIds: chosen.map((o) => o.id),
          values: chosen.map((o) => o.value),
          labels: chosen.map((o) => o.label),
        }, 'agent');
      };

      const toggleOption = (opt) => {
        if (opt.disabled || delivery === 'pending') return;
        if (!multiple && delivery === 'sent' && selectedIds.includes(opt.id)) return;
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
        locked.current = false;
        setDelivery('idle');
        setSelectedIds(nextIds);
        context?.dispatchEvent?.('choice_change', { optionId: opt.id, label: opt.label, selectedIds: nextIds }, 'local');
        if (!multiple && instantSubmit) {
          emitSelection(nextIds);
        }
      };

      const minRequired = typeof minSelect === 'number' ? minSelect : 1;
      const canSubmit = selectedIds.length >= Math.max(1, minRequired) &&
        (!multiple ? selectedIds.length === 1 : selectedIds.length <= (maxSelect ?? Infinity)) &&
        new Set(selectedIds).size === selectedIds.length &&
        selectedIds.every(id => normalizedOptions.filter(o => o.id === id).length === 1 && normalizedOptions.some(o => o.id === id && !o.disabled));
      const hint = {
        pending: '正在提交到当前会话…',
        sent: 'DSH 已接收，可重新选择',
        failed: '未确认送达，请检查对话后再重试。',
        unavailable: '当前无法直发，可手动填入对话。',
      }[delivery];


      return h('div', { className: 'dgen-choice-card' },
        h('div', { className: 'dgen-node-card-head', style: { marginBottom: '2px' } },
          h('h3', { className: 'dgen-node-title' }, title || (multiple ? '请选择（可多选）' : '请选择一项')),
          multiple && h('span', { className: 'dgen-version-badge' }, `已选 ${selectedIds.length} 项`)
        ),
        description && h('p', { className: 'dgen-node-desc' }, description),
        h('div', {
          className: layout === 'list' ? 'dgen-choice-list' : 'dgen-choice-grid',
          role: multiple ? 'group' : 'radiogroup',
          'aria-label': title || (multiple ? '多选' : '单选'),
          onKeyDown: multiple ? undefined : e => {
            const move = { ArrowLeft:-1, ArrowUp:-1, ArrowRight:1, ArrowDown:1 }[e.key];
            if (!move || e.altKey || e.ctrlKey || e.metaKey) return;
            const group = [...e.currentTarget.querySelectorAll('button:enabled')];
            const index = group.indexOf(e.target);
            if (index < 0 || group.length < 2) return;
            e.preventDefault();
            const next = group[(index + move + group.length) % group.length];
            next.focus();
            next.click();
          },
        },
          normalizedOptions.map((opt) => {
            const isSelected = selectedIds.includes(opt.id);
            return h('button', {
              key: opt.id,
              type: 'button',
              role: multiple ? 'checkbox' : 'radio',
              'aria-checked': isSelected,
              disabled: Boolean(opt.disabled) || delivery === 'pending',
              className: 'dgen-choice-opt' + (isSelected ? ' selected' : '') + (opt.disabled ? ' disabled' : ''),
              onClick: () => toggleOption(opt),
            },
              multiple
                ? h('span', { className:'dgen-choice-indicator checkbox', 'aria-hidden':true }, isSelected ? '✓' : '')
                : h('svg', { className:'dgen-radio', width:16, height:16, viewBox:'0 0 16 16', 'aria-hidden':true },
                    h('circle', { cx:8, cy:8, r:isSelected ? 5.5 : 7, fill:'none', stroke:'currentColor', strokeWidth:isSelected ? 5 : 1.4 })
                  ),
              h('div', { style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                  opt.icon && h('span', null, opt.icon),
                  h('span', { style: { fontSize: '13px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, opt.label),
                  opt.badge && h('span', { className: 'dgen-version-badge' }, opt.badge)
                ),
                opt.description && h('span', { style: { fontSize: '12px', lineHeight: '1.5', color: 'var(--dsw-alias-label-secondary)' } }, opt.description)
              )
            );
          })
        ),
        (!instantSubmit || multiple) && h('div', { className:'dgen-choice-footer' },
          h('span', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } },
            h('span', { role: 'status' }, hint || (canSubmit || !multiple ? (direct && context?.sessionId ? '确认后发送到本会话' : '确认后预览结果') : `请至少选择 ${Math.max(1, minRequired)} 项`))
          ),
          h('button', {
            type: 'button',
            className: 'dgen-btn-primary',
            disabled: !canSubmit || delivery === 'pending' || delivery === 'sent',
            onClick: () => emitSelection(selectedIds, true),
          }, delivery === 'pending' ? '发送中…' : delivery === 'sent' ? '已发送' :
            delivery === 'failed' ? '重试发送' : confirmLabel || '确认选择')
        )
      );
    }
