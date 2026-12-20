import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Command, FileCode2, Search } from 'lucide-react';
import type { ProjectFile } from '../types/ide';

export interface PaletteAction {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  onRun: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  files: ProjectFile[];
  onSelectFile: (path: string) => void;
  actions: PaletteAction[];
}

export function CommandPalette({
  open,
  onClose,
  files,
  onSelectFile,
  actions,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const actionItems = actions
      .filter((a) => !q || a.label.toLowerCase().includes(q) || a.category.toLowerCase().includes(q))
      .map((a) => ({
        id: `act-${a.id}`,
        kind: 'action' as const,
        label: a.label,
        meta: a.category,
        shortcut: a.shortcut,
        run: () => {
          a.onRun();
          onClose();
        },
      }));

    const fileItems = files
      .filter((f) => !q || f.path.toLowerCase().includes(q))
      .map((f) => ({
        id: `file-${f.id}`,
        kind: 'file' as const,
        label: f.path,
        meta: f.language,
        shortcut: undefined,
        run: () => {
          onSelectFile(f.path);
          onClose();
        },
      }));

    return q ? [...fileItems, ...actionItems] : [...actionItems, ...fileItems];
  }, [query, actions, files, onSelectFile, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-3.5 py-2.5">
          <Search className="h-4 w-4 text-[var(--text-muted)]" />
          <input
            ref={inputRef}
            type="text"
            aria-label="Type a command or file name"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(i + 1, Math.max(0, items.length - 1)));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter' && items[activeIdx]) {
                e.preventDefault();
                items[activeIdx].run();
              }
            }}
            placeholder="Search files or run a command..."
            className="flex-1 bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono-code text-[10px] text-[var(--text-muted)]">
            ESC
          </kbd>
        </div>

        <ul className="max-h-80 overflow-auto p-1.5">
          {items.length === 0 ? (
            <li className="px-3 py-6 text-center text-[13px] text-[var(--text-muted)]">
              No matching commands or files.
            </li>
          ) : (
            items.map((item, idx) => (
              <li key={item.id}>
                <button
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={item.run}
                  className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-[13px] transition-colors ${
                    idx === activeIdx
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {item.kind === 'file' ? (
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    ) : (
                      <Command className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                    )}
                    <span className="truncate font-mono-code text-[12px]">{item.label}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <span>{item.meta}</span>
                    {item.shortcut && (
                      <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono-code text-[10px]">
                        {item.shortcut}
                      </kbd>
                    )}
                  </div>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
