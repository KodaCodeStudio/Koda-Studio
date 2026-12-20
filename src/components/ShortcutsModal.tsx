import React from 'react';
import { X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  ['Ctrl + K / P', 'Quick open & commands'],
  ['Ctrl + S', 'Save'],
  ['Ctrl + Enter', 'Run file'],
  ['Ctrl + Shift + Enter', 'Run all'],
  ['Ctrl + N', 'New file'],
  ['Ctrl + W', 'Close tab'],
  ['Ctrl + 1–9', 'Switch tab'],
  ['Ctrl + B', 'Toggle files'],
  ['Ctrl + J', 'Toggle terminal'],
  ['Ctrl + Shift + A', 'Toggle AI Team'],
  ['Ctrl + Shift + P', 'Toggle preview'],
  ['Ctrl + Shift + D', 'Toggle theme'],
  ['Ctrl + E', 'Export ZIP'],
  ['Alt + Shift + F', 'Format file'],
  ['Ctrl + F', 'Find in file'],
  ['Ctrl + /', 'Shortcuts'],
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shortcuts"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-sm overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
          <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">Shortcuts</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-96 divide-y divide-[var(--border-subtle)] overflow-auto p-1.5">
          {SHORTCUTS.map(([keys, desc]) => (
            <div key={keys} className="flex items-center justify-between px-2.5 py-1.5 text-[12px]">
              <span className="text-[var(--text-secondary)]">{desc}</span>
              <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono-code text-[10px] text-[var(--text-primary)]">
                {keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
