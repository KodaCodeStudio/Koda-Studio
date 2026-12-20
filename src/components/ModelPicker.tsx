import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, RefreshCw, Search } from 'lucide-react';
import { filterModelOptions, type ModelOption } from '../utils/providers';

interface ModelPickerProps {
  id: string;
  label: string;
  value: string;
  models: ModelOption[];
  isLive: boolean;
  loading: boolean;
  hasKey: boolean;
  error?: string | null;
  onChange: (modelId: string) => void;
  onFetchModels: () => void;
}

export const ModelPicker = React.memo(function ModelPicker({
  id,
  label,
  value,
  models,
  isLive,
  loading,
  hasKey,
  error,
  onChange,
  onFetchModels,
}: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const filtered = useMemo(() => filterModelOptions(models, query), [models, query]);

  const statusText = isLive
    ? `${models.length} live · A–Z`
    : models.length > 0
      ? `${models.length} preset · A–Z`
      : 'Type model ID';

  return (
    <div ref={wrapRef} className="relative space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <label htmlFor={id} className="font-medium text-[var(--text-secondary)]">
          Model
        </label>
        <div className="flex items-center gap-2">
          <span
            className={`tabular-nums text-[10px] ${
              isLive ? 'text-[var(--success)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {statusText}
          </span>
          <button
            type="button"
            onClick={onFetchModels}
            disabled={loading}
            aria-label={`Load all models for ${label}`}
            title={hasKey ? 'Fetch all available models (A–Z) from API' : 'Enter API key first'}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)]/50 hover:text-[var(--accent)] disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-2.5 w-2.5 animate-spin" />
            ) : (
              <RefreshCw className="h-2.5 w-2.5" />
            )}
            <span>Load all</span>
          </button>
        </div>
      </div>

      {/* Main editable input + dropdown trigger */}
      <div className="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-all focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent-soft)]">
        <input
          id={id}
          type="text"
          aria-label={`${label} model`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setOpen(true)}
          placeholder="Select or type model ID"
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 font-mono-code text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
        <button
          type="button"
          aria-label={`Toggle ${label} model list`}
          onClick={() => {
            setOpen((prev) => {
              const next = !prev;
              if (next) setTimeout(() => searchRef.current?.focus(), 20);
              return next;
            });
          }}
          className="px-2 py-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {error && (
        <p className="text-[10px] leading-snug text-[var(--danger)]">{error}</p>
      )}

      {/* Searchable dropdown popover — ALL models A–Z, zero truncation */}
      {open && (
        <div
          role="listbox"
          aria-label={`${label} available models`}
          className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl"
        >
          <div className="flex items-center gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5">
            <Search className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search all ${models.length} models (A–Z)...`}
              aria-label="Filter models"
              className="w-full bg-transparent text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>

          <div className="max-h-64 overflow-auto p-1">
            {filtered.length === 0 ? (
              <div className="px-2.5 py-3 text-center text-[11px] text-[var(--text-muted)]">
                {models.length === 0
                  ? 'Enter your API key and click Load all, or type a model ID.'
                  : 'No matching models.'}
              </div>
            ) : (
              filtered.map((m) => {
                const selected = m.id === value;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onChange(m.id);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left transition-colors ${
                      selected
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono-code text-[11px]">{m.id}</div>
                      {m.name !== m.id && (
                        <div className="truncate text-[10px] text-[var(--text-muted)]">{m.name}</div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {m.tag && (
                        <span className="text-[10px] text-[var(--text-muted)]">{m.tag}</span>
                      )}
                      {selected && <Check className="h-3 w-3 text-[var(--accent)]" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
});
