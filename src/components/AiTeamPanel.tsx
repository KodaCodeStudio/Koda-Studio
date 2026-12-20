import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  AtSign,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Columns2,
  Copy,
  Eye,
  EyeOff,
  FilePlus2,
  FlaskConical,
  Gauge,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Maximize2,
  MessageSquarePlus,
  Play,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AiAdvancedOptions,
  AiChatMessage,
  AiContextFlags,
  AiProviderId,
  AiSlotConfig,
  AiTeamResultItem,
} from '../types/ide';
import { cleanApiKey, fetchProviderModels } from '../utils/aiClient';
import {
  AI_PROVIDERS,
  ROLE_META,
  extractFilesFromAiText,
  extractFirstCodeBlock,
  getProviderMeta,
  mergeModelOptions,
  type ModelOption,
} from '../utils/providers';
import { MarkdownView } from './MarkdownView';
import { ModelPicker } from './ModelPicker';

export type AiUIMode = 'single' | 'team';
export type AiLayoutMode = 'full' | 'side';

const PERSONA_PRESETS: Array<{ id: AiAdvancedOptions['preset']; label: string; prompt: string }> = [
  { id: 'default', label: 'Balanced', prompt: '' },
  { id: 'architect', label: 'Architect', prompt: 'Focus on clean modular architecture, scalability, and strict typing.' },
  { id: 'debugger', label: 'Debugger', prompt: 'Trace root causes methodically. Output minimal, exact bug fixes with clear reasoning.' },
  { id: 'security', label: 'Security', prompt: 'Audit for injection, XSS, auth flaws, SSRF, secrets, and unsafe parsing.' },
  { id: 'performance', label: 'Speed', prompt: 'Optimize runtime latency, memory usage, re-renders, and algorithmic complexity.' },
  { id: 'ui', label: 'UI Craft', prompt: 'Design clean, modern, accessible, responsive light/dark UI with crisp spacing.' },
];

const SLASH_COMMANDS = [
  { cmd: '/fix', label: 'Fix bugs & errors', template: 'Find and fix every bug, syntax error, and edge case. Output complete corrected files using ### FILE: path headers.' },
  { cmd: '/refactor', label: 'Refactor & optimize', template: 'Refactor and optimize for clarity, speed, and maintainability while preserving all behavior. Output updated files.' },
  { cmd: '/explain', label: 'Explain code', template: 'Explain how this code works step by step, highlighting key flows and edge cases.' },
  { cmd: '/tests', label: 'Write unit tests', template: 'Write clean unit tests covering main behavior, edge cases, and failure paths.' },
  { cmd: '/audit', label: 'Security audit', template: 'Perform a thorough security and reliability audit and provide exact hardened fixes.' },
  { cmd: '/docs', label: 'Add docs & types', template: 'Add concise docstrings, inline comments for non-obvious logic, and clean type definitions.' },
  { cmd: '/build', label: 'Build full web app', template: 'Build a complete, responsive, polished web app using ### FILE: index.html, ### FILE: styles.css, and ### FILE: app.js.' },
  { cmd: '/convert', label: 'Convert language', template: 'Convert this code cleanly to TypeScript (or specify target language) preserving full behavior.' },
];

interface AiTeamPanelProps {
  slots: AiSlotConfig[];
  onUpdateSlot: (id: string, patch: Partial<AiSlotConfig>) => void;
  mode: 'collab' | 'parallel';
  onModeChange: (m: 'collab' | 'parallel') => void;
  layout?: AiLayoutMode;
  onToggleLayout?: () => void;
  busy: boolean;
  error: string | null;
  messages: AiChatMessage[];
  onClearChat: () => void;
  onDeleteMessage: (id: string) => void;
  onCancel: () => void;
  onRunTeam: (prompt: string, overrideSlots?: AiSlotConfig[]) => void;
  onApplyFiles: (files: Array<{ path: string; content: string }>) => void;
  onApplyToActive: (code: string) => void;
  onInsertCode: (code: string) => void;
  onPreviewDiff: (code: string, pathHint?: string) => void;
  onCreateFileFromCode: (code: string, lang: string) => void;
  onClose: () => void;
  activeFileName?: string;
  activeLanguage?: string;
  selectionLength: number;
  projectFilePaths: string[];
  diagnosticsCount?: number;
  contextFlags: AiContextFlags;
  onContextFlagsChange: (next: AiContextFlags) => void;
  advancedOptions: AiAdvancedOptions;
  onAdvancedOptionsChange: (next: AiAdvancedOptions) => void;
  externalPromptSeed?: { id: number; text: string } | null;
}

export const AiTeamPanel = React.memo(function AiTeamPanel({
  slots,
  onUpdateSlot,
  mode,
  onModeChange,
  layout = 'full',
  onToggleLayout,
  busy,
  error,
  messages,
  onClearChat,
  onDeleteMessage,
  onCancel,
  onRunTeam,
  onApplyFiles,
  onApplyToActive,
  onInsertCode,
  onPreviewDiff,
  onCreateFileFromCode,
  onClose,
  activeFileName,
  selectionLength,
  projectFilePaths,
  diagnosticsCount = 0,
  contextFlags,
  onContextFlagsChange,
  advancedOptions,
  onAdvancedOptionsChange,
  externalPromptSeed,
}: AiTeamPanelProps) {
  const [uiMode, setUiMode] = useState<AiUIMode>('single');
  const [prompt, setPrompt] = useState('');
  const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [configCollapsed, setConfigCollapsed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [slashOpen, setSlashOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<'setup' | 'chat'>('setup');

  // Live models cache strictly in memory
  const [liveModels, setLiveModels] = useState<Record<string, ModelOption[]>>({});
  const [loadingModels, setLoadingModels] = useState<Record<string, boolean>>({});
  const [modelErrors, setModelErrors] = useState<Record<string, string | null>>({});
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const lastSeedIdRef = useRef<number>(0);

  React.useEffect(() => {
    if (externalPromptSeed && externalPromptSeed.id !== lastSeedIdRef.current) {
      lastSeedIdRef.current = externalPromptSeed.id;
      setPrompt(externalPromptSeed.text);
      setMobileTab('chat');
      setTimeout(() => composerRef.current?.focus(), 40);
    }
  }, [externalPromptSeed]);

  const primarySlot = slots[0];
  const activeSlots = uiMode === 'single' ? [primarySlot] : slots.filter((s) => s.enabled);
  const missingKeySlots = activeSlots.filter((s) => !s?.apiKey.trim());
  const allKeysReady = activeSlots.length > 0 && missingKeySlots.length === 0;
  const enabledCount = slots.filter((s) => s.enabled).length;
  const isFull = layout === 'full';

  const handleLoadModels = useCallback(
    async (slot: AiSlotConfig) => {
      const cacheKey = `${slot.id}:${slot.provider}`;
      const apiKey = cleanApiKey(slot.apiKey);
      if (!apiKey) {
        setModelErrors((prev) => ({
          ...prev,
          [slot.id]: 'Enter your API key first to load models.',
        }));
        return;
      }
      if (slot.provider === 'custom' && !slot.baseUrl?.trim()) {
        setModelErrors((prev) => ({
          ...prev,
          [slot.id]: 'Enter a Base URL first.',
        }));
        return;
      }

      setModelErrors((prev) => ({ ...prev, [slot.id]: null }));
      setLoadingModels((prev) => ({ ...prev, [slot.id]: true }));
      try {
        const fetched = await fetchProviderModels({
          provider: slot.provider,
          apiKey,
          baseUrl: slot.baseUrl,
        });
        if (fetched.length === 0) {
          setModelErrors((prev) => ({
            ...prev,
            [slot.id]: 'No models returned by provider.',
          }));
        } else {
          setLiveModels((prev) => ({ ...prev, [cacheKey]: fetched }));
          if (!slot.model || !fetched.some((m) => m.id === slot.model)) {
            onUpdateSlot(slot.id, { model: fetched[0].id });
          }
        }
      } catch (err) {
        setModelErrors((prev) => ({
          ...prev,
          [slot.id]: err instanceof Error ? err.message : 'Failed to load models.',
        }));
      } finally {
        setLoadingModels((prev) => ({ ...prev, [slot.id]: false }));
      }
    },
    [onUpdateSlot]
  );

  const handleProviderChange = useCallback(
    (slot: AiSlotConfig, nextProvider: AiProviderId) => {
      const nextMeta = getProviderMeta(nextProvider);
      setModelErrors((prev) => ({ ...prev, [slot.id]: null }));
      onUpdateSlot(slot.id, {
        provider: nextProvider,
        model: nextMeta.defaultModel,
        apiKey: nextProvider === slot.provider ? slot.apiKey : '',
      });
    },
    [onUpdateSlot]
  );

  const handleCopyKeyToEnabled = useCallback(
    (source: AiSlotConfig) => {
      if (!source.apiKey.trim()) return;
      for (const s of slots) {
        if (s.id !== source.id && s.enabled && s.provider === source.provider) {
          onUpdateSlot(s.id, { apiKey: source.apiKey });
        }
      }
    },
    [slots, onUpdateSlot]
  );

  const handleSubmit = useCallback(
    (overridePrompt?: string) => {
      let text = (overridePrompt ?? prompt).trim();
      if (!text || busy) return;

      const slashMatch = SLASH_COMMANDS.find(
        (sc) => text === sc.cmd || text.startsWith(`${sc.cmd} `)
      );
      if (slashMatch) {
        const extra = text.slice(slashMatch.cmd.length).trim();
        text = extra ? `${slashMatch.template}\n\nExtra details: ${extra}` : slashMatch.template;
      }

      if (activeSlots.length === 0) {
        setLocalError('Enable at least one AI slot.');
        setMobileTab('setup');
        return;
      }
      if (missingKeySlots.length > 0) {
        const names = missingKeySlots
          .map((s) => (uiMode === 'single' ? getProviderMeta(s.provider).label : ROLE_META[s.role].short))
          .join(', ');
        setLocalError(`API key required for ${names}.`);
        setConfigCollapsed(false);
        setMobileTab('setup');
        return;
      }
      setLocalError(null);
      setSlashOpen(false);
      setMentionOpen(false);
      setPrompt('');
      setMobileTab('chat');

      if (uiMode === 'single') {
        onRunTeam(text, [{ ...primarySlot, enabled: true }]);
      } else {
        onRunTeam(text);
      }
    },
    [prompt, busy, activeSlots.length, missingKeySlots, uiMode, primarySlot, onRunTeam]
  );

  const handleQuickAction = (action: 'fix' | 'optimize' | 'explain' | 'tests' | 'audit' | 'webapp') => {
    const fileHint = activeFileName ? ` in \`${activeFileName}\`` : '';
    const prompts: Record<typeof action, string> = {
      fix: `Find and fix every bug, syntax error, and edge case${fileHint}. Output complete corrected files using ### FILE: path headers.`,
      optimize: `Optimize performance, readability, and structure${fileHint} while preserving all behavior. Output complete updated files.`,
      explain: `Explain how this code works${fileHint} clearly step by step.`,
      tests: `Write clean unit tests covering main behavior and edge cases${fileHint}.`,
      audit: `Audit${fileHint} for security vulnerabilities, validation gaps, and edge cases. Provide exact hardened code.`,
      webapp: `Build a complete, clean, responsive web app using ### FILE: index.html, ### FILE: styles.css, and ### FILE: app.js.`,
    };
    if (allKeysReady) {
      handleSubmit(prompts[action]);
    } else {
      setPrompt(prompts[action]);
      setLocalError('Enter your API key first to run.');
      setConfigCollapsed(false);
      setMobileTab('setup');
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1200);
    } catch {
      setCopiedId(null);
    }
  };

  const togglePinnedFile = (path: string) => {
    const exists = contextFlags.pinnedFiles.includes(path);
    const next = exists
      ? contextFlags.pinnedFiles.filter((p) => p !== path)
      : [...contextFlags.pinnedFiles, path].slice(0, 10);
    onContextFlagsChange({ ...contextFlags, pinnedFiles: next });
  };

  const quickActions = useMemo(
    () => [
      { id: 'fix' as const, label: 'Fix', icon: Wrench, count: diagnosticsCount > 0 ? diagnosticsCount : 0 },
      { id: 'optimize' as const, label: 'Optimize', icon: Gauge },
      { id: 'explain' as const, label: 'Explain', icon: BookOpen },
      { id: 'tests' as const, label: 'Tests', icon: FlaskConical },
      { id: 'audit' as const, label: 'Audit', icon: ShieldCheck },
      { id: 'webapp' as const, label: 'Web app', icon: Globe },
    ],
    [diagnosticsCount]
  );

  const displayedError = localError || error;
  const approxTokens = (text: string) => Math.max(1, Math.round(text.length / 4));

  const renderSlotFields = (slot: AiSlotConfig, compact: boolean) => {
    const meta = getProviderMeta(slot.provider);
    const cacheKey = `${slot.id}:${slot.provider}`;
    const { list: models, isLive } = mergeModelOptions(liveModels[cacheKey], meta.models);
    const showKey = Boolean(visibleKeys[slot.id]);
    const hasKey = Boolean(slot.apiKey.trim());
    const canShareKey =
      !compact &&
      hasKey &&
      slots.some((s) => s.id !== slot.id && s.enabled && s.provider === slot.provider && !s.apiKey.trim());

    return (
      <div className={compact ? 'mt-2.5 space-y-2' : 'space-y-2.5'}>
        <div className="space-y-1">
          <label htmlFor={`provider-${slot.id}`} className="block text-[11px] font-medium text-[var(--text-secondary)]">
            Provider
          </label>
          <select
            id={`provider-${slot.id}`}
            aria-label={compact ? `${ROLE_META[slot.role].short} provider` : 'AI Provider'}
            value={slot.provider}
            onChange={(e) => handleProviderChange(slot, e.target.value as AiProviderId)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--text-primary)] transition-all focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
          >
            {AI_PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        {meta.needsBaseUrl && (
          <div className="space-y-1">
            <label htmlFor={`url-${slot.id}`} className="block text-[11px] font-medium text-[var(--text-secondary)]">
              Base URL
            </label>
            <input
              id={`url-${slot.id}`}
              type="url"
              aria-label="Custom Base URL"
              value={slot.baseUrl || ''}
              onChange={(e) => onUpdateSlot(slot.id, { baseUrl: e.target.value })}
              placeholder="https://api.example.com/v1"
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-code text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
            />
          </div>
        )}

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label
              htmlFor={`key-${slot.id}`}
              className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)]"
            >
              <KeyRound className="h-3 w-3 text-[var(--text-muted)]" />
              <span>API key</span>
            </label>
            <div className="flex items-center gap-2">
              {canShareKey && (
                <button
                  type="button"
                  onClick={() => handleCopyKeyToEnabled(slot)}
                  className="text-[10px] font-medium text-[var(--accent)] hover:underline"
                >
                  Apply to team
                </button>
              )}
              <span className={`text-[10px] font-medium ${hasKey ? 'text-[var(--success)]' : 'text-[var(--warning)]'}`}>
                {hasKey ? 'Ready' : 'Required'}
              </span>
            </div>
          </div>

          <div
            className={`flex items-center rounded-lg border bg-[var(--bg-surface)] pr-1 transition-all focus-within:ring-2 focus-within:ring-[var(--accent-soft)] ${
              hasKey
                ? 'border-[var(--border-subtle)] focus-within:border-[var(--accent)]'
                : 'border-amber-500/45 focus-within:border-amber-500'
            }`}
          >
            <input
              id={`key-${slot.id}`}
              type={showKey ? 'text' : 'password'}
              aria-label={compact ? `${ROLE_META[slot.role].short} API key` : 'API key'}
              value={slot.apiKey}
              onChange={(e) => {
                setLocalError(null);
                onUpdateSlot(slot.id, { apiKey: e.target.value });
              }}
              onPaste={(e) => {
                const pasted = cleanApiKey(e.clipboardData.getData('text'));
                if (pasted) {
                  e.preventDefault();
                  setLocalError(null);
                  onUpdateSlot(slot.id, { apiKey: pasted });
                  if (pasted.length >= 12 && slot.provider !== 'custom') {
                    setTimeout(() => {
                      void handleLoadModels({ ...slot, apiKey: pasted });
                    }, 60);
                  }
                }
              }}
              onBlur={() => {
                if (
                  slot.apiKey.trim().length >= 16 &&
                  !isLive &&
                  !loadingModels[slot.id] &&
                  (slot.provider !== 'custom' || Boolean(slot.baseUrl?.trim()))
                ) {
                  void handleLoadModels(slot);
                }
              }}
              placeholder={meta.keyPlaceholder}
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 font-mono-code text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            {hasKey && (
              <button
                type="button"
                aria-label="Clear key"
                onClick={() => {
                  setLiveModels((prev) => {
                    const next = { ...prev };
                    delete next[cacheKey];
                    return next;
                  });
                  setModelErrors((prev) => ({ ...prev, [slot.id]: null }));
                  onUpdateSlot(slot.id, { apiKey: '' });
                }}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              aria-label={showKey ? 'Hide key' : 'Show key'}
              onClick={() => setVisibleKeys((prev) => ({ ...prev, [slot.id]: !showKey }))}
              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <ModelPicker
          id={`model-${slot.id}`}
          label={compact ? ROLE_META[slot.role].short : meta.label}
          value={slot.model}
          models={models}
          isLive={isLive}
          loading={Boolean(loadingModels[slot.id])}
          hasKey={hasKey}
          error={modelErrors[slot.id]}
          onChange={(model) => onUpdateSlot(slot.id, { model })}
          onFetchModels={() => void handleLoadModels(slot)}
        />
      </div>
    );
  };

  const renderConfigSection = () => (
    <div className="space-y-3">
      {uiMode === 'single' ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
          {primarySlot && renderSlotFields(primarySlot, false)}
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
            <button
              type="button"
              onClick={() => onModeChange('collab')}
              className={`rounded-md py-1 text-[11px] font-medium transition-all ${
                mode === 'collab'
                  ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Team (1→2→3)
            </button>
            <button
              type="button"
              onClick={() => onModeChange('parallel')}
              className={`rounded-md py-1 text-[11px] font-medium transition-all ${
                mode === 'parallel'
                  ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Parallel
            </button>
          </div>

          {slots.map((slot) => {
            const role = ROLE_META[slot.role];
            const hasKey = Boolean(slot.apiKey.trim());
            return (
              <div
                key={slot.id}
                className={`rounded-xl border p-2.5 transition-all ${
                  slot.enabled
                    ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex min-w-0 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={slot.enabled}
                      onChange={(e) => {
                        setLocalError(null);
                        onUpdateSlot(slot.id, { enabled: e.target.checked });
                      }}
                      className="h-3.5 w-3.5 shrink-0 accent-[var(--accent)]"
                    />
                    <span className="truncate text-[12px] font-semibold text-[var(--text-primary)]">
                      {role.title}
                    </span>
                  </label>
                  <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                    {slot.enabled ? (
                      <span className={hasKey ? 'text-[var(--success)]' : 'text-[var(--warning)]'}>
                        {hasKey ? 'Ready' : 'Key needed'}
                      </span>
                    ) : (
                      role.roleNote
                    )}
                  </span>
                </div>

                {slot.enabled && renderSlotFields(slot, true)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderAdvancedSettings = () => (
    <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-[11px]">
      <div className="text-[11px] font-medium text-[var(--text-secondary)]">Persona &amp; Instructions</div>
      <div className="grid grid-cols-3 gap-1">
        {PERSONA_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() =>
              onAdvancedOptionsChange({
                ...advancedOptions,
                preset: p.id,
                customSystemPrompt: p.prompt,
              })
            }
            className={`rounded-md border px-2 py-1 text-center font-medium whitespace-nowrap transition-colors ${
              advancedOptions.preset === p.id
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <textarea
        rows={2}
        aria-label="Custom system instructions"
        value={advancedOptions.customSystemPrompt}
        onChange={(e) =>
          onAdvancedOptionsChange({ ...advancedOptions, customSystemPrompt: e.target.value })
        }
        placeholder="Custom instructions (e.g. Always use TypeScript strict mode)..."
        className="w-full resize-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
      />

      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1">
          <div className="flex justify-between text-[var(--text-secondary)]">
            <span>Temperature</span>
            <span className="font-mono-code tabular-nums">{advancedOptions.temperature.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1.5}
            step={0.1}
            value={advancedOptions.temperature}
            onChange={(e) =>
              onAdvancedOptionsChange({
                ...advancedOptions,
                temperature: Number(e.target.value),
              })
            }
            className="w-full accent-[var(--accent)]"
          />
        </label>

        <label className="space-y-1">
          <span className="block text-[var(--text-secondary)]">Max tokens</span>
          <select
            value={advancedOptions.maxTokens}
            onChange={(e) =>
              onAdvancedOptionsChange({
                ...advancedOptions,
                maxTokens: Number(e.target.value),
              })
            }
            className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono-code text-[11px] text-[var(--text-primary)] focus:outline-none"
          >
            {[1024, 2048, 4096, 8192].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );

  const renderQuickActions = () => (
    <div className="space-y-1.5">
      <div className="text-[11px] font-medium text-[var(--text-muted)]">Quick actions</div>
      <div className="grid grid-cols-3 gap-1.5">
        {quickActions.map((act) => {
          const Icon = act.icon;
          return (
            <button
              key={act.id}
              type="button"
              onClick={() => handleQuickAction(act.id)}
              disabled={busy}
              title={allKeysReady ? act.label : 'Enter your API key first'}
              className={`flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-2 text-[11px] font-medium transition-all hover:border-[var(--accent)]/50 hover:text-[var(--accent)] disabled:opacity-45 ${
                allKeysReady ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{act.label}</span>
              {act.count ? (
                <span className="font-mono-code text-[10px] tabular-nums text-[var(--danger)]">
                  {act.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderResultCard = (r: AiTeamResultItem, isTeamMessage: boolean) => {
    const parsedFiles = r.text ? extractFilesFromAiText(r.text) : [];
    const singleBlock = r.text ? extractFirstCodeBlock(r.text) : null;
    const roleLabel = isTeamMessage ? ROLE_META[r.role]?.title || r.role : r.model || r.provider;
    const estTokens = r.text ? approxTokens(r.text) : 0;

    return (
      <div
        key={`${r.slotId}-${r.durationMs}`}
        className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[11.5px]">
          <div className="min-w-0 truncate">
            <span className="font-semibold text-[var(--text-primary)]">{roleLabel}</span>
            <span className="ml-2 font-mono-code text-[10.5px] tabular-nums text-[var(--text-muted)]">
              {r.provider} · {(r.durationMs / 1000).toFixed(1)}s{estTokens > 0 ? ` · ~${estTokens}t` : ''}
            </span>
          </div>
          {!r.error && (
            <div className="flex shrink-0 items-center gap-1.5">
              {parsedFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => onApplyFiles(parsedFiles)}
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[var(--accent-hover)]"
                >
                  <FilePlus2 className="h-3 w-3" />
                  Apply ({parsedFiles.length})
                </button>
              )}
              {parsedFiles.length === 0 && singleBlock && activeFileName && (
                <button
                  type="button"
                  onClick={() => onPreviewDiff(singleBlock, activeFileName)}
                  className="rounded-md border border-[var(--border-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)]/50 hover:text-[var(--accent)]"
                >
                  Diff
                </button>
              )}
              <button
                type="button"
                aria-label="Copy response"
                onClick={() => void handleCopy(r.slotId + r.durationMs, r.text)}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                {copiedId === r.slotId + r.durationMs ? (
                  <Check className="h-3.5 w-3.5 text-[var(--success)]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          )}
        </div>

        <div className={`${isFull ? 'max-h-[70vh]' : 'max-h-96'} overflow-auto p-3.5 text-[13px]`}>
          {r.error ? (
            <p className="text-[var(--danger)]">{r.error}</p>
          ) : (
            <MarkdownView
              content={r.text}
              onApplyCode={(code) => onApplyToActive(code)}
              onInsertCode={onInsertCode}
              onPreviewDiff={(code) => onPreviewDiff(code, activeFileName)}
              onCreateFile={onCreateFileFromCode}
            />
          )}
        </div>
      </div>
    );
  };

  const renderComposer = () => (
    <div className={`relative shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] ${isFull ? 'px-4 py-3' : 'p-2.5'}`}>
      <div className={isFull ? 'mx-auto w-full max-w-4xl space-y-2' : 'space-y-1.5'}>
        {slashOpen && (
          <div className="absolute inset-x-3 bottom-full z-20 mx-auto mb-1.5 max-h-60 max-w-4xl overflow-auto rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 shadow-xl">
            {SLASH_COMMANDS.map((sc) => (
              <button
                key={sc.cmd}
                type="button"
                onClick={() => {
                  setPrompt(`${sc.cmd} `);
                  setSlashOpen(false);
                  composerRef.current?.focus();
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--bg-hover)]"
              >
                <span className="font-mono-code font-semibold text-[var(--accent)]">{sc.cmd}</span>
                <span className="text-[var(--text-muted)]">{sc.label}</span>
              </button>
            ))}
          </div>
        )}

        {mentionOpen && (
          <div className="absolute inset-x-3 bottom-full z-20 mx-auto mb-1.5 max-h-56 max-w-4xl overflow-auto rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 shadow-xl">
            <div className="px-2 py-1 text-[10.5px] font-medium text-[var(--text-muted)]">
              Attach workspace files to context
            </div>
            {projectFilePaths.map((p) => {
              const pinned = contextFlags.pinnedFiles.includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => togglePinnedFile(p)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1 text-left font-mono-code text-[11.5px] hover:bg-[var(--bg-hover)] ${
                    pinned ? 'font-medium text-[var(--accent)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="truncate">{p}</span>
                  {pinned && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() =>
              onContextFlagsChange({
                ...contextFlags,
                includeActiveFile: !contextFlags.includeActiveFile,
              })
            }
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 transition-colors ${
              contextFlags.includeActiveFile
                ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
            }`}
          >
            <Code2 className="h-3 w-3" />
            {isFull && activeFileName ? activeFileName : 'File'}
          </button>
          {selectionLength > 0 && (
            <button
              type="button"
              onClick={() =>
                onContextFlagsChange({
                  ...contextFlags,
                  includeSelection: !contextFlags.includeSelection,
                })
              }
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 tabular-nums transition-colors ${
                contextFlags.includeSelection
                  ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
              }`}
            >
              Sel ({selectionLength})
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onContextFlagsChange({
                ...contextFlags,
                includeAllFiles: !contextFlags.includeAllFiles,
              })
            }
            className={`rounded-md border px-2 py-0.5 transition-colors ${
              contextFlags.includeAllFiles
                ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
            }`}
          >
            All ({projectFilePaths.length})
          </button>
          <button
            type="button"
            onClick={() =>
              onContextFlagsChange({
                ...contextFlags,
                includeDiagnostics: !contextFlags.includeDiagnostics,
              })
            }
            className={`rounded-md border px-2 py-0.5 tabular-nums transition-colors ${
              contextFlags.includeDiagnostics
                ? diagnosticsCount > 0
                  ? 'border-amber-500/45 bg-amber-500/10 text-[var(--warning)]'
                  : 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
            }`}
          >
            Errors ({diagnosticsCount})
          </button>
          <button
            type="button"
            aria-label="Attach files"
            title="Attach specific files (@)"
            onClick={() => { setMentionOpen((v) => !v); setSlashOpen(false); }}
            className={`inline-flex items-center gap-0.5 rounded-md border px-2 py-0.5 transition-colors ${
              contextFlags.pinnedFiles.length > 0 || mentionOpen
                ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
            }`}
          >
            <AtSign className="h-3 w-3" />
            {contextFlags.pinnedFiles.length > 0 ? contextFlags.pinnedFiles.length : 'Files'}
          </button>
        </div>

        {!allKeysReady && (
          <div className="flex items-center gap-1.5 px-0.5 text-[11px] text-[var(--text-muted)]">
            <Lock className="h-3 w-3 shrink-0 text-[var(--warning)]" />
            <span>Enter your API key to run.</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
          className="flex items-end gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 transition-all focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent-soft)]"
        >
          <textarea
            ref={composerRef}
            rows={isFull ? 3 : 2}
            aria-label="Prompt for AI"
            value={prompt}
            onChange={(e) => {
              const v = e.target.value;
              setPrompt(v);
              setSlashOpen(v === '/' || (v.startsWith('/') && !v.includes(' ')));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSlashOpen(false);
                setMentionOpen(false);
                return;
              }
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={
              allKeysReady
                ? 'Ask anything, type / for commands, or describe files to build...'
                : 'Add your API key in Setup first...'
            }
            className="flex-1 resize-none bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {busy ? (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Stop generation"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/15 text-[var(--danger)] hover:bg-rose-500/25"
            >
              <Square className="h-4 w-4 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!prompt.trim() || !allKeysReady}
              aria-label="Run AI"
              title={allKeysReady ? 'Run AI (Enter)' : 'Enter API key first'}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white transition-all hover:bg-[var(--accent-hover)] disabled:opacity-35"
            >
              <Play className="h-4 w-4 fill-current" />
            </button>
          )}
        </form>
      </div>
    </div>
  );

  const renderHeader = () => (
    <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3">
      <div className="flex min-w-0 items-center gap-2">
        {isFull && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Editor"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Back to Editor</span>
          </button>
        )}
        <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
          <Sparkles className="h-3.5 w-3.5" />
        </div>
        <span className="truncate text-[13.5px] font-semibold tracking-tight text-[var(--text-primary)]">
          {uiMode === 'single' ? 'Koda AI Studio' : '3-AI Team Studio'}
        </span>
        {uiMode === 'team' && (
          <span className="font-mono-code text-[11px] tabular-nums text-[var(--text-muted)]">
            {enabledCount}/3
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
          <button
            type="button"
            onClick={() => { setUiMode('single'); setLocalError(null); }}
            className={`rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-all ${
              uiMode === 'single'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            1 AI
          </button>
          <button
            type="button"
            onClick={() => { setUiMode('team'); setLocalError(null); setConfigCollapsed(false); }}
            className={`rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-all ${
              uiMode === 'team'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            3-AI Team
          </button>
        </div>

        {!isFull && (
          <button
            type="button"
            aria-label="AI settings"
            title="Instructions & temperature"
            onClick={() => setSettingsOpen((v) => !v)}
            className={`rounded-md p-1.5 transition-colors ${
              settingsOpen ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
        )}

        {messages.length > 0 && (
          <button
            type="button"
            aria-label="New chat"
            title="Clear chat history"
            onClick={onClearChat}
            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
          </button>
        )}

        {onToggleLayout && (
          <button
            type="button"
            onClick={onToggleLayout}
            aria-label={isFull ? 'Switch to split panel' : 'Open full page AI'}
            title={isFull ? 'Side panel view' : 'Full page AI view'}
            className="hidden rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:inline-flex"
          >
            {isFull ? <Columns2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        )}

        {!isFull && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI panel"
            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );

  const renderChatStream = () => (
    <div className={isFull ? 'mx-auto w-full max-w-4xl space-y-4' : 'space-y-3'}>
      {messages.length === 0 && (
        <div className={isFull ? 'py-10 text-center' : 'py-1'}>
          {isFull ? (
            <div className="mx-auto max-w-lg space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent)]">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="text-[19px] font-semibold tracking-tight text-[var(--text-primary)]">
                {uiMode === 'single' ? 'Build, debug, and ship faster' : 'Run 3 AIs together as a team'}
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                {allKeysReady
                  ? 'Select a quick action or write a prompt below. Multi-file outputs can be previewed as diffs or applied directly to your workspace.'
                  : 'Add your API key on the left to unlock all live models A–Z from 13 providers. Keys stay strictly in browser memory.'}
              </p>
              <div className="pt-2">{renderQuickActions()}</div>
            </div>
          ) : (
            renderQuickActions()
          )}
        </div>
      )}

      {messages.map((msg) => (
        <div key={msg.id} className="space-y-2">
          {msg.role === 'user' ? (
            <div className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-[13px]">
              <div className="mb-1 flex items-center justify-between gap-2 text-[10.5px] text-[var(--text-muted)]">
                <span className="font-semibold text-[var(--text-primary)]">You</span>
                <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    title="Re-run prompt"
                    aria-label="Re-run prompt"
                    onClick={() => handleSubmit(msg.prompt)}
                    className="rounded p-0.5 hover:bg-[var(--bg-hover)] hover:text-[var(--accent)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete message"
                    aria-label="Delete message"
                    onClick={() => onDeleteMessage(msg.id)}
                    className="rounded p-0.5 hover:bg-[var(--bg-hover)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="whitespace-pre-wrap break-words text-[var(--text-primary)]">{msg.prompt}</p>
              {msg.attachedFiles && msg.attachedFiles.length > 0 && (
                <div className="mt-1.5 font-mono-code text-[10.5px] text-[var(--text-muted)]">
                  Context: {msg.attachedFiles.join(' · ')}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {msg.results?.map((r) => renderResultCard(r, msg.mode !== 'single'))}
            </div>
          )}
        </div>
      ))}

      {displayedError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-[12px] text-[var(--danger)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="break-words">{displayedError}</span>
        </div>
      )}

      {busy && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-3.5 py-2.5 text-[12.5px] text-[var(--text-primary)]">
          <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
            <span>
              {uiMode === 'single' ? 'Generating...' : `Running ${enabledCount} AI${enabledCount > 1 ? 's' : ''}...`}
            </span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-primary)] hover:text-[var(--danger)]"
          >
            <Square className="h-3 w-3 fill-current" />
            Stop
          </button>
        </div>
      )}
    </div>
  );

  // === FULL-PAGE AI STUDIO WORKSPACE ===
  if (isFull) {
    return (
      <section aria-label="Full-page AI Studio" className="flex h-full w-full flex-col bg-[var(--bg-canvas)]">
        {renderHeader()}

        {/* Mobile Setup / Chat switcher */}
        <div className="grid shrink-0 grid-cols-2 gap-1 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileTab('setup')}
            className={`rounded-lg py-1.5 text-[12px] font-medium transition-colors ${
              mobileTab === 'setup'
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            Setup &amp; Keys
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('chat')}
            className={`rounded-lg py-1.5 text-[12px] font-medium transition-colors ${
              mobileTab === 'chat'
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            Chat ({messages.length})
          </button>
        </div>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Left Rail: Provider, Keys, Models, Instructions */}
          <aside
            aria-label="AI configuration"
            className={`${
              mobileTab === 'setup' ? 'flex' : 'hidden'
            } w-full shrink-0 flex-col gap-3 overflow-auto border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 lg:flex lg:w-[344px]`}
          >
            {renderConfigSection()}
            {renderAdvancedSettings()}
            {messages.length > 0 && renderQuickActions()}
          </aside>

          {/* Right Wide Canvas: Conversation & Anchored Composer */}
          <div className={`${mobileTab === 'chat' ? 'flex' : 'hidden'} min-w-0 flex-1 flex-col lg:flex`}>
            <div className="flex-1 overflow-auto p-4 lg:p-6">
              {renderChatStream()}
            </div>
            {renderComposer()}
          </div>
        </div>
      </section>
    );
  }

  // === SIDE SPLIT PANEL (OPTIONAL) ===
  return (
    <aside
      aria-label="AI Panel"
      className="flex h-full w-full flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      {renderHeader()}

      {settingsOpen && (
        <div className="shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
          {renderAdvancedSettings()}
        </div>
      )}

      {allKeysReady && (
        <button
          type="button"
          onClick={() => setConfigCollapsed((c) => !c)}
          className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3 py-1.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
        >
          <span className="min-w-0 truncate font-mono-code">
            {uiMode === 'single'
              ? `${getProviderMeta(primarySlot.provider).label} · ${primarySlot.model || 'default'}`
              : `${enabledCount} AI Team · ${mode === 'collab' ? '1→2→3 Pipeline' : 'Parallel'}`}
          </span>
          <span className="flex shrink-0 items-center gap-1 text-[10px] text-[var(--success)]">
            Key ready
            {configCollapsed ? (
              <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            )}
          </span>
        </button>
      )}

      <div className="flex-1 space-y-3 overflow-auto p-3">
        {(!allKeysReady || !configCollapsed) && renderConfigSection()}
        {renderChatStream()}
      </div>

      {renderComposer()}
    </aside>
  );
});
