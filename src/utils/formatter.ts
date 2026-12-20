import type { LanguageId } from '../types/ide';

export function formatCode(content: string, language: LanguageId, tabSize: number = 2): string {
  const indentUnit = ' '.repeat(tabSize);

  if (language === 'json') {
    const parsed = JSON.parse(content);
    return JSON.stringify(parsed, null, tabSize) + '\n';
  }

  if (language === 'html' || language === 'xml') {
    return formatMarkup(content, indentUnit);
  }

  if (language === 'css') {
    return formatCss(content, indentUnit);
  }

  if (
    language === 'javascript' ||
    language === 'typescript' ||
    language === 'jsx' ||
    language === 'tsx' ||
    language === 'java' ||
    language === 'cpp' ||
    language === 'rust' ||
    language === 'go' ||
    language === 'php'
  ) {
    return formatBraceLanguage(content, indentUnit);
  }

  // Default: trim trailing spaces & normalize newlines
  return (
    content
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => line.replace(/[ \t]+$/g, ''))
      .join('\n')
      .trimEnd() + '\n'
  );
}

function formatBraceLanguage(code: string, unit: string): string {
  const lines = code.replace(/\r\n/g, '\n').split('\n');
  let depth = 0;
  const out: string[] = [];

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      if (out.length > 0 && out[out.length - 1] !== '') out.push('');
      continue;
    }

    const startsWithClose = /^[}\])]/.test(trimmed);
    if (startsWithClose) depth = Math.max(0, depth - 1);

    out.push(unit.repeat(depth) + trimmed);

    // Count net brace delta ignoring simple strings
    const stripped = trimmed
      .replace(/\/\/.*$/, '')
      .replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, '');
    const opens = (stripped.match(/[{\[(]/g) || []).length;
    const closes = (stripped.match(/[}\])]/g) || []).length;
    const delta = opens - closes + (startsWithClose ? 1 : 0);
    depth = Math.max(0, depth + delta);
  }

  return out.join('\n').trimEnd() + '\n';
}

function formatCss(code: string, unit: string): string {
  const normalized = code
    .replace(/\r\n/g, '\n')
    .replace(/\s*{\s*/g, ' {\n')
    .replace(/;\s*/g, ';\n')
    .replace(/\s*}\s*/g, '\n}\n\n');
  return formatBraceLanguage(normalized, unit).replace(/\n{3,}/g, '\n\n');
}

function formatMarkup(code: string, unit: string): string {
  const voidTags = new Set([
    'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
  ]);
  const tokens = code.replace(/>\s+</g, '>\n<').replace(/\r\n/g, '\n').split('\n');
  let depth = 0;
  const out: string[] = [];

  for (const raw of tokens) {
    const line = raw.trim();
    if (!line) continue;

    const isClose = /^<\//.test(line);
    const isDecl = /^<!|^<\?/.test(line);
    if (isClose) depth = Math.max(0, depth - 1);

    out.push(unit.repeat(depth) + line);

    if (!isClose && !isDecl && /^<([a-zA-Z][\w:-]*)\b/.test(line)) {
      const tagMatch = line.match(/^<([a-zA-Z][\w:-]*)\b/);
      const tag = tagMatch ? tagMatch[1].toLowerCase() : '';
      const selfClosing = /\/>$/.test(line) || voidTags.has(tag);
      const closedOnSameLine = new RegExp(`</${tag}>\\s*$`, 'i').test(line);
      if (!selfClosing && !closedOnSameLine) depth++;
    }
  }

  return out.join('\n') + '\n';
}

export function minifyCode(content: string, language: LanguageId): string {
  if (language === 'json') {
    return JSON.stringify(JSON.parse(content));
  }
  if (language === 'css') {
    return content
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s*([{}:;,])\s*/g, '$1')
      .trim();
  }
  if (language === 'html' || language === 'xml') {
    return content
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/>\s+</g, '><')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  return content
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\s)\/\/.*$/gm, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sortJsonKeys(content: string, tabSize: number = 2): string {
  const sortDeep = (val: unknown): unknown => {
    if (Array.isArray(val)) return val.map(sortDeep);
    if (val && typeof val === 'object') {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(val as Record<string, unknown>).sort()) {
        out[key] = sortDeep((val as Record<string, unknown>)[key]);
      }
      return out;
    }
    return val;
  };
  return JSON.stringify(sortDeep(JSON.parse(content)), null, tabSize) + '\n';
}

export function jsonToTypeScript(content: string, rootName = 'RootObject'): string {
  const data = JSON.parse(content) as unknown;
  const interfaces: string[] = [];

  const toPascal = (str: string) =>
    str
      .replace(/[^a-zA-Z0-9]+/g, ' ')
      .split(' ')
      .filter(Boolean)
      .map((s) => s[0].toUpperCase() + s.slice(1))
      .join('') || 'Item';

  const infer = (value: unknown, name: string): string => {
    if (value === null) return 'null';
    if (Array.isArray(value)) {
      if (value.length === 0) return 'unknown[]';
      const inner = infer(value[0], `${name}Item`);
      return inner.includes(' | ') ? `(${inner})[]` : `${inner}[]`;
    }
    if (typeof value === 'object') {
      const ifaceName = toPascal(name);
      const entries = Object.entries(value as Record<string, unknown>);
      const lines = entries.map(([k, v]) => {
        const key = /^[a-zA-Z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
        return `  ${key}: ${infer(v, k)};`;
      });
      interfaces.push(`export interface ${ifaceName} {\n${lines.join('\n')}\n}`);
      return ifaceName;
    }
    return typeof value;
  };

  const rootType = infer(data, rootName);
  if (interfaces.length === 0) {
    return `export type ${rootName} = ${rootType};\n`;
  }
  return interfaces.reverse().join('\n\n') + '\n';
}
