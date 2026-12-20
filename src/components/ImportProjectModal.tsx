import React from 'react';
import { FolderGit2, FileArchive, Layers, Replace, X } from 'lucide-react';
import type { ImportSummary } from '../types/ide';
import { formatBytes } from '../utils/analyzer';

interface ImportProjectModalProps {
  summary: ImportSummary | null;
  existingCount: number;
  onReplace: () => void;
  onMerge: () => void;
  onCancel: () => void;
}

export function ImportProjectModal({
  summary,
  existingCount,
  onReplace,
  onMerge,
  onCancel,
}: ImportProjectModalProps) {
  if (!summary) return null;

  const previewPaths = summary.files.slice(0, 14).map((f) => f.path);
  const moreCount = Math.max(0, summary.files.length - previewPaths.length);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onMouseDown={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import project"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {summary.source === 'zip' ? (
              <FileArchive className="h-4 w-4 shrink-0 text-[var(--accent)]" />
            ) : (
              <FolderGit2 className="h-4 w-4 shrink-0 text-[var(--accent)]" />
            )}
            <h2 className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
              Import {summary.projectName}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Cancel import"
            onClick={onCancel}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          {/* Unboxed clean metadata summary */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] tabular-nums text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-primary)]">
              {summary.files.length} files detected
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatBytes(summary.totalBytes)}</span>
            {summary.skippedCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--text-muted)]">
                  {summary.skippedCount} ignored (binaries/build dirs)
                </span>
              </>
            )}
          </div>

          {summary.languages.length > 0 && (
            <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
              {summary.languages.map((l, idx) => (
                <React.Fragment key={l.label}>
                  {idx > 0 && <span className="mx-1.5">·</span>}
                  <span>
                    {l.label} ({l.count})
                  </span>
                </React.Fragment>
              ))}
            </div>
          )}

          {/* File list preview */}
          <div className="max-h-52 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 font-mono-code text-[11px] text-[var(--text-secondary)]">
            {previewPaths.map((p) => (
              <div key={p} className="truncate py-0.5">
                {p}
              </div>
            ))}
            {moreCount > 0 && (
              <div className="pt-1 text-[var(--text-muted)]">
                + {moreCount} more files
              </div>
            )}
          </div>

          {summary.files.length === 0 && (
            <p className="text-[12px] text-[var(--danger)]">
              No readable text or source code files were found in this upload.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
          {existingCount > 0 && summary.files.length > 0 && (
            <button
              type="button"
              onClick={onMerge}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent)]/45 bg-[var(--accent-soft)] px-3 py-1.5 text-[12px] font-medium text-[var(--accent)] hover:bg-[var(--accent)]/20"
            >
              <Layers className="h-3.5 w-3.5" />
              Merge files
            </button>
          )}
          <button
            type="button"
            disabled={summary.files.length === 0}
            onClick={onReplace}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-[12px] font-medium text-white transition-all hover:bg-[var(--accent-hover)] disabled:opacity-40"
          >
            <Replace className="h-3.5 w-3.5" />
            Replace workspace
          </button>
        </div>
      </div>
    </div>
  );
}
