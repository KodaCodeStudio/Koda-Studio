import type { DiagnosticItem, LanguageId, ProjectFile } from '../types/ide';

function indexToLineCol(text: string, index: number): { line: number; column: number } {
  let line = 1;
  let lastNewline = -1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text[i] === '\n') { line++; lastNewline = i; }
  }
  return { line, column: index - lastNewline };
}

function checkBalanced(code: string, filePath: string, language: LanguageId): DiagnosticItem[] {
  if (language === 'markdown' || language === 'plaintext' || language === 'csv') return [];
  const results: DiagnosticItem[] = [];
  const stack: Array<{ ch: string; idx: number }> = [];
  const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
  const closers: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  let inS = false, inD = false, inB = false, inLC = false, inBC = false;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i], next = code[i + 1], prev = code[i - 1];
    if (inLC) { if (ch === '\n') inLC = false; continue; }
    if (inBC) { if (ch === '*' && next === '/') { inBC = false; i++; } continue; }
    if (inS) { if (ch === "'" && prev !== '\\') inS = false; continue; }
    if (inD) { if (ch === '"' && prev !== '\\') inD = false; continue; }
    if (inB) { if (ch === '`' && prev !== '\\') inB = false; continue; }

    if (ch === '/' && next === '/' && !['python', 'html', 'xml', 'sql', 'ruby', 'yaml', 'toml', 'bash', 'ini', 'r', 'perl'].includes(language)) { inLC = true; i++; continue; }
    if (ch === '/' && next === '*' && !['python', 'html', 'xml', 'ruby', 'yaml', 'toml', 'bash'].includes(language)) { inBC = true; i++; continue; }
    if (ch === '#' && ['python', 'bash', 'ruby', 'yaml', 'toml', 'ini', 'r', 'perl', 'dockerfile', 'makefile'].includes(language)) { inLC = true; continue; }

    if (ch === "'") { if (language !== 'rust') inS = true; continue; }
    if (ch === '"') { inD = true; continue; }
    if (ch === '`' && ['javascript', 'typescript', 'jsx', 'tsx', 'go'].includes(language)) { inB = true; continue; }

    if (pairs[ch]) stack.push({ ch, idx: i });
    else if (closers[ch]) {
      const top = stack[stack.length - 1];
      if (!top || top.ch !== closers[ch]) {
        const pos = indexToLineCol(code, i);
        results.push({ id: `${filePath}-d-${i}`, filePath, line: pos.line, column: pos.column, severity: 'error', message: `Unmatched '${ch}'`, source: 'Syntax' });
        if (results.length >= 6) break;
      } else stack.pop();
    }
  }

  for (let i = 0; i < stack.length && results.length < 6; i++) {
    const pos = indexToLineCol(code, stack[i].idx);
    results.push({ id: `${filePath}-u-${stack[i].idx}`, filePath, line: pos.line, column: pos.column, severity: 'error', message: `Unclosed '${stack[i].ch}'`, source: 'Syntax' });
  }
  return results;
}

export function analyzeFile(file: ProjectFile): DiagnosticItem[] {
  const { path: filePath, content, language } = file;
  if (!content.trim()) return [];
  if (language === 'json') {
    try { JSON.parse(content); return []; }
    catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON';
      return [{ id: `${filePath}-json`, filePath, line: 1, column: 1, severity: 'error', message: msg, source: 'JSON' }];
    }
  }
  if (language === 'javascript') {
    const scrubbed = content
      .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm, '')
      .replace(/^\s*import\s+['"][^'"]+['"];?/gm, '')
      .replace(/^\s*export\s+default\s+/gm, 'const __def = ')
      .replace(/^\s*export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm, '')
      .replace(/^\s*export\s*\{[^}]*\};?/gm, '');
    try { new Function(scrubbed); }
    catch (err) {
      if (err instanceof SyntaxError) {
        const balanced = checkBalanced(content, filePath, language);
        return balanced.length ? balanced : [{ id: `${filePath}-js`, filePath, line: 1, column: 1, severity: 'error', message: err.message, source: 'JS' }];
      }
    }
  }
  return checkBalanced(content, filePath, language);
}

export function analyzeWorkspace(files: ProjectFile[]): DiagnosticItem[] {
  const all: DiagnosticItem[] = [];
  for (const f of files) all.push(...analyzeFile(f));
  return all;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
