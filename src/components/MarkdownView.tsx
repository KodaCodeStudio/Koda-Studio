import React from 'react';
import { Check, Copy, FilePlus2, GitCompare, Replace } from 'lucide-react';

interface MarkdownViewProps {
  content: string;
  onApplyCode?: (code: string, lang: string) => void;
  onInsertCode?: (code: string) => void;
  onPreviewDiff?: (code: string, lang: string) => void;
  onCreateFile?: (code: string, lang: string) => void;
}

interface Segment {
  kind: 'text' | 'code';
  content: string;
  lang?: string;
}

function splitSegments(md: string): Segment[] {
  const segments: Segment[] = [];
  const regex = /```([\w-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(md)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', content: md.slice(lastIndex, match.index) });
    }
    segments.push({ kind: 'code', lang: match[1] || 'text', content: match[2].replace(/\n$/, '') });
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < md.length) {
    segments.push({ kind: 'text', content: md.slice(lastIndex) });
  }
  return segments;
}

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = pattern.exec(text)) !== null) {
    if (m.index > last) {
      parts.push(text.slice(last, m.index));
    }
    const token = m[0];
    if (token.startsWith('**')) {
      parts.push(
        <strong key={idx++} className="font-semibold text-[var(--text-primary)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`')) {
      parts.push(
        <code
          key={idx++}
          className="rounded bg-[var(--bg-hover)] px-1 py-0.5 font-mono-code text-[0.9em] text-[var(--text-primary)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else {
      parts.push(<em key={idx++}>{token.slice(1, -1)}</em>);
    }
    last = pattern.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function CodeBlock({
  code,
  lang,
  onApplyCode,
  onInsertCode,
  onPreviewDiff,
  onCreateFile,
}: {
  code: string;
  lang: string;
  onApplyCode?: (code: string, lang: string) => void;
  onInsertCode?: (code: string) => void;
  onPreviewDiff?: (code: string, lang: string) => void;
  onCreateFile?: (code: string, lang: string) => void;
}) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="my-2.5 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-terminal)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] text-[var(--text-muted)]">
        <span className="font-mono-code">{lang || 'code'}</span>
        <div className="flex items-center gap-1">
          {onInsertCode && (
            <button
              type="button"
              onClick={() => onInsertCode(code)}
              title="Insert at cursor"
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              Insert
            </button>
          )}
          {onPreviewDiff && (
            <button
              type="button"
              onClick={() => onPreviewDiff(code, lang)}
              title="Compare in Diff view"
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <GitCompare className="h-3 w-3" />
              Diff
            </button>
          )}
          {onApplyCode && (
            <button
              type="button"
              onClick={() => onApplyCode(code, lang)}
              title="Replace active file"
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--accent)] hover:bg-[var(--accent-soft)]"
            >
              <Replace className="h-3 w-3" />
              Apply
            </button>
          )}
          {onCreateFile && (
            <button
              type="button"
              onClick={() => onCreateFile(code, lang)}
              title="Save as new file"
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <FilePlus2 className="h-3 w-3" />
              File
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            title="Copy code"
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {copied ? <Check className="h-3 w-3 text-[var(--success)]" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3 font-mono-code text-[12px] leading-relaxed text-[var(--text-primary)]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownView({
  content,
  onApplyCode,
  onInsertCode,
  onPreviewDiff,
  onCreateFile,
}: MarkdownViewProps) {
  const segments = React.useMemo(() => splitSegments(content), [content]);

  return (
    <div className="space-y-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
      {segments.map((seg, i) => {
        if (seg.kind === 'code') {
          return (
            <CodeBlock
              key={i}
              code={seg.content}
              lang={seg.lang || 'text'}
              onApplyCode={onApplyCode}
              onInsertCode={onInsertCode}
              onPreviewDiff={onPreviewDiff}
              onCreateFile={onCreateFile}
            />
          );
        }

        const lines = seg.content.split('\n');
        return (
          <div key={i} className="space-y-1">
            {lines.map((line, j) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={j} className="h-1" />;
              if (trimmed.startsWith('### ')) {
                return (
                  <h4 key={j} className="pt-1.5 text-[13px] font-semibold text-[var(--text-primary)]">
                    {renderInline(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith('## ')) {
                return (
                  <h3 key={j} className="pt-2 text-[14px] font-semibold text-[var(--text-primary)]">
                    {renderInline(trimmed.slice(3))}
                  </h3>
                );
              }
              if (trimmed.startsWith('# ')) {
                return (
                  <h2 key={j} className="pt-2 text-[15px] font-semibold text-[var(--text-primary)]">
                    {renderInline(trimmed.slice(2))}
                  </h2>
                );
              }
              if (/^[-*]\s+/.test(trimmed)) {
                return (
                  <div key={j} className="flex gap-2 pl-1">
                    <span className="mt-0.5 text-[var(--text-muted)]">·</span>
                    <span>{renderInline(trimmed.slice(2))}</span>
                  </div>
                );
              }
              if (/^\d+\.\s+/.test(trimmed)) {
                const match = trimmed.match(/^(\d+\.)\s+(.*)$/);
                return (
                  <div key={j} className="flex gap-2 pl-1">
                    <span className="tabular-nums text-[var(--text-muted)]">{match?.[1]}</span>
                    <span>{renderInline(match?.[2] || trimmed)}</span>
                  </div>
                );
              }
              return <p key={j}>{renderInline(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}
