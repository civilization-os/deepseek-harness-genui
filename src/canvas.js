    function readHostThemeVars(isDark = false) {
      const darkDefaults = {
        '--dsw-alias-bg-layer-1': '#18181b',
        '--dsw-alias-bg-layer-2': '#232327',
        '--dsw-alias-bg-layer-3': '#2c2c32',
        '--dsw-alias-label-primary': '#f4f4f5',
        '--dsw-alias-label-secondary': '#a1a1aa',
        '--dsw-alias-label-tertiary': '#71717a',
        '--dsw-alias-border-l3': 'rgba(255,255,255,0.14)',
        '--dsw-alias-border-l4': 'rgba(255,255,255,0.08)',
        '--dsw-alias-state-business-primary': '#3b82f6',
        '--dsw-alias-state-success-primary': '#22c55e',
        '--dsw-alias-state-warn-primary': '#f59e0b',
        '--dsw-alias-state-error-primary': '#ef4444',
      };
      const lightDefaults = {
        '--dsw-alias-bg-layer-1': '#ffffff',
        '--dsw-alias-bg-layer-2': '#f8fafc',
        '--dsw-alias-bg-layer-3': '#f1f5f9',
        '--dsw-alias-label-primary': '#0f172a',
        '--dsw-alias-label-secondary': '#475569',
        '--dsw-alias-label-tertiary': '#64748b',
        '--dsw-alias-border-l3': 'rgba(15,23,42,0.14)',
        '--dsw-alias-border-l4': 'rgba(15,23,42,0.08)',
        '--dsw-alias-state-business-primary': '#2563eb',
        '--dsw-alias-state-success-primary': '#16a34a',
        '--dsw-alias-state-warn-primary': '#d97706',
        '--dsw-alias-state-error-primary': '#dc2626',
      };
      const out = { ...(isDark ? darkDefaults : lightDefaults) };
      if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return out;
      const targets = [
        document.documentElement,
        document.body,
        typeof document.querySelector === 'function' ? document.querySelector('[data-ds-dark-theme]') : null,
      ].filter(Boolean);
      for (const el of targets) {
        const cs = getComputedStyle(el);
        for (let i = 0; i < cs.length; i++) {
          const prop = cs[i];
          if (prop && (prop.startsWith('--dsw-') || prop.startsWith('--ds-') || prop.startsWith('--dsh-'))) {
            const val = cs.getPropertyValue(prop)?.trim();
            if (val) out[prop] = val;
          }
        }
        Object.keys(out).forEach((key) => {
          const val = cs.getPropertyValue(key)?.trim();
          if (val) out[key] = val;
        });
      }
      return out;
    }

    const CANVAS_SEMANTIC_CSS = [
      ':root{--bg:var(--dsw-alias-bg-layer-1);--surface:var(--dsw-alias-bg-layer-2);--surface-subtle:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);--border:var(--dsw-alias-border-l3,var(--dsw-alias-border-l4));--text:var(--dsw-alias-label-primary);--text-secondary:var(--dsw-alias-label-secondary);--text-muted:var(--dsw-alias-label-tertiary);--primary:var(--dsw-alias-state-business-primary,#3b82f6);--success:var(--dsw-alias-state-success-primary,#22c55e);--warn:var(--dsw-alias-state-warn-primary,#f59e0b);--danger:var(--dsw-alias-state-error-primary,#ef4444);--radius:var(--dsw-radius-md,10px);--radius-sm:var(--dsw-radius-sm,6px)}',
      '*{box-sizing:border-box}',
      'html,body{margin:0;padding:0;background:transparent;color:var(--text);font-family:var(--dsw-font-sans,system-ui,-apple-system,sans-serif);font-size:13px;line-height:1.5;overflow-x:hidden;-webkit-font-smoothing:antialiased}',
      '.g-card{background:var(--surface);border:0.5px solid var(--border);border-radius:var(--radius);padding:12px 14px}',
      '.g-panel{background:var(--surface-subtle);border:0.5px solid var(--border);border-radius:var(--radius-sm);padding:10px 12px}',
      '.g-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
      '.g-between{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
      '.g-col{display:flex;flex-direction:column;gap:10px}',
      '.g-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}',
      '.g-title{margin:0;font-size:14px;font-weight:650;color:var(--text)}',
      '.g-muted{font-size:12px;color:var(--text-secondary)}',
      '.g-caption{font-size:11px;color:var(--text-muted)}',
      '.g-badge{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;background:color-mix(in srgb,var(--primary) 14%,transparent);color:var(--primary);border:0.5px solid color-mix(in srgb,var(--primary) 30%,transparent)}',
      '.g-badge.success{background:color-mix(in srgb,var(--success) 14%,transparent);color:var(--success);border-color:color-mix(in srgb,var(--success) 30%,transparent)}',
      '.g-badge.warn{background:color-mix(in srgb,var(--warn) 14%,transparent);color:var(--warn);border-color:color-mix(in srgb,var(--warn) 30%,transparent)}',
      '.g-badge.danger{background:color-mix(in srgb,var(--danger) 14%,transparent);color:var(--danger);border-color:color-mix(in srgb,var(--danger) 30%,transparent)}',
      '.g-btn{appearance:none;border:0.5px solid var(--border);background:var(--surface);color:var(--text);border-radius:var(--radius-sm);padding:6px 12px;font:inherit;font-size:12px;font-weight:550;cursor:pointer;transition:border-color .15s,background-color .15s,transform .12s}',
      '.g-btn:hover{border-color:var(--primary);background:var(--surface-subtle)}',
      '.g-btn:active{transform:scale(.97)}',
      '.g-btn-primary{border-color:var(--primary);background:var(--primary);color:#fff}',
      '.g-btn-primary:hover{filter:brightness(1.08);background:var(--primary)}',
      '.g-input{width:100%;padding:7px 10px;border:0.5px solid var(--border);border-radius:var(--radius-sm);background:var(--bg);color:var(--text);font:inherit;font-size:12.5px;outline:none}',
      '.g-input:focus{border-color:var(--primary)}',
      '.g-range{width:100%;accent-color:var(--primary);cursor:pointer}',
      '.g-bar-track{height:6px;width:100%;border-radius:999px;background:color-mix(in srgb,var(--text) 10%,transparent);overflow:hidden}',
      '.g-bar-fill{height:100%;border-radius:999px;background:var(--primary);transition:width .25s ease}',
      '.g-bar-fill.success{background:var(--success)}.g-bar-fill.danger{background:var(--danger)}',
    ].join('');

    function GenuiCanvasWidget({ html = '', css = '', js = '', title, description, height = 280, maxHeight = 760, widgetId, context }) {
      const [result, setResult] = useState(null);
      const iframeRef = useRef(null);
      const resolvedId = useMemo(() => widgetId || ('canvas_' + Math.random().toString(36).slice(2, 9)), [widgetId]);
      const [frameHeight, setFrameHeight] = useState(() => Math.min(Math.max(Number(height) || 280, 140), Number(maxHeight) || 760));
      const [themeEpoch, setThemeEpoch] = useState(0);

      useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const handleMsg = (event) => {
          if (event.source !== iframeRef.current?.contentWindow) return;
          const data = event.data;
          if (!data || data.source !== 'dsh-genui-canvas' || data.widgetId !== resolvedId) return;
          if (data.type === 'resize' && Number.isFinite(data.height) && data.height > 0) {
            const clamped = Math.min(Math.max(Math.ceil(data.height) + 4, 140), Number(maxHeight) || 760);
            setFrameHeight(clamped);
          } else if (data.type === 'emit' && typeof data.actionId === 'string') {
            if (context?.dispatchEvent) context.dispatchEvent(data.actionId, data.payload ?? {}, 'action');
            else setResult({ uiId: resolvedId, componentId: 'canvas', event: data.actionId, payload: data.payload ?? {} });
          }
        };
        window.addEventListener('message', handleMsg);

        const mql = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
        const bumpTheme = () => setThemeEpoch((n) => n + 1);
        if (mql && typeof mql.addEventListener === 'function') mql.addEventListener('change', bumpTheme);
        return () => {
          window.removeEventListener('message', handleMsg);
          if (mql && typeof mql.removeEventListener === 'function') mql.removeEventListener('change', bumpTheme);
        };
      }, [resolvedId, maxHeight, context]);

      const srcDoc = useMemo(() => {
        const isDark = isHostDarkTheme();
        const themeVars = readHostThemeVars(isDark);
        const varDecl = Object.entries(themeVars).map(([k, v]) => `${k}:${v};`).join('');
        const safeUserCss = String(css || '').replace(/<\/style/gi, '<\\/style');
        const safeUserJs = String(js || '').replace(/<\/script/gi, '<\\/script');
        const safeHtml = String(html || '');
        const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;";
        const bootstrap = `(function(){var id=${JSON.stringify(resolvedId)};window.genui={emit:function(a,p){window.parent.postMessage({source:'dsh-genui-canvas',widgetId:id,type:'emit',actionId:String(a||'action'),payload:p===undefined?{}:p},'*');}};function report(){var h=Math.max(document.documentElement.scrollHeight||0,document.body?document.body.scrollHeight:0);if(h>0)window.parent.postMessage({source:'dsh-genui-canvas',widgetId:id,type:'resize',height:h},'*');}if(typeof ResizeObserver==='function'){new ResizeObserver(report).observe(document.documentElement);}window.addEventListener('load',report);setTimeout(report,60);})();`;
        return `<!doctype html><html${isDark ? ' data-ds-dark-theme="true"' : ''}><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><style>:root{color-scheme:${isDark ? 'dark' : 'light'};${varDecl}}${CANVAS_SEMANTIC_CSS}${safeUserCss}</style></head><body>${safeHtml}<script>${bootstrap}<\/script>${safeUserJs ? `<script>${safeUserJs}<\/script>` : ''}</body></html>`;
      }, [html, css, js, resolvedId, themeEpoch]);

      return h('div', { className: 'dgen-canvas-shell' },
        (title || description) && h('div', { className: 'dgen-canvas-head' },
          h('span', null, title || '交互画布'),
          description && h('span', { style: { fontWeight: 400, fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } }, description)
        ),
        h('iframe', {
          ref: iframeRef,
          className: 'dgen-canvas-frame',
          sandbox: 'allow-scripts',
          srcDoc,
          title: title || 'GenUI Canvas',
          style: { height: `${frameHeight}px` }
        }),
        result && h(ActionPreview, { result, dismiss: () => setResult(null) })
      );
    }
