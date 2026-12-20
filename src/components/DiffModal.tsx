import React, { useMemo } from 'react';
import { Check, GitCompare, X } from 'lucide-react';
import { diffLines } from 'diff';

interface DiffModalProps {
  open: boolean;
  filePath: string;
  original: string;
  modified: string;
  onApply: () => void;
  onClose: () => void;
}

export function DiffModal({
  open,
  filePath,
  original,
  modified,
  onApply,
  onClose,
}: DiffModalProps) {
  const { parts, added, removed } = useMemo(() => {
    if (!open) return { parts: [], added: 0, removed: 0 };
    const diffs = diffLines(original, modified);
    let a = 0;
    let r = 0;
    for (const d of diffs) {
      const count = d.value.split('\n').filter((l, i, arr) => i < arr.length - 1 || l !== '').length;
      if (d.added) a += count;
      if (d.removed) r += count;
    }
    return { parts: diffs, added: a, removed: r };
  }, [open, original, modified]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Compare changes"
        onMouseDown={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <GitCompare className="h-4 w-4 shrink-0 text-[var(--accent)]" />
            <span className="truncate font-mono-code text-[13px] font-semibold text-[var(--text-primary)]">
              {filePath}
            </span>
            <span className="shrink-0 font-mono-code text-[11px] tabular-nums">
              <span className="text-emerald-500">+{added}</span>
              <span className="mx-1 text-[var(--text-muted)]">/</span>
              <span className="text-rose-500">-{removed}</span>
            </span>
          </div>
          <button
            type="button"
            aria-label="Close diff"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-auto bg-[var(--bg-editor)] p-3 font-mono-code text-[12px] leading-5">
          {parts.map((part, idx) => {
            const lines = part.value.replace(/\n$/, '').split('\n');
            const bg = part.added
              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : part.removed
                ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300 line-through decoration-rose-500/40'
                : 'text-[var(--text-secondary)]';
            const prefix = part.added ? '+' : part.removed ? '-' : ' ';
            return (
              <div key={idx}>
                {lines.map((line, li) => (
                  <div key={li} className={`flex gap-3 whitespace-pre-wrap break-all px-2 py-0.5 ${bg}`}>
                    <span className="w-3 shrink-0 select-none opacity-70">{prefix}</span>
                    <span>{line || ' '}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onApply();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[var(--accent-hover)]"
          >
            <Check className="h-3.5 w-3.5" />
            Apply changes
          </button>
        </div>
      </div>
    </div>
  );
}
