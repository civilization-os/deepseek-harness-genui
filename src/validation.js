    /**
     * Transform JSON-like text outside of double-quoted string literals.
     * Ensures comments, trailing commas, or unquoted keys inside string values are never corrupted.
     */
    function transformOutsideJsonStrings(text) {
      let out = '';
      let i = 0;
      const len = text.length;
      while (i < len) {
        const ch = text[i];
        // Preserve double-quoted strings verbatim
        if (ch === '"') {
          out += ch;
          i++;
          while (i < len) {
            const c = text[i];
            out += c;
            i++;
            if (c === '\\' && i < len) {
              out += text[i];
              i++;
            } else if (c === '"') {
              break;
            }
          }
          continue;
        }
        // Strip /* ... */ comments outside strings
        if (ch === '/' && text[i + 1] === '*') {
          i += 2;
          while (i < len && !(text[i] === '*' && text[i + 1] === '/')) i++;
          i += 2;
          continue;
        }
        // Strip // ... comments outside strings
        if (ch === '/' && text[i + 1] === '/') {
          i += 2;
          while (i < len && text[i] !== '\n' && text[i] !== '\r') i++;
          continue;
        }
        // Normalize curly quotes outside strings
        if (ch === '\u201C' || ch === '\u201D') {
          out += '"';
          i++;
          continue;
        }
        if (ch === '\u2018' || ch === '\u2019') {
          out += "'";
          i++;
          continue;
        }
        // Skip trailing comma before } or ]
        if (ch === ',') {
          let j = i + 1;
          while (j < len && /\s/.test(text[j])) j++;
          if (text[j] === '}' || text[j] === ']') {
            i++;
            continue;
          }
        }
        // Convert Python True/False/None tokens outside strings
        if (/[A-Za-z_$]/.test(ch)) {
          let j = i + 1;
          while (j < len && /[A-Za-z0-9_$-]/.test(text[j])) j++;
          const ident = text.slice(i, j);
          if (ident === 'True') { out += 'true'; i = j; continue; }
          if (ident === 'False') { out += 'false'; i = j; continue; }
          if (ident === 'None') { out += 'null'; i = j; continue; }
          // Quote unquoted object key when preceded by { or , (ignoring whitespace) and followed by :
          let k = j;
          while (k < len && /\s/.test(text[k])) k++;
          let p = out.length - 1;
          while (p >= 0 && /\s/.test(out[p])) p--;
          if (text[k] === ':' && (p < 0 || out[p] === '{' || out[p] === ',')) {
            out += '"' + ident + '"';
            i = j;
            continue;
          }
          out += ident;
          i = j;
          continue;
        }
        out += ch;
        i++;
      }
      return out;
    }

    /**
     * Lenient JSON Pre-Repair & Sanitization (Section 7.2)
     * Deterministically fixes mild LLM hallucinations (trailing commas, Python literals, unquoted keys, markdown wrappers)
     * so that parsing succeeds without wasting LLM retry turns.
     */
    function tryRepairJson(raw) {
      if (typeof raw !== 'string') return raw;
      let text = raw.trim();

      // 1. Strip markdown code block wrapper if embedded inside
      if (text.startsWith('```')) {
        text = text.replace(/^```[a-zA-Z0-9_-]*\r?\n/, '').replace(/\r?\n```\s*$/, '').trim();
      }

      // 2. String-safe comment removal, trailing comma stripping, Python literal & unquoted key repair
      text = transformOutsideJsonStrings(text);

      // 3. Balance unclosed brackets if truncated
      let openBraces = 0;
      let openBrackets = 0;
      let inString = false;
      let escape = false;

      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (escape) {
          escape = false;
          continue;
        }
        if (ch === '\\') {
          escape = true;
          continue;
        }
        if (ch === '"') {
          inString = !inString;
          continue;
        }
        if (!inString) {
          if (ch === '{') openBraces++;
          else if (ch === '}') openBraces = Math.max(0, openBraces - 1);
          else if (ch === '[') openBrackets++;
          else if (ch === ']') openBrackets = Math.max(0, openBrackets - 1);
        }
      }

      if (openBrackets > 0) {
        text += ']'.repeat(openBrackets);
      }
      if (openBraces > 0) {
        text += '}'.repeat(openBraces);
      }

      return text;
    }

    /**
     * Multi-Layer Model Input Validator & Normalizer (Section 7.1 & 7.2)
     * Performs comprehensive validation from byte limits to JSON syntax, protocol schema, and component contracts.
     */
    function validateModelInput(rawText, config = DEFAULT_CONFIG) {
      const cfg = { ...DEFAULT_CONFIG, ...(config || {}) };
      const repairs = [];

      if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
        return {
          valid: false,
          errorType: 'EMPTY_INPUT',
          error: '模型输入内容为空，未检测到有效 DSL 数据',
          path: 'root',
          dsl: null,
          repairs: [],
        };
      }

      // Check payload size
      if (rawText.length > (cfg.maxDslBytes || 128 * 1024)) {
        return {
          valid: false,
          errorType: 'PAYLOAD_OVERFLOW',
          error: `模型输入数据体积 (${Math.round(rawText.length / 1024)}KB) 超过安全配额限制 (${Math.round((cfg.maxDslBytes || 128 * 1024) / 1024)}KB)`,
          path: 'root',
          dsl: null,
          repairs: [],
        };
      }

      let parsed = null;
      let parseErr = null;

      // 1. Direct JSON parse
      try {
        parsed = JSON.parse(rawText);
      } catch (err) {
        parseErr = err;
      }

      // 2. Lenient repair if direct parse failed
      if (!parsed && cfg.autoRepairEnabled !== false) {
        try {
          const repaired = tryRepairJson(rawText);
          parsed = JSON.parse(repaired);
          repairs.push('自动清洗修复了非标准 JSON 语法（引号/尾随逗号/格式闭合）');
        } catch (_) {}
      }

      if (!parsed) {
        return {
          valid: false,
          errorType: 'JSON_SYNTAX_ERROR',
          error: 'JSON 语法解析错误: ' + (parseErr ? parseErr.message : '无法解析为合法的 JSON 对象'),
          path: 'JSON 语法',
          dsl: null,
          repairs,
        };
      }

      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return {
          valid: false,
          errorType: 'INVALID_ROOT_TYPE',
          error: 'DSL 顶层必须为一个 Object 对象，而非 Array 或基本类型',
          path: 'root',
          dsl: null,
          repairs,
        };
      }

      // Root protocol validation
      if (!parsed.protocol) {
        if (cfg.autoRepairEnabled !== false) {
          parsed.protocol = 'agent-genui';
          repairs.push('补充缺失的根协议字段: protocol="agent-genui"');
        } else {
          return {
            valid: false,
            errorType: 'MISSING_PROTOCOL',
            error: '缺少必填协议标识字段: protocol (应为 "agent-genui")',
            path: 'root.protocol',
            dsl: null,
            repairs,
          };
        }
      } else if (parsed.protocol !== 'agent-genui') {
        return {
          valid: false,
          errorType: 'UNSUPPORTED_PROTOCOL',
          error: `不支持的协议标识: "${parsed.protocol}"，必须为 "agent-genui"`,
          path: 'root.protocol',
          dsl: null,
          repairs,
        };
      }

      // Version validation
      if (!parsed.version) {
        parsed.version = '1.0';
        repairs.push('补充缺失的根版本号: version="1.0"');
      } else if (parsed.version !== '1.0') {
        if (cfg.strictMode) {
          return {
            valid: false,
            errorType: 'UNSUPPORTED_VERSION',
            error: `协议版本 "${parsed.version}" 暂不支持，当前仅支持 "1.0"`,
            path: 'root.version',
            dsl: null,
            repairs,
          };
        } else {
          const origVersion = parsed.version;
          parsed.version = '1.0';
          repairs.push(`已自动将版本 ${origVersion} 降级兼容为 1.0`);
        }
      }

      // ID validation
      if (!parsed.id) {
        parsed.id = 'ui_' + Math.random().toString(36).substring(2, 9);
        repairs.push('自动生成全局根 ID: ' + parsed.id);
      }

      // Layout validation
      if (!parsed.layout || typeof parsed.layout !== 'object') {
        parsed.layout = { type: 'stack', gap: 'md' };
        repairs.push('补齐默认根布局: { type: "stack", gap: "md" }');
      } else {
        if (!parsed.layout.type) {
          parsed.layout.type = 'stack';
        }
        if (!parsed.layout.gap) {
          parsed.layout.gap = 'md';
        }
      }

      // Children validation
      if (!parsed.children) {
        return {
          valid: false,
          errorType: 'MISSING_CHILDREN',
          error: '缺失关键字段 children (组件节点列表)',
          path: 'root.children',
          dsl: null,
          repairs,
        };
      }

      if (!Array.isArray(parsed.children)) {
        if (typeof parsed.children === 'object' && parsed.children !== null) {
          parsed.children = [parsed.children];
          repairs.push('将单个 child 对象自动转换为 children 数组');
        } else {
          return {
            valid: false,
            errorType: 'INVALID_CHILDREN_TYPE',
            error: 'children 字段必须为包含组件节点的 Array 数组',
            path: 'root.children',
            dsl: null,
            repairs,
          };
        }
      }

      if (parsed.children.length === 0) {
        return {
          valid: false,
          errorType: 'EMPTY_CHILDREN',
          error: 'children 节点数组为空，没有可呈现的组件内容',
          path: 'root.children',
          dsl: null,
          repairs,
        };
      }

      if (parsed.children.length > (cfg.maxNodesLimit || 50)) {
        return {
          valid: false,
          errorType: 'NODE_LIMIT_EXCEEDED',
          error: `组件节点数量 (${parsed.children.length}) 超过安全配额限制 (${cfg.maxNodesLimit || 50})`,
          path: 'root.children',
          dsl: null,
          repairs,
        };
      }

      // Registered component types (Full 7-dimensional coverage)
      const registeredTypes = [
        'card', 'metric', 'code', 'chart', 'diagram', 'table', 'form', 'comparison', 'taskPlan',
        'callout', 'text', 'markdown', 'list', 'badge', 'accordion', 'grid', 'stack', 'split',
        'container', 'button', 'input', 'select', 'switch', 'slider', 'datePicker', 'diffViewer',
        'diff', 'jsonViewer', 'treeView', 'terminal', 'image', 'imageGallery', 'audio', 'video',
        'approval', 'timeline', 'checklist', 'choice', 'canvas', 'html', 'widget'
      ];
      const seenIds = new Set();

      function checkChild(idx) {
        const child = parsed.children[idx];
        const path = `children[${idx}]`;

        if (!child || typeof child !== 'object' || Array.isArray(child)) {
          return {
            valid: false,
            errorType: 'INVALID_NODE',
            error: `节点 #${idx} 结构非法，必须为 Object 对象`,
            path,
            dsl: null,
            repairs,
          };
        }

        if (!child.id) {
          child.id = 'node_' + idx + '_' + Math.random().toString(36).substring(2, 6);
          repairs.push(`节点 #${idx} 自动分配稳定 ID: ${child.id}`);
        } else {
          if (seenIds.has(child.id)) {
            if (cfg.strictMode) {
              return {
                valid: false,
                errorType: 'DUPLICATE_NODE_ID',
                error: `节点 ID 重复冲突: "${child.id}"，每个节点 id 必须全局唯一`,
                path: `${path}.id`,
                dsl: null,
                repairs,
              };
            } else {
              child.id = `${child.id}_${idx}`;
              repairs.push(`节点 #${idx} 重复 ID 自动重命名为: ${child.id}`);
            }
          }
          seenIds.add(child.id);
        }

        if (!child.version) {
          child.version = '1';
        }

        if (!child.type) {
          return {
            valid: false,
            errorType: 'MISSING_NODE_TYPE',
            error: `节点 #${idx} (ID: ${child.id}) 缺少必填组件类型 type`,
            path: `${path}.type`,
            dsl: null,
            repairs,
          };
        }

        if (!registeredTypes.includes(child.type)) {
          if (cfg.strictMode) {
            return {
              valid: false,
              errorType: 'UNKNOWN_COMPONENT_TYPE',
              error: `未知组件类型 "${child.type}"，系统未注册该组件`,
              path: `${path}.type`,
              dsl: null,
              repairs,
            };
          } else {
            child.fallbackType = child.type;
            child.type = 'card';
            repairs.push(`未知组件类型 ${child.fallbackType} 自动降级为 card 展示`);
          }
        }

        if (!child.props || typeof child.props !== 'object') {
          child.props = {};
          repairs.push(`节点 #${idx} (${child.type}) 初始化 props 属性对象`);
        }

        if (child.type === 'form') {
          const fields = child.props.fields;
          const names = new Set();
          if (!Array.isArray(fields) || !fields.length || fields.some(f => {
            if (typeof f?.name !== 'string' || !f.name.trim() || names.has(f.name)) return true;
            names.add(f.name);
            return ['radio', 'select'].includes(f.type) && (!Array.isArray(f.options) || !f.options.length);
          })) return { valid: false, errorType: 'INVALID_FORM_FIELDS', path: path + '.props.fields',
            error: '表单需要唯一的字段 name，单选和下拉字段需要 options', dsl: null, repairs };
        }
        if (child.type === 'choice' && (!Array.isArray(child.props.options) || !child.props.options.length)) {
          return { valid: false, errorType: 'CHOICE_MISSING_OPTIONS', path: path + '.props.options',
            error: '选择卡需要至少一个选项', dsl: null, repairs };
        }
        // Component-specific contract checks
        if (child.type === 'chart') {
          const p = child.props;
          const hasChartData = Boolean(p.series || p.data || p.dataset || p.points || typeof p.value === 'number');
          if (!hasChartData) {
            return {
              valid: false,
              errorType: 'CHART_MISSING_DATA',
              error: `chart 组件 (${child.id}) 缺失必要的数据集配置 (props.series / data / dataset / points / value)`,
              path: `${path}.props.series`,
              dsl: null,
              repairs,
            };
          }
        }

        if (child.type === 'diagram') {
          if (!child.props.dsl && !child.props.nodes && !child.props.code && !child.props.content && !child.props.mermaidCode && !child.props.diagramType) {
            return {
              valid: false,
              errorType: 'DIAGRAM_MISSING_CONTENT',
              error: `diagram 组件 (${child.id}) 缺失拓扑或图形描述 (props.dsl / props.nodes / props.diagramType)`,
              path: `${path}.props.dsl`,
              dsl: null,
              repairs,
            };
          }
        }
      }

      const failures = [];
      for (let idx = 0; idx < parsed.children.length; idx++) {
        const issue = checkChild(idx);
        if (!issue) continue;
        if (cfg.strictMode) return issue;
        failures.push(issue);
        parsed.children[idx] = {
          type: 'callout', id: 'invalid_' + idx,
          props: { tone: 'warning', title: '第 ' + (idx + 1) + ' 个组件无法显示', message: issue.error }
        };
      }
      if (failures.length === parsed.children.length) return failures[0];

      return {
        valid: true,
        error: null,
        dsl: parsed,
        repairs,
      };
    }

    /** Parser & Normalizer with Deterministic Repair (Section 7.2) */
    function parseAndNormalizeDSL(rawText, config) {
      return validateModelInput(rawText, config);
    }

    /** Multi-layer Validator (Section 7.1) */
    function validateDSL(dsl, config) {
      const cfg = { ...DEFAULT_CONFIG, ...(config || {}) };
      const issues = [];

      if (!dsl || typeof dsl !== 'object') {
        return { valid: false, issues: [{ path: 'root', message: 'DSL 顶层必须为 Object' }] };
      }

      // Layer 1 & 2: Root Schema
      if (dsl.protocol !== 'agent-genui') {
        issues.push({ path: 'protocol', message: '协议名称必须为 agent-genui' });
      }
      if (dsl.version !== '1.0') {
        issues.push({ path: 'version', message: '协议版本暂仅支持 1.0' });
      }
      if (Array.isArray(dsl.children) && dsl.children.length > cfg.maxNodesLimit) {
        issues.push({ path: 'children', message: `节点数 (${dsl.children.length}) 超过安全配额限制 (${cfg.maxNodesLimit})` });
      }

      // Layer 3 & 4: Component Contracts & Semantics
      const registeredTypes = [
        'card', 'metric', 'code', 'chart', 'diagram', 'table', 'form', 'comparison', 'taskPlan',
        'callout', 'text', 'markdown', 'list', 'badge', 'accordion', 'grid', 'stack', 'split',
        'container', 'button', 'input', 'select', 'switch', 'slider', 'datePicker', 'diffViewer',
        'diff', 'jsonViewer', 'treeView', 'terminal', 'image', 'imageGallery', 'audio', 'video',
        'approval', 'timeline', 'checklist', 'choice', 'canvas', 'html', 'widget'
      ];
      const seenIds = new Set();

      (dsl.children || []).forEach((child, index) => {
        const path = `children[${index}]`;
        if (!child.id) {
          issues.push({ path: `${path}.id`, message: '节点缺少必填标识 id' });
        } else {
          if (seenIds.has(child.id)) {
            issues.push({ path: `${path}.id`, message: `节点 ID 重复: ${child.id}` });
          }
          seenIds.add(child.id);
        }

        if (!child.type) {
          issues.push({ path: `${path}.type`, message: '节点缺少组件类型 type' });
        } else if (!registeredTypes.includes(child.type)) {
          if (cfg.strictMode) {
            issues.push({ path: `${path}.type`, message: `未知组件类型: ${child.type}` });
          }
        }

        // Action check
        if (cfg.actionAllowlistCheck && child.props && child.props.submitAction) {
          if (typeof child.props.submitAction !== 'string' || !/^[a-zA-Z0-9._-]+$/.test(child.props.submitAction)) {
            issues.push({ path: `${path}.props.submitAction`, message: '动作 ID 格式不符合安全规范' });
          }
        }
        if ((child.type === 'canvas' || child.type === 'html' || child.type === 'widget')) {
          if (!child.props || typeof child.props.html !== 'string' || !child.props.html.trim()) {
            issues.push({ path: `${path}.props.html`, message: 'canvas/html 组件必须包含非空的 props.html 字符串' });
          }
        }
      });

      return {
        valid: issues.length === 0,
        issues,
      };
    }

    /** Component Error Boundary (Section 9.3) */
    class ComponentErrorBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
      }
      static getDerivedStateFromError(error) {
        return { hasError: true, error };
      }
      componentDidUpdate(prev) {
        if (this.state.hasError && prev.resetKey !== this.props.resetKey) {
          this.setState({ hasError: false, error: null });
        }
      }
      componentDidCatch(error, errorInfo) {
        console.error('[GenUI ErrorBoundary]', error, errorInfo);
      }
      render() {
        if (this.state.hasError) {
          return h('div', { className: 'dgen-fallback-box' },
            h('strong', null, '⚠️ 渲染错误捕获 (Error Boundary)'),
            h('p', { style: { margin: '4px 0 0' } }, this.state.error?.message || '组件渲染失败')
          );
        }
        return this.props.children;
      }
    }
