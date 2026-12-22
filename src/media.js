    /**
     * Component: SafeImage (CSP-Safe, Non-Blocking, Error-Fallback & Lightbox Zoom)
     */
    function SafeImage({ src, alt, caption, aspectRatio, width, height, preview = true }) {
      const [status, setStatus] = useState('loading'); // 'loading' | 'loaded' | 'error'
      const [modalOpen, setModalOpen] = useState(false);

      const isSafeUrl = useMemo(() => {
        if (!src || typeof src !== 'string') return false;
        const clean = src.trim().toLowerCase();
        return clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:image/') || clean.startsWith('/') || clean.startsWith('./');
      }, [src]);

      return h('div', { className: 'dgen-image-card' },
        h('div', {
          className: 'dgen-image-wrap',
          style: {
            aspectRatio: aspectRatio || 'auto',
            maxHeight: '360px',
            width: width || '100%',
          }
        },
          !isSafeUrl || status === 'error' ? (
            h('div', { className: 'dgen-image-placeholder dgen-image-error' },
              h('span', { style: { fontSize: '24px' } }, '🖼️'),
              h('strong', null, '图片无法加载或协议不安全'),
              h('p', { style: { margin: 0, fontSize: '11px', opacity: 0.8 } }, src ? (src.length > 50 ? src.slice(0, 50) + '...' : src) : '未提供有效图片地址')
            )
          ) : (
            h(React.Fragment, null,
              status === 'loading' && h('div', { className: 'dgen-image-placeholder' },
                h('span', { className: 'dgen-spinner' }),
                h('span', null, '图片载入中...')
              ),
              h('img', {
                src,
                alt: alt || 'GenUI 图片展示',
                className: 'dgen-image-img',
                style: { display: status === 'loading' ? 'none' : 'block' },
                onLoad: () => setStatus('loaded'),
                onError: () => {
                  console.warn('[GenUI Image] Load failed gracefully:', src);
                  setStatus('error');
                },
                onClick: () => {
                  if (preview && status === 'loaded') setModalOpen(true);
                }
              })
            )
          )
        ),
        caption && h('div', { className: 'dgen-image-caption' }, caption),
        modalOpen && h('div', {
          className: 'dgen-image-lightbox',
          onClick: () => setModalOpen(false)
        },
          h('img', { src, alt: alt || '大图预览' }),
          h('div', {
            style: {
              position: 'absolute',
              top: '20px',
              right: '24px',
              color: '#fff',
              fontSize: '28px',
              cursor: 'pointer',
              fontWeight: 300
            }
          }, '✕')
        )
      );
    }

    /**
     * Component: ImageGallery (Thumbnails, Counter & Lightbox)
     */
    function ImageGallery({ items = [], title }) {
      const [currentIndex, setCurrentIndex] = useState(0);
      if (!items?.length) return emptyVisual(title || '图库');
      const safeItems = items;
      const current = safeItems[currentIndex] || safeItems[0];

      return h('div', { className: 'dgen-gallery-block' },
        h('div', { className: 'dgen-node-card-head' },
          h('h3', { className: 'dgen-node-title' }, title || '图库'),
          safeItems.length > 1 && h('span', { className: 'dgen-version-badge' }, (currentIndex < safeItems.length ? currentIndex + 1 : 1) + ' / ' + safeItems.length)
        ),
        h(SafeImage, {
          src: current.src,
          alt: current.title,
          caption: current.caption || current.title,
          aspectRatio: '16/9'
        }),
        safeItems.length > 1 && h('div', { className: 'dgen-gallery-thumbs' },
          safeItems.map((it, idx) =>
            h('div', {
              key: idx,
              className: 'dgen-gallery-thumb' + (idx === currentIndex ? ' active' : ''),
              onClick: () => setCurrentIndex(idx)
            },
              h('img', { src: it.src, alt: it.title || ('图 ' + (idx + 1)) })
            )
          )
        )
      );
    }

    function MediaPlayer({ kind, src, poster, title, duration, author }) {
      const video = kind === 'video';
      const label = title || (video ? '视频' : '音频');
      const url = typeof src === 'string' ? src.trim() : '';
      const [failed, setFailed] = useState(null);
      if (!/^(https?:\/\/|\.?\/)/i.test(url) && !url.toLowerCase().startsWith('data:' + kind + '/')) {
        return emptyVisual(label, '未提供可播放的媒体地址');
      }
      return h('div', { className:'dgen-media-block' },
        h('div', { className:'dgen-node-card-head' },
          h('h3', { className:'dgen-node-title' }, label),
          (author || duration) && h('span',{className:'dgen-node-desc'},[author,duration].filter(Boolean).join(' · '))
        ),
        h(kind, { key:url, src:url, controls:true, preload:'none', poster:video ? poster : undefined,
          style:{width:'100%',maxHeight:'320px'}, onError:()=>setFailed(url), onLoadedData:()=>setFailed(null) }),
        failed === url && h('div', {role:'status'}, '无法播放，请检查媒体地址或格式。')
      );
    }

    function DiffViewer({ title, oldHeader, newHeader, diffText, lines, oldCode, newCode, filename }) {
      const parsedLines = useMemo(() => {
        if (lines && Array.isArray(lines)) return lines;
        if (diffText && typeof diffText === 'string') {
          return diffText.split('\n').map((l, i) => {
            if (l.startsWith('+')) return { type: 'add', content: l.slice(1), oldNum: null, newNum: i + 1 };
            if (l.startsWith('-')) return { type: 'del', content: l.slice(1), oldNum: i + 1, newNum: null };
            return { type: 'same', content: l.startsWith(' ') ? l.slice(1) : l, oldNum: i + 1, newNum: i + 1 };
          });
        }
        if (typeof oldCode === 'string' || typeof newCode === 'string') {
          const oldList = (oldCode || '').split('\n');
          const newList = (newCode || '').split('\n');
          const res = [];
          oldList.forEach((l, i) => res.push({ type: 'del', content: l, oldNum: i + 1, newNum: null }));
          newList.forEach((l, i) => res.push({ type: 'add', content: l, oldNum: null, newNum: i + 1 }));
          return res;
        }
        return [];
      }, [lines, diffText, oldCode, newCode]);

      if (!parsedLines.length) return emptyVisual(title || filename || '代码变更');
      return h('div', { className: 'dgen-diff-card' },
        h('div', { className: 'dgen-node-card-head' },
          h('h3', { className: 'dgen-node-title' }, title || filename || '代码变更'),
          h('div', { style: { display: 'flex', gap: '8px', fontSize: '11px' } },
            h('span', { style: { color: '#dc2626', fontWeight: 600 } }, '- ' + (oldHeader || '原文')),
            h('span', { style: { color: '#16a34a', fontWeight: 600 } }, '+ ' + (newHeader || '修改后'))
          )
        ),
        h('div', { className: 'dgen-diff-box' },
          parsedLines.map((line, idx) =>
            h('div', { key: idx, className: 'dgen-diff-row dgen-diff-' + line.type },
              h('span', { className: 'dgen-diff-num' }, line.type === 'add' ? '+' : line.type === 'del' ? '-' : (line.newNum || line.oldNum || ' ')),
              h('span', { className: 'dgen-diff-content' }, line.content)
            )
          )
        )
      );
    }

    /**
     * Component: JsonViewer (Collapsible Interactive JSON Explorer)
     */
    function JsonViewer({ title, data }) {
      const [collapsed, setCollapsed] = useState({});
      const [copied, setCopied] = useState(false);

      const toggle = (path) => {
        setCollapsed(prev => ({ ...prev, [path]: !prev[path] }));
      };

      const jsonStr = useMemo(() => {
        try {
          return JSON.stringify(data, null, 2);
        } catch (_) {
          return String(data);
        }
      }, [data]);

      const handleCopy = () => {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(jsonStr);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }
      };

      const renderValue = (val, path = 'root', depth = 0) => {
        if (val === null) return h('span', { style: { color: '#a0aec0' } }, 'null');
        if (typeof val === 'boolean') return h('span', { style: { color: '#805ad5', fontWeight: 600 } }, String(val));
        if (typeof val === 'number') return h('span', { style: { color: 'var(--dsw-alias-state-business-primary,#3b82f6)', fontWeight: 600 } }, String(val));
        if (typeof val === 'string') return h('span', { style: { color: '#38a169' } }, '"' + val + '"');

        const isArr = Array.isArray(val);
        const keys = isArr ? val : Object.keys(val);
        const isCollapsed = collapsed[path];

        return h('div', { style: { paddingLeft: depth > 0 ? '16px' : '0' } },
          h('span', {
            style: { cursor: 'pointer', userSelect: 'none', color: 'var(--dsw-alias-label-tertiary)', marginRight: '4px' },
            onClick: () => toggle(path)
          }, isCollapsed ? '▶ ' : '▼ '),
          h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, isArr ? ('Array(' + val.length + ') [') : '{'),
          isCollapsed ? (
            h('span', { style: { color: 'var(--dsw-alias-label-tertiary)', margin: '0 4px', cursor: 'pointer' }, onClick: () => toggle(path) }, '...')
          ) : (
            h('div', null,
              keys.map((k, idx) => {
                const itemKey = isArr ? idx : k;
                const itemVal = isArr ? k : val[k];
                const childPath = path + '.' + itemKey;
                return h('div', { key: idx, style: { lineHeight: '1.6' } },
                  !isArr && h('span', { style: { color: 'var(--dsw-alias-label-primary)', fontWeight: 500 } }, '"' + k + '": '),
                  renderValue(itemVal, childPath, depth + 1)
                );
              })
            )
          ),
          h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, isArr ? ']' : '}')
        );
      };

      if (data === undefined) return emptyVisual(title || 'JSON');

      return h('div', { className: 'dgen-json-card' },
        h('div', { className: 'dgen-node-card-head' },
          h('h3', { className: 'dgen-node-title' }, title || 'JSON'),
          h('button', {
            className: 'dgen-btn-xs',
            onClick: handleCopy
          }, copied ? '✓ 已复制' : '复制 JSON')
        ),
        h('div', {
          style: {
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            fontSize: '11px',
            padding: '10px 12px',
            borderRadius: '6px',
            background: 'var(--dsw-alias-bg-layer-1)',
            border: '1px solid var(--dsw-alias-border-l4)',
            maxHeight: '300px',
            overflowY: 'auto'
          }
        },
          renderValue(data)
        )
      );
    }

    /**
     * Component: TreeView (Directory & Component Hierarchy Explorer)
     */
    function TreeView({ title, items = [] }) {
      const [expanded, setExpanded] = useState({ 'root': true, '0-0': true, '0-1': true });

      const toggle = (id) => {
        setExpanded(prev => ({ ...prev, [id]: !prev[id] }));
      };

      const renderNodes = (nodes, parentPath = '0', level = 0) => {
        return nodes.map((node, i) => {
          const curPath = parentPath + '-' + i;
          const isFolder = node.children && node.children.length > 0;
          const isOpen = expanded[curPath];

          return h('div', { key: curPath },
            h('div', {
              className: 'dgen-tree-node',
              style: { paddingLeft: (level * 16 + 6) + 'px' },
              onClick: () => isFolder && toggle(curPath)
            },
              isFolder && h('span', { style: { fontSize: '10px', width: '12px', color: 'var(--dsw-alias-label-tertiary)' } }, isOpen ? '▼' : '▶'),
              h('span', null, isFolder ? (isOpen ? '📂' : '📁') : (node.icon || '📄')),
              h('span', { style: { fontWeight: isFolder ? 600 : 400, color: 'var(--dsw-alias-label-primary)' } }, node.name || node.label),
              node.badge && h('span', { className: 'dgen-version-badge', style: { marginLeft: 'auto', fontSize: '9px' } }, node.badge)
            ),
            isFolder && isOpen && renderNodes(node.children, curPath, level + 1)
          );
        });
      };

      if (!items?.length) return emptyVisual(title || '文件树');

      return h('div', { className: 'dgen-tree-card' },
        h('div', { className: 'dgen-node-card-head' },
          h('h3', { className: 'dgen-node-title' }, title || '文件树')
        ),
        h('div', { className: 'dgen-tree-box' },
          renderNodes(items)
        )
      );
    }

    /**
     * Component: TerminalViewer (Simulated Bash Console)
     */
    function TerminalViewer({ title, logs = [], cwd }) {
      if (!logs?.length) return emptyVisual(title || '终端');

      return h('div', { className: 'dgen-terminal-box' },
        h('div', { className: 'dgen-terminal-head' },
          h('div', { className: 'dgen-terminal-dots' },
            h('span', { className: 'dgen-terminal-dot', style: { background: '#ff5f56' } }),
            h('span', { className: 'dgen-terminal-dot', style: { background: '#ffbd2e' } }),
            h('span', { className: 'dgen-terminal-dot', style: { background: '#27c93f' } })
          ),
          h('span', { style: { fontSize: '11px', color: '#8b949e' } }, title || cwd || '终端'),
          h('span', { style: { width: '40px' } })
        ),
        h('div', { className: 'dgen-terminal-body' },
          logs.map((l, i) => {
            const text = typeof l === 'string' ? l : l.text;
            const type = typeof l === 'string' ? 'info' : (l.type || 'info');
            const color = type === 'success' ? '#3fb950' : type === 'error' ? '#f85149' : type === 'command' ? '#58a6ff' : '#c9d1d9';
            return h('div', { key: i, className: 'dgen-terminal-line', style: { color } }, text);
          })
        )
      );
    }
