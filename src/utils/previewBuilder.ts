import type { ProjectFile, ThemeMode } from '../types/ide';

/**
 * Safe in-iframe shims for sandboxed `srcdoc` previews (where `allow-same-origin`
 * is intentionally omitted for security). Prevents real web apps from crashing
 * with `SecurityError` on `localStorage`, `sessionStorage`, or `history.pushState`.
 */
const SANDBOX_SHIM_SCRIPT = `<script>
(function() {
  function makeMemStorage() {
    var store = Object.create(null);
    return {
      getItem: function(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
      setItem: function(k, v) { store[String(k)] = String(v); },
      removeItem: function(k) { delete store[String(k)]; },
      clear: function() { store = Object.create(null); },
      key: function(i) { var ks = Object.keys(store); return ks[i] || null; },
      get length() { return Object.keys(store).length; }
    };
  }
  try { void window.localStorage.length; } catch (e) {
    try { Object.defineProperty(window, 'localStorage', { value: makeMemStorage(), configurable: true }); } catch (e2) {}
  }
  try { void window.sessionStorage.length; } catch (e) {
    try { Object.defineProperty(window, 'sessionStorage', { value: makeMemStorage(), configurable: true }); } catch (e2) {}
  }
  try {
    var origPush = window.history.pushState;
    window.history.pushState = function() {
      try { return origPush.apply(window.history, arguments); } catch (e) {}
    };
    var origReplace = window.history.replaceState;
    window.history.replaceState = function() {
      try { return origReplace.apply(window.history, arguments); } catch (e) {}
    };
  } catch (e) {}
})();
</script>`;

const CONSOLE_BRIDGE_SCRIPT = `<script>
(function() {
  var formatArg = function(a) {
    if (a instanceof Error) return a.stack || (a.name + ': ' + a.message);
    if (typeof a === 'object' && a !== null) {
      try { return JSON.stringify(a, null, 2); } catch (e) { return String(a); }
    }
    return String(a);
  };
  var send = function(level, args) {
    try {
      var text = Array.prototype.map.call(args, formatArg).join(' ');
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ __kodaPreviewLog: true, level: level, message: text }, '*');
      }
      if (window.__kodaAppendOut) window.__kodaAppendOut(level, text);
    } catch (e) {}
  };
  ['log', 'warn', 'error', 'info'].forEach(function(lvl) {
    var orig = console[lvl];
    console[lvl] = function() {
      send(lvl, arguments);
      if (orig) orig.apply(console, arguments);
    };
  });
  var origTable = console.table;
  console.table = function(data) {
    send('info', [data]);
    if (origTable) origTable.apply(console, arguments);
  };
  window.addEventListener('error', function(event) {
    var msg = event.message || (event.error && event.error.message) || 'Runtime error';
    if (event.lineno) msg += ' (line ' + event.lineno + (event.colno ? ':' + event.colno : '') + ')';
    send('error', [msg]);
  });
  window.addEventListener('unhandledrejection', function(event) {
    var reason = event.reason;
    var msg = reason instanceof Error ? (reason.stack || reason.message) : String(reason);
    send('error', ['Unhandled Promise Rejection: ' + msg]);
  });
})();
</script>`;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeInlineScript(code: string): string {
  return code.replace(/<\/script/gi, '<\\/script');
}

function resolveRelative(basePath: string, ref: string): string {
  const cleanRef = ref.trim().split('?')[0].split('#')[0];
  if (!cleanRef || /^https?:\/\/|^data:|^blob:|^mailto:|^javascript:/i.test(cleanRef)) return '';
  if (cleanRef.startsWith('/')) {
    return cleanRef.replace(/^\/+/, '');
  }
  const baseParts = basePath.split('/').slice(0, -1);
  const refParts = cleanRef.replace(/^\.\//, '').split('/');
  const combined = [...baseParts];
  for (const part of refParts) {
    if (part === '..') combined.pop();
    else if (part && part !== '.') combined.push(part);
  }
  return combined.join('/');
}

/** Lightweight safe Markdown -> HTML renderer (escapes all raw HTML) */
export function renderMarkdownToHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inCode = false;
  let codeBuf: string[] = [];
  let inList = false;

  const inline = (s: string) =>
    escapeHtml(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');

  for (const raw of lines) {
    if (raw.trim().startsWith('```')) {
      if (inList) { out.push('</ul>'); inList = false; }
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        out.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
        inCode = false;
      }
      continue;
    }
    if (inCode) { codeBuf.push(raw); continue; }

    const t = raw.trim();
    if (!t) {
      if (inList) { out.push('</ul>'); inList = false; }
      continue;
    }
    if (/^[-*]\s+/.test(t)) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push(`<li>${inline(t.replace(/^[-*]\s+/, ''))}</li>`);
      continue;
    }
    if (inList) { out.push('</ul>'); inList = false; }

    if (t.startsWith('### ')) out.push(`<h3>${inline(t.slice(4))}</h3>`);
    else if (t.startsWith('## ')) out.push(`<h2>${inline(t.slice(3))}</h2>`);
    else if (t.startsWith('# ')) out.push(`<h1>${inline(t.slice(2))}</h1>`);
    else if (t.startsWith('> ')) out.push(`<blockquote>${inline(t.slice(2))}</blockquote>`);
    else if (/^---+$/.test(t)) out.push('<hr />');
    else out.push(`<p>${inline(t)}</p>`);
  }
  if (inList) out.push('</ul>');
  if (inCode) out.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
  return out.join('\n');
}

/** Parses CSV/TSV into rows for live table output */
export function parseDelimitedRows(raw: string, delimiter: string): string[][] {
  return raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0)
    .slice(0, 200)
    .map((line) => {
      const cells: string[] = [];
      let cur = '';
      let inQuote = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuote && line[i + 1] === '"') { cur += '"'; i++; }
          else inQuote = !inQuote;
        } else if (ch === delimiter && !inQuote) {
          cells.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    });
}

/** Lightweight safe in-browser SQL runner for CREATE TABLE, INSERT INTO, and SELECT queries */
export function runLocalSqlPreview(sqlText: string): Array<{ title: string; columns: string[]; rows: string[][] }> {
  const tables = new Map<string, { columns: string[]; rows: string[][] }>();
  const results: Array<{ title: string; columns: string[]; rows: string[][] }> = [];
  const statements = sqlText
    .replace(/--.*$/gm, '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const stmt of statements) {
    const createMatch = stmt.match(/^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(\w+)\s*\(([\s\S]+)\)$/i);
    if (createMatch) {
      const tableName = createMatch[1].toLowerCase();
      const cols = createMatch[2]
        .split(',')
        .map((c) => c.trim().split(/\s+/)[0]?.replace(/["`]/g, '') || '')
        .filter(Boolean);
      tables.set(tableName, { columns: cols, rows: [] });
      continue;
    }

    const insertMatch = stmt.match(/^INSERT\s+INTO\s+(\w+)\s*(?:\(([^)]+)\))?\s*VALUES\s*\(([\s\S]+)\)$/i);
    if (insertMatch) {
      const tableName = insertMatch[1].toLowerCase();
      let table = tables.get(tableName);
      const vals = parseDelimitedRows(insertMatch[3], ',')[0]?.map((v) =>
        v.replace(/^['"]|['"]$/g, '')
      ) || [];
      if (!table) {
        const cols = insertMatch[2]
          ? insertMatch[2].split(',').map((c) => c.trim())
          : vals.map((_, i) => `col_${i + 1}`);
        table = { columns: cols, rows: [] };
        tables.set(tableName, table);
      }
      table.rows.push(vals);
      continue;
    }

    const selectMatch = stmt.match(/^SELECT\s+(.+?)\s+FROM\s+(\w+)(?:\s+LIMIT\s+(\d+))?/i);
    if (selectMatch) {
      const tableName = selectMatch[2].toLowerCase();
      const table = tables.get(tableName);
      const limit = selectMatch[3] ? Math.max(0, Number(selectMatch[3])) : 100;
      if (table) {
        const selCols = selectMatch[1].trim() === '*'
          ? table.columns
          : selectMatch[1].split(',').map((c) => c.trim());
        const indices = selCols.map((c) => table.columns.findIndex((tc) => tc.toLowerCase() === c.toLowerCase()));
        const rows = table.rows.slice(0, limit).map((r) =>
          indices.map((idx) => (idx >= 0 ? r[idx] ?? '' : ''))
        );
        results.push({ title: `SELECT from ${tableName}`, columns: selCols, rows });
      }
    }
  }
  return results;
}

/**
 * Safer TypeScript/ESM stripper for direct browser execution in `srcdoc`.
 * Handles `export`, `import type`, `interface` blocks, single-line `type` aliases,
 * simple typed params/vars/return types, and `as Type` assertions without corrupting
 * object literals, template strings, or ternary expressions.
 */
export function stripBasicTypeScript(code: string): string {
  const lines = code.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let skipBraceDepth = 0;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];

    // Skip multi-line interface blocks safely by tracking brace depth
    if (skipBraceDepth > 0) {
      for (const ch of line) {
        if (ch === '{') skipBraceDepth++;
        else if (ch === '}') skipBraceDepth = Math.max(0, skipBraceDepth - 1);
      }
      continue;
    }

    const trimmed = line.trim();
    if (/^(?:export\s+)?interface\s+\w+/.test(trimmed)) {
      let depth = 0;
      for (const ch of line) {
        if (ch === '{') depth++;
        else if (ch === '}') depth--;
      }
      skipBraceDepth = Math.max(0, depth);
      continue;
    }
    if (/^(?:export\s+)?type\s+\w+(?:<[^>]*>)?\s*=/.test(trimmed)) {
      if (!trimmed.endsWith(';') && trimmed.includes('{') && !trimmed.includes('}')) {
        skipBraceDepth = 1;
      }
      continue;
    }
    if (/^import\s+type\s+/.test(trimmed)) continue;
    if (/^export\s*\{[^}]*\}\s*;?$/.test(trimmed)) continue;

    // Strip `export` keywords cleanly
    line = line.replace(/^\s*export\s+default\s+/, '');
    line = line.replace(/^\s*export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/, '');

    // Strip simple `const x: Type = ...` annotations (only primitive/simple generic types)
    line = line.replace(
      /(\b(?:const|let|var)\s+[A-Za-z_$][\w$]*)\s*:\s*(?:string|number|boolean|any|unknown|void|never|object|Record<[^=>]+>|Array<[^=>]+>|[A-Za-z_$][\w$]*(?:\[\])*)\s*(?==)/g,
      '$1 '
    );

    // Strip simple function parameter types `(a: string, b: number)`
    line = line.replace(
      /(\b[A-Za-z_$][\w$]*)\s*\??:\s*(?:string|number|boolean|any|unknown|void|never|null|undefined|object|Record<[^,)=]+>|Array<[^,)=]+>|[A-Za-z_$][\w$]*(?:\[\])*)(?=\s*[,)=])/g,
      '$1'
    );

    // Strip simple function return types `function foo(...): string {` or `=>`
    line = line.replace(
      /(\))\s*:\s*(?:Promise<[^>{=]+>|string|number|boolean|any|unknown|void|never|null|undefined|object|Array<[^>{=]+>|Record<[^>{=]+>|[A-Za-z_$][\w$]*(?:\[\])*)\s*(?=\{|=>)/g,
      '$1 '
    );

    // Strip `as Type` assertions
    line = line.replace(/\s+as\s+(?:const|string|number|boolean|any|unknown|never|HTML\w+Element|Element|Node)\b/g, '');

    out.push(line);
  }
  return out.join('\n');
}

function stripEsmModuleSyntaxForClassic(code: string): string {
  return code
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, (m) => `// [inlined] ${m.trim().replace(/\n/g, ' ')}`)
    .replace(/^\s*import\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+default\s+/gm, '')
    .replace(/^\s*export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm, '')
    .replace(/^\s*export\s*\{[^}]*\};?\s*$/gm, '');
}

function buildOutputShellCss(theme: ThemeMode): string {
  const isLight = theme === 'light';
  const bg = isLight ? '#f8fafc' : '#0f172a';
  const fg = isLight ? '#0f172a' : '#e2e8f0';
  const muted = isLight ? '#475569' : '#94a3b8';
  const border = isLight ? '#cbd5e1' : '#1e293b';
  const preBg = isLight ? '#f1f5f9' : '#020617';
  const lineBg = isLight ? '#ffffff' : '#111827';
  const thBg = isLight ? '#e2e8f0' : '#1e293b';
  const errBg = isLight ? 'rgba(239,68,68,0.08)' : 'rgba(127,29,29,0.22)';
  const errFg = isLight ? '#b91c1c' : '#f87171';
  const warnFg = isLight ? '#b45309' : '#fbbf24';
  const infoFg = isLight ? '#0369a1' : '#38bdf8';

  return `
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: ${bg}; color: ${fg}; line-height: 1.55; padding: 16px; }
    .head { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid ${border}; padding-bottom: 10px; margin-bottom: 14px; font-size: 12px; color: ${muted}; gap: 8px; }
    .head strong { color: ${fg}; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    pre, code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    pre { background: ${preBg}; border: 1px solid ${border}; border-radius: 10px; padding: 12px; overflow: auto; font-size: 12.5px; }
    .log-line { padding: 7px 10px; border-radius: 8px; margin-bottom: 6px; font-family: ui-monospace, Menlo, monospace; font-size: 12.5px; white-space: pre-wrap; word-break: break-word; background: ${lineBg}; border: 1px solid ${border}; }
    .log-warn { color: ${warnFg}; border-color: rgba(251,191,36,0.45); }
    .log-error { color: ${errFg}; border-color: rgba(248,113,113,0.45); background: ${errBg}; }
    .log-info { color: ${infoFg}; }
    .empty { color: ${muted}; font-size: 13px; padding: 16px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; border: 1px solid ${border}; border-radius: 8px; overflow: hidden; margin-bottom: 18px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid ${border}; }
    th { background: ${thBg}; color: ${fg}; font-weight: 600; position: sticky; top: 0; }
    #app-canvas { margin-bottom: 14px; background: #ffffff; color: #0f172a; border-radius: 10px; border: 1px solid ${border}; overflow: auto; }
    #app-canvas:empty { display: none; }
    a { color: ${infoFg}; }
    blockquote { margin: 12px 0; padding: 8px 14px; background: ${thBg}; border-radius: 8px; }
    hr { border: none; border-top: 1px solid ${border}; margin: 16px 0; }
    .svg-stage { display: flex; align-items: center; justify-content: center; min-height: 260px; background: repeating-conic-gradient(${thBg} 0% 25%, ${bg} 0% 50%) 50% / 20px 20px; border-radius: 12px; border: 1px solid ${border}; padding: 20px; }
    .svg-stage svg { max-width: 100%; max-height: 70vh; }
    .css-demo { padding: 18px; border-radius: 10px; border: 1px solid ${border}; background: #ffffff; color: #0f172a; }
  `;
}

function isFileReferencedInHtml(htmlContent: string, htmlPath: string, targetPath: string): boolean {
  const targetLower = targetPath.toLowerCase();
  const attrMatches = htmlContent.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi);
  for (const m of attrMatches) {
    const resolved = resolveRelative(htmlPath, m[1]).toLowerCase();
    if (resolved === targetLower) return true;
  }
  return false;
}

function buildRunnableJsDoc(title: string, label: string, rawCode: string, isTs: boolean, theme: ThemeMode): string {
  const prepared = stripEsmModuleSyntaxForClassic(isTs ? stripBasicTypeScript(rawCode) : rawCode);
  const needsAsync = /\bawait\b/.test(prepared);
  const wrapped = needsAsync ? `(async () => {\n${prepared}\n})().catch(e => console.error(e));` : prepared;
  return `<!doctype html><html><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><style>${buildOutputShellCss(theme)}</style></head><body>
<div class="head"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(label)}</span></div>
<div id="app-canvas"></div>
<div id="koda-out"></div>
<script>
window.__kodaAppendOut = function(level, text) {
  var box = document.getElementById('koda-out');
  if (!box) return;
  var el = document.createElement('div');
  el.className = 'log-line ' + (level === 'error' ? 'log-error' : level === 'warn' ? 'log-warn' : level === 'info' ? 'log-info' : '');
  el.textContent = text;
  box.appendChild(el);
};
</script>
${SANDBOX_SHIM_SCRIPT}
${CONSOLE_BRIDGE_SCRIPT}
<script>
try {
  ${escapeInlineScript(wrapped)}
  setTimeout(function() {
    var out = document.getElementById('koda-out');
    var canvas = document.getElementById('app-canvas');
    if (out && canvas && !out.children.length && !canvas.children.length) {
      window.__kodaAppendOut('info', 'Executed with no console output. Use console.log(...) to display values.');
    }
  }, 80);
} catch (err) {
  console.error(err && err.stack ? err.stack : String(err));
}
</script></body></html>`;
}

export function buildPreviewHtml(
  files: ProjectFile[],
  preferredEntry?: string,
  theme: ThemeMode = 'dark'
): string {
  const fileMap = new Map<string, ProjectFile>();
  for (const f of files) {
    fileMap.set(f.path.toLowerCase(), f);
  }

  const activeFile = preferredEntry ? fileMap.get(preferredEntry.toLowerCase()) : undefined;
  const htmlEntry =
    (preferredEntry && preferredEntry.toLowerCase().endsWith('.html')
      ? fileMap.get(preferredEntry.toLowerCase())
      : undefined) ||
    fileMap.get('index.html') ||
    files.find((f) => f.language === 'html' || f.path.toLowerCase().endsWith('.html'));

  const cssShell = buildOutputShellCss(theme);

  // 1. Direct preview for SVG, Markdown, CSV/TSV, JSON, XML, SQL, Python, and standalone JS/TS
  if (activeFile) {
    if (activeFile.language === 'svg' || activeFile.path.toLowerCase().endsWith('.svg')) {
      return `<!doctype html><html><head><meta charset="UTF-8" /><style>${cssShell}</style></head><body><div class="head"><strong>${escapeHtml(activeFile.path)}</strong><span>SVG Output</span></div><div class="svg-stage">${activeFile.content}</div></body></html>`;
    }

    if (activeFile.language === 'markdown') {
      return `<!doctype html><html><head><meta charset="UTF-8" /><style>${cssShell}</style></head><body><div class="head"><strong>${escapeHtml(activeFile.path)}</strong><span>Markdown Output</span></div><article>${renderMarkdownToHtml(activeFile.content)}</article></body></html>`;
    }

    if (activeFile.language === 'csv') {
      const isTsv = activeFile.path.toLowerCase().endsWith('.tsv');
      const rows = parseDelimitedRows(activeFile.content, isTsv ? '\t' : ',');
      const header = rows[0] || [];
      const bodyRows = rows.slice(1);
      return `<!doctype html><html><head><meta charset="UTF-8" /><style>${cssShell}</style></head><body><div class="head"><strong>${escapeHtml(activeFile.path)}</strong><span>${bodyRows.length} rows · ${header.length} cols</span></div>${
        rows.length === 0
          ? '<div class="empty">Empty CSV file.</div>'
          : `<table><thead><tr>${header.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${bodyRows.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
      }</body></html>`;
    }

    if (activeFile.language === 'json') {
      let body = '';
      let status = 'Valid JSON';
      try {
        const parsed = JSON.parse(activeFile.content) as unknown;
        const sizeLabel = Array.isArray(parsed)
          ? `${parsed.length} items`
          : parsed && typeof parsed === 'object'
            ? `${Object.keys(parsed as object).length} keys`
            : typeof parsed;
        status = `Valid JSON · ${sizeLabel}`;
        body = `<pre>${escapeHtml(JSON.stringify(parsed, null, 2))}</pre>`;
      } catch (err) {
        status = 'Invalid JSON';
        body = `<div class="log-line log-error">${escapeHtml(err instanceof Error ? err.message : 'Parse error')}</div><pre>${escapeHtml(activeFile.content)}</pre>`;
      }
      return `<!doctype html><html><head><meta charset="UTF-8" /><style>${cssShell}</style></head><body><div class="head"><strong>${escapeHtml(activeFile.path)}</strong><span>${status}</span></div>${body}</body></html>`;
    }

    if (activeFile.language === 'sql') {
      const results = runLocalSqlPreview(activeFile.content);
      const htmlTables = results.length
        ? results
            .map(
              (r) =>
                `<div style="font-size:12px;opacity:.75;margin-bottom:6px">${escapeHtml(r.title)} (${r.rows.length} rows)</div><table><thead><tr>${r.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead><tbody>${r.rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
            )
            .join('')
        : '<div class="empty">Add CREATE TABLE, INSERT INTO, and SELECT statements to view live table results.</div>';
      return `<!doctype html><html><head><meta charset="UTF-8" /><style>${cssShell}</style></head><body><div class="head"><strong>${escapeHtml(activeFile.path)}</strong><span>SQL Output</span></div>${htmlTables}</body></html>`;
    }

    if (activeFile.language === 'xml') {
      return `<!doctype html><html><head><meta charset="UTF-8" /><style>${cssShell}</style></head><body><div class="head"><strong>${escapeHtml(activeFile.path)}</strong><span>XML Output</span></div><pre>${escapeHtml(activeFile.content)}</pre></body></html>`;
    }

    if (activeFile.language === 'css' && !htmlEntry) {
      return `<!doctype html><html><head><meta charset="UTF-8" /><style>${cssShell}</style><style>${activeFile.content}</style></head><body><div class="head"><strong>${escapeHtml(activeFile.path)}</strong><span>CSS Preview</span></div><div class="css-demo"><h1>Heading Preview</h1><p>Paragraph text styled by your CSS.</p><button type="button">Button</button></div></body></html>`;
    }

    // Run standalone JS / TS directly when no HTML entry exists OR when the file isn't linked by index.html
    if (activeFile.language === 'javascript' || activeFile.language === 'typescript') {
      const linkedToHtml = htmlEntry
        ? isFileReferencedInHtml(htmlEntry.content, htmlEntry.path, activeFile.path)
        : false;
      if (!linkedToHtml) {
        return buildRunnableJsDoc(
          activeFile.path,
          activeFile.language === 'typescript' ? 'Live TS Output' : 'Live JS Output',
          activeFile.content,
          activeFile.language === 'typescript',
          theme
        );
      }
    }

    // Live Python execution via Pyodide WASM inside sandboxed iframe (zero server load)
    if (activeFile.language === 'python') {
      const safeCodeJson = JSON.stringify(activeFile.content).replace(/<\//g, '<\\/');
      return `<!doctype html><html><head><meta charset="UTF-8" /><style>${cssShell}</style></head><body>
<div class="head"><strong>${escapeHtml(activeFile.path)}</strong><span id="py-status">Loading Python runtime...</span></div>
<div id="koda-out"></div>
<script>
window.__kodaAppendOut = function(level, text) {
  var box = document.getElementById('koda-out');
  var el = document.createElement('div');
  el.className = 'log-line ' + (level === 'error' ? 'log-error' : level === 'warn' ? 'log-warn' : level === 'info' ? 'log-info' : '');
  el.textContent = text;
  box.appendChild(el);
};
</script>
${CONSOLE_BRIDGE_SCRIPT}
<script>
(async function() {
  var statusEl = document.getElementById('py-status');
  var code = ${safeCodeJson};
  try {
    var s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/pyodide/v0.27.4/full/pyodide.js';
    await new Promise(function(resolve, reject) { s.onload = resolve; s.onerror = reject; document.head.appendChild(s); });
    var pyodide = await loadPyodide({
      stdout: function(line) { console.log(line); },
      stderr: function(line) { console.error(line); }
    });
    statusEl.textContent = 'Python 3 (Browser WASM)';
    await pyodide.runPythonAsync(code);
    if (!document.getElementById('koda-out').children.length) {
      window.__kodaAppendOut('info', 'Executed with no stdout output.');
    }
  } catch (err) {
    statusEl.textContent = 'Execution error';
    console.error(err && err.message ? err.message : 'Python runtime could not load (check network connection).');
  }
})();
</script></body></html>`;
    }
  }

  // 2. Full Website / Multi-File HTML + CSS + JS Preview
  if (!htmlEntry) {
    const js = files
      .filter((f) => f.language === 'javascript' || f.language === 'typescript')
      .map((f) => (f.language === 'typescript' ? stripBasicTypeScript(f.content) : f.content))
      .join('\n');
    return buildRunnableJsDoc('Live Output', 'Console & DOM', js, false, theme);
  }

  let html = htmlEntry.content;

  // Inline local stylesheets (both rel-first and href-first, single or double quotes)
  html = html.replace(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi,
    (full, href) => {
      const resolved = resolveRelative(htmlEntry.path, href);
      const cssFile = fileMap.get(resolved.toLowerCase());
      if (!cssFile) return full;
      return `<style data-file="${escapeHtml(cssFile.path)}">\n${cssFile.content}\n</style>`;
    }
  );
  html = html.replace(
    /<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']stylesheet["'][^>]*\/?>/gi,
    (full, href) => {
      const resolved = resolveRelative(htmlEntry.path, href);
      const cssFile = fileMap.get(resolved.toLowerCase());
      if (!cssFile) return full;
      return `<style data-file="${escapeHtml(cssFile.path)}">\n${cssFile.content}\n</style>`;
    }
  );

  // Inline local SVG images
  html = html.replace(
    /<img\b([^>]*)src=["']([^"']+\.svg)["']([^>]*)\/?>/gi,
    (full, pre, src, post) => {
      const resolved = resolveRelative(htmlEntry.path, src);
      const svgFile = fileMap.get(resolved.toLowerCase());
      if (!svgFile) return full;
      const encoded = encodeURIComponent(svgFile.content);
      return `<img${pre}src="data:image/svg+xml;charset=utf-8,${encoded}"${post} />`;
    }
  );

  // Inline local scripts — wrap `defer` scripts in DOMContentLoaded so head-placed scripts never see null DOM nodes!
  html = html.replace(
    /<script\b([^>]*)src=["']([^"']+)["']([^>]*)><\/script>/gi,
    (full, pre, src, post) => {
      const resolved = resolveRelative(htmlEntry.path, src);
      const jsFile = fileMap.get(resolved.toLowerCase());
      if (!jsFile) return full;
      const attrs = `${pre} ${post}`;
      const isDefer = /\bdefer\b/i.test(attrs);
      const isModule = /type=["']module["']/i.test(attrs);
      let content =
        jsFile.language === 'typescript' ? stripBasicTypeScript(jsFile.content) : jsFile.content;
      if (isModule) {
        // Rewrite local ES imports (`import ... from './foo.js'`) into data URLs so srcdoc modules work cleanly!
        content = content.replace(
          /(\bfrom\s+["'])(\.{0,2}\/[^"']+)(["'])/g,
          (m, prefix, spec, suffix) => {
            const depPath = resolveRelative(jsFile.path, spec);
            const depFile = fileMap.get(depPath.toLowerCase()) || fileMap.get(`${depPath}.js`.toLowerCase());
            if (!depFile) return m;
            const depCode =
              depFile.language === 'typescript' ? stripBasicTypeScript(depFile.content) : depFile.content;
            return `${prefix}data:text/javascript;charset=utf-8,${encodeURIComponent(depCode)}${suffix}`;
          }
        );
      }
      const safe = escapeInlineScript(content);
      if (isDefer && !isModule) {
        return `<script data-file="${escapeHtml(jsFile.path)}">\n(function(){\nvar __kodaRun = function(){\ntry {\n${safe}\n} catch(e) { console.error(e && e.stack ? e.stack : String(e)); }\n};\nif (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', __kodaRun);\nelse __kodaRun();\n})();\n</script>`;
      }
      return `<script${isModule ? ' type="module"' : ''} data-file="${escapeHtml(jsFile.path)}">\n${safe}\n</script>`;
    }
  );

  const injectedHead = `${SANDBOX_SHIM_SCRIPT}\n${CONSOLE_BRIDGE_SCRIPT}`;
  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${injectedHead}`);
  } else {
    html = `${injectedHead}\n${html}`;
  }

  return html;
}
