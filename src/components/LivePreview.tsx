import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Maximize2,
  Minimize2,
  Monitor,
  RefreshCw,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import type { ConsoleLogEntry, PreviewViewport, ProjectFile, ThemeMode } from '../types/ide';
import { buildPreviewHtml } from '../utils/previewBuilder';

interface LivePreviewProps {
  files: ProjectFile[];
  activeFilePath: string | null;
  viewport: PreviewViewport;
  theme?: ThemeMode;
  onViewportChange: (v: PreviewViewport) => void;
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onClose?: () => void;
  onOpenConsole?: () => void;
  onConsoleLog: (entry: Omit<ConsoleLogEntry, 'id'>) => void;
  runNonce?: number;
}

export const LivePreview = React.memo(function LivePreview({
  files,
  activeFilePath,
  viewport,
  theme = 'dark',
  onViewportChange,
  fullscreen = false,
  onToggleFullscreen,
  onClose,
  onOpenConsole,
  onConsoleLog,
  runNonce = 0,
}: LivePreviewProps) {
  const [reloadNonce, setReloadNonce] = useState(0);
  const [errorCount, setErrorCount] = useState(0);
  const [debouncedFiles, setDebouncedFiles] = useState(files);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const onConsoleLogRef = useRef(onConsoleLog);
  onConsoleLogRef.current = onConsoleLog;

  // Debounce rebuilds during rapid typing so editor stays silky 60fps
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedFiles(files), 220);
    return () => window.clearTimeout(t);
  }, [files]);

  // Explicit Run / Reload flushes immediately
  useEffect(() => {
    setDebouncedFiles(files);
    setErrorCount(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runNonce, reloadNonce]);

  const srcDoc = useMemo(
    () => buildPreviewHtml(debouncedFiles, activeFilePath ?? undefined, theme),
    [debouncedFiles, activeFilePath, theme]
  );

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;
      const payload = event.data as {
        __kodaPreviewLog?: boolean;
        level?: 'log' | 'warn' | 'error' | 'info';
        message?: string;
      };
      if (payload && payload.__kodaPreviewLog && typeof payload.message === 'string') {
        if (payload.level === 'error') {
          setErrorCount((c) => c + 1);
        }
        onConsoleLogRef.current({
          level: payload.level || 'log',
          message: payload.message,
          source: 'preview',
        });
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  const widthClass =
    viewport === 'mobile'
      ? 'w-[390px] max-w-full'
      : viewport === 'tablet'
        ? 'w-[768px] max-w-full'
        : 'w-full';

  const outputLabel = activeFilePath ? `Live Output · ${activeFilePath}` : 'Live Output';

  return (
    <div className="flex h-full flex-col bg-[var(--bg-canvas)]">
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-mono-code text-[11.5px] font-medium text-[var(--text-secondary)]">
            {outputLabel}
          </span>
          {errorCount > 0 && (
            <button
              type="button"
              onClick={onOpenConsole}
              title="Open Output console"
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/10 px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums text-[var(--danger)] hover:bg-rose-500/20"
            >
              <AlertTriangle className="h-3 w-3" />
              {errorCount}
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <div className="flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
            {(
              [
                { id: 'desktop', icon: Monitor, label: 'Desktop preview' },
                { id: 'tablet', icon: Tablet, label: 'Tablet preview' },
                { id: 'mobile', icon: Smartphone, label: 'Mobile preview' },
              ] as const
            ).map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                type="button"
                aria-label={label}
                title={label}
                onClick={() => onViewportChange(id)}
                className={`rounded p-1 transition-colors ${
                  viewport === id
                    ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-label="Reload preview"
            title="Re-run output"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="rounded p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>

          {onToggleFullscreen && (
            <button
              type="button"
              aria-label={fullscreen ? 'Split view' : 'Full preview'}
              title={fullscreen ? 'Split view' : 'Full output view'}
              onClick={onToggleFullscreen}
              className="rounded p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          )}

          {onClose && (
            <button
              type="button"
              aria-label="Close preview"
              title="Close preview"
              onClick={onClose}
              className="rounded p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-1 justify-center overflow-auto bg-[var(--bg-canvas)] p-2">
        <iframe
          ref={iframeRef}
          key={`${reloadNonce}-${runNonce}`}
          title="Live Code Output"
          sandbox="allow-scripts allow-forms allow-modals"
          srcDoc={srcDoc}
          className={`h-full rounded-md border border-[var(--border-subtle)] shadow-sm transition-all ${
            theme === 'dark' ? 'bg-[#0f172a]' : 'bg-white'
          } ${widthClass}`}
        />
      </div>
    </div>
  );
});
