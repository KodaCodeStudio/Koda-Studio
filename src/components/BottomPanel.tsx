import React, { useEffect, useRef, useState } from 'react';
import { Play, Terminal as TerminalIcon, Trash2, X } from 'lucide-react';
import type { BottomTab, ConsoleLogEntry, DiagnosticItem, TerminalEntry } from '../types/ide';
import { TERMINAL_COMMANDS } from '../utils/terminal';

interface BottomPanelProps {
  activeTab: BottomTab;
  onTabChange: (tab: BottomTab) => void;
  onClose: () => void;
  height: number;
  onResizeStart: (e: React.MouseEvent) => void;
  terminalEntries: TerminalEntry[];
  onTerminalSubmit: (cmd: string) => void;
  onClearTerminal: () => void;
  fileNames: string[];
  diagnostics: DiagnosticItem[];
  onJumpToDiagnostic: (d: DiagnosticItem) => void;
  consoleLogs: ConsoleLogEntry[];
  onClearConsole: () => void;
  onRunAll: () => void;
  onFixWithAi?: (d: DiagnosticItem) => void;
}

export const BottomPanel = React.memo(function BottomPanel({
  activeTab,
  onTabChange,
  onClose,
  height,
  onResizeStart,
  terminalEntries,
  onTerminalSubmit,
  onClearTerminal,
  fileNames,
  diagnostics,
  onJumpToDiagnostic,
  consoleLogs,
  onClearConsole,
  onRunAll,
  onFixWithAi,
}: BottomPanelProps) {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [terminalEntries, consoleLogs, activeTab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = input.trim();
    if (!cmd) return;
    setHistory((prev) => [cmd, ...prev.slice(0, 49)]);
    setHistoryIdx(-1);
    setInput('');
    onTerminalSubmit(cmd);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!history.length) return;
      const next = Math.min(historyIdx + 1, history.length - 1);
      setHistoryIdx(next);
      setInput(history[next]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIdx <= 0) { setHistoryIdx(-1); setInput(''); return; }
      const next = historyIdx - 1;
      setHistoryIdx(next);
      setInput(history[next]);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const parts = input.split(' ');
      const last = parts[parts.length - 1] || '';
      if (!last) return;
      const pool = parts.length === 1 ? TERMINAL_COMMANDS : fileNames;
      const match = pool.find((item) => item.toLowerCase().startsWith(last.toLowerCase()));
      if (match) { parts[parts.length - 1] = match; setInput(parts.join(' ')); }
    }
  };

  return (
    <div style={{ height }} className="flex shrink-0 flex-col border-t border-[var(--border-subtle)] bg-[var(--bg-terminal)]">
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize panel"
        onMouseDown={onResizeStart}
        className="h-1 w-full cursor-row-resize hover:bg-[var(--accent)]/50"
      />
      <div className="flex items-center justify-between gap-1 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2">
        <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto" role="tablist">
          {(['terminal', 'output', 'problems'] as const).map((t) => {
            const count = t === 'problems' ? diagnostics.length : t === 'output' ? consoleLogs.length : 0;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={activeTab === t}
                onClick={() => onTabChange(t)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-[12px] font-medium capitalize whitespace-nowrap ${
                  activeTab === t
                    ? 'border-[var(--accent)] text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t === 'terminal' && <TerminalIcon className="h-3.5 w-3.5" />}
                <span>{t}</span>
                {count > 0 && <span className="tabular-nums text-[10px] text-[var(--text-muted)]">{count}</span>}
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={onRunAll}
            aria-label="Run all"
            title="Run All (Ctrl+Shift+Enter)"
            className="inline-flex items-center gap-1 rounded p-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:px-2"
          >
            <Play className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
            <span className="hidden sm:inline">Run All</span>
          </button>
          <button
            type="button"
            aria-label="Clear"
            onClick={activeTab === 'output' ? onClearConsole : onClearTerminal}
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Close panel"
            onClick={onClose}
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        onClick={() => activeTab === 'terminal' && inputRef.current?.focus()}
        className="flex-1 overflow-auto p-2.5 font-mono-code text-[12px]"
      >
        {activeTab === 'terminal' && (
          <div className="space-y-0.5">
            {terminalEntries.map((entry) => (
              <div
                key={entry.id}
                className={`whitespace-pre-wrap break-words leading-5 ${
                  entry.type === 'command'
                    ? 'text-[var(--accent)]'
                    : entry.type === 'error'
                      ? 'text-[var(--danger)]'
                      : entry.type === 'success'
                        ? 'text-[var(--success)]'
                        : 'text-[var(--text-primary)]'
                }`}
              >
                {entry.type === 'command' ? `$ ${entry.text}` : entry.text}
              </div>
            ))}
            <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-0.5">
              <span className="select-none text-[var(--accent)]">$</span>
              <input
                ref={inputRef}
                type="text"
                aria-label="Terminal input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="help | ls | touch app.py | run | run-all"
                autoComplete="off"
                spellCheck={false}
                className="w-full bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </form>
          </div>
        )}

        {activeTab === 'output' && (
          <div className="space-y-1">
            {consoleLogs.length === 0 ? (
              <div className="py-4 text-center text-[12px] text-[var(--text-muted)]">—</div>
            ) : (
              consoleLogs.map((log) => (
                <div
                  key={log.id}
                  className={`whitespace-pre-wrap break-words ${
                    log.level === 'error'
                      ? 'text-[var(--danger)]'
                      : log.level === 'warn'
                        ? 'text-[var(--warning)]'
                        : log.level === 'info'
                          ? 'text-[var(--text-secondary)]'
                          : 'text-[var(--text-primary)]'
                  }`}
                >
                  {log.message}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'problems' && (
          <div className="divide-y divide-[var(--border-subtle)]">
            {diagnostics.length === 0 ? (
              <div className="py-4 text-center text-[12px] text-[var(--success)]">0 errors</div>
            ) : (
              diagnostics.map((d) => (
                <div
                  key={d.id}
                  className="flex w-full items-center justify-between gap-2 px-1 py-1.5 hover:bg-[var(--bg-hover)]"
                >
                  <button
                    type="button"
                    onClick={() => onJumpToDiagnostic(d)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                  >
                    <span className={`truncate ${d.severity === 'error' ? 'text-[var(--danger)]' : 'text-[var(--warning)]'}`}>
                      {d.message}
                    </span>
                    <span className="shrink-0 tabular-nums text-[11px] text-[var(--text-muted)]">
                      {d.filePath}:{d.line}
                    </span>
                  </button>
                  {onFixWithAi && (
                    <button
                      type="button"
                      onClick={() => onFixWithAi(d)}
                      className="shrink-0 rounded border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)] hover:bg-[var(--accent)]/20"
                    >
                      Fix
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
});
