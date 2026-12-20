import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ChevronDown,
  Code2,
  Columns2,
  Command,
  FolderOpen,
  Keyboard,
  Minimize2,
  Moon,
  Play,
  PlaySquare,
  Save,
  Sparkles,
  Sun,
  Terminal,
  WrapText,
  X,
} from 'lucide-react';
import type {
  AiAdvancedOptions,
  AiChatMessage,
  AiContextFlags,
  AiSlotConfig,
  BottomTab,
  CenterViewMode,
  ConsoleLogEntry,
  DiagnosticItem,
  EditorSettings,
  ImportSummary,
  LanguageId,
  PreviewViewport,
  ProjectData,
  ProjectFile,
  TerminalEntry,
} from './types/ide';
import { analyzeWorkspace, formatBytes } from './utils/analyzer';
import { requestAiTeam } from './utils/aiClient';
import {
  exportProjectAsZip,
  exportSingleFile,
  inspectDataTransferImport,
  inspectFileListImport,
  pickBestEntryFile,
} from './utils/archive';
import { formatCode } from './utils/formatter';
import {
  detectLanguageFromPath,
  getFileName,
  getLanguageMeta,
  LANGUAGES,
  normalizeFilePath,
  type LanguageCategory,
} from './utils/languages';
import { DEFAULT_AI_SLOTS, ROLE_META } from './utils/providers';
import { createStarterProject } from './utils/templates';
import { evaluateTerminalCommand } from './utils/terminal';
import type { AiLayoutMode } from './components/AiTeamPanel';
import { BottomPanel } from './components/BottomPanel';
import { CodeMirrorEditor, type CodeMirrorHandle } from './components/CodeMirrorEditor';
import type { PaletteAction } from './components/CommandPalette';
import { FilesSidebar } from './components/FilesSidebar';
import { LivePreview } from './components/LivePreview';

// Lazy-load secondary panels & modals so initial editor load stays tiny and instant
const AiTeamPanel = React.lazy(() =>
  import('./components/AiTeamPanel').then((m) => ({ default: m.AiTeamPanel }))
);
const CommandPalette = React.lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const DiffModal = React.lazy(() =>
  import('./components/DiffModal').then((m) => ({ default: m.DiffModal }))
);
const ImportProjectModal = React.lazy(() =>
  import('./components/ImportProjectModal').then((m) => ({ default: m.ImportProjectModal }))
);
const ShortcutsModal = React.lazy(() =>
  import('./components/ShortcutsModal').then((m) => ({ default: m.ShortcutsModal }))
);

const STORAGE_PROJECT_KEY = 'koda_v2_project';
const STORAGE_SETTINGS_KEY = 'koda_v2_settings';

const DEFAULT_SETTINGS: EditorSettings = {
  theme: 'dark',
  fontSize: 13,
  tabSize: 2,
  wordWrap: true,
  lineNumbers: true,
  zenMode: false,
};

const DEFAULT_AI_CONTEXT: AiContextFlags = {
  includeActiveFile: true,
  includeSelection: true,
  includeAllFiles: false,
  includeDiagnostics: true,
  pinnedFiles: [],
};

const DEFAULT_AI_ADVANCED: AiAdvancedOptions = {
  temperature: 0.4,
  maxTokens: 4096,
  customSystemPrompt: '',
  preset: 'default',
};

const PREVIEWABLE_LANGS = new Set<LanguageId>([
  'html',
  'css',
  'svg',
  'markdown',
  'csv',
  'json',
  'xml',
  'sql',
  'javascript',
  'typescript',
  'python',
]);

const CATEGORY_ORDER: Array<{ id: LanguageCategory; label: string }> = [
  { id: 'web', label: 'Web & Frontend' },
  { id: 'systems', label: 'Systems & Compiled' },
  { id: 'scripting', label: 'Scripting & Dynamic' },
  { id: 'functional', label: 'Functional & Logic' },
  { id: 'data', label: 'Data & Query' },
  { id: 'devops', label: 'Config & DevOps' },
  { id: 'markup', label: 'Markup & Docs' },
  { id: 'hardware', label: 'Hardware & Shaders' },
];

const GROUPED_LANGUAGES = CATEGORY_ORDER.map((cat) => ({
  ...cat,
  items: LANGUAGES.filter((l) => l.category === cat.id),
})).filter((g) => g.items.length > 0);

const FONT_SIZE_STEPS = [12, 13, 14, 16];

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function loadProject(): ProjectData {
  try {
    const raw = localStorage.getItem(STORAGE_PROJECT_KEY);
    if (raw) {
      const p = JSON.parse(raw) as ProjectData;
      if (p && Array.isArray(p.files) && p.files.length > 0) return p;
    }
  } catch {
    /* ignore */
  }
  return createStarterProject();
}

function loadSettings(): EditorSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<EditorSettings>) };
  } catch {
    /* ignore */
  }
  return DEFAULT_SETTINGS;
}

function inferExtensionForLang(langHint: string): string {
  const clean = (langHint || '').trim().toLowerCase();
  if (!clean) return '.txt';
  const alias: Record<string, string> = {
    js: '.js',
    javascript: '.js',
    ts: '.ts',
    typescript: '.ts',
    jsx: '.jsx',
    tsx: '.tsx',
    py: '.py',
    python: '.py',
    html: '.html',
    css: '.css',
    scss: '.scss',
    json: '.json',
    md: '.md',
    markdown: '.md',
    svg: '.svg',
    sql: '.sql',
    xml: '.xml',
    yaml: '.yaml',
    yml: '.yaml',
    toml: '.toml',
    sh: '.sh',
    bash: '.sh',
    shell: '.sh',
    go: '.go',
    rs: '.rs',
    rust: '.rs',
    java: '.java',
    cpp: '.cpp',
    c: '.c',
    cs: '.cs',
    csharp: '.cs',
    php: '.php',
    rb: '.rb',
    ruby: '.rb',
    kt: '.kt',
    kotlin: '.kt',
    swift: '.swift',
    dart: '.dart',
    lua: '.lua',
    zig: '.zig',
    vue: '.vue',
    svelte: '.svelte',
    csv: '.csv',
  };
  if (alias[clean]) return alias[clean];
  const meta = LANGUAGES.find((l) => l.id === clean || l.label.toLowerCase() === clean);
  return meta?.extensions[0] || '.txt';
}

export default function App() {
  const [project, setProject] = useState<ProjectData>(loadProject);
  const [settings, setSettings] = useState<EditorSettings>(loadSettings);
  const [openTabs, setOpenTabs] = useState<string[]>(() => loadProject().files.map((f) => f.path).slice(0, 8));
  const [activePath, setActivePath] = useState<string | null>(() => loadProject().files[0]?.path ?? null);
  const [dirtyPaths, setDirtyPaths] = useState<Set<string>>(new Set());

  // Layout
  const [filesOpen, setFilesOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 820);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiLayout, setAiLayout] = useState<AiLayoutMode>('full');
  const [bottomOpen, setBottomOpen] = useState(false);
  const [bottomTab, setBottomTab] = useState<BottomTab>('terminal');
  const [bottomHeight, setBottomHeight] = useState(200);
  const [centerMode, setCenterMode] = useState<CenterViewMode>('editor');
  const [previewViewport, setPreviewViewport] = useState<PreviewViewport>('desktop');
  const [runNonce, setRunNonce] = useState(0);
  const [creatingFile, setCreatingFile] = useState(false);

  // Modals & transient
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const [diffState, setDiffState] = useState<{
    open: boolean;
    filePath: string;
    original: string;
    modified: string;
  } | null>(null);
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1, selectedChars: 0 });
  const [toast, setToast] = useState<string | null>(null);

  // Terminal & console
  const [terminalEntries, setTerminalEntries] = useState<TerminalEntry[]>([]);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleLogEntry[]>([]);

  // AI Studio (strict BYOK — API keys held strictly in memory)
  const [aiSlots, setAiSlots] = useState<AiSlotConfig[]>(DEFAULT_AI_SLOTS);
  const [aiMode, setAiMode] = useState<'collab' | 'parallel'>('collab');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([]);
  const [aiContextFlags, setAiContextFlags] = useState<AiContextFlags>(DEFAULT_AI_CONTEXT);
  const [aiAdvancedOptions, setAiAdvancedOptions] = useState<AiAdvancedOptions>(DEFAULT_AI_ADVANCED);
  const [externalPromptSeed, setExternalPromptSeed] = useState<{ id: number; text: string } | null>(null);

  const editorRef = useRef<CodeMirrorHandle | null>(null);
  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const newFileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const seedCounterRef = useRef(0);

  const notify = useCallback((text: string) => {
    setToast(text);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2000);
  }, []);

  const pushTerminal = useCallback((items: Array<Omit<TerminalEntry, 'id'>>) => {
    setTerminalEntries((prev) => [...prev.slice(-150), ...items.map((x) => ({ ...x, id: uid('t') }))]);
  }, []);

  const pushConsole = useCallback((item: Omit<ConsoleLogEntry, 'id'>) => {
    setConsoleLogs((prev) => [...prev.slice(-120), { ...item, id: uid('c') }]);
  }, []);

  // Theme & settings sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      /* ignore */
    }
  }, [settings]);

  // Debounced auto-save for fast editing under heavy files
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_PROJECT_KEY, JSON.stringify(project));
      } catch {
        /* ignore */
      }
    }, 450);
    return () => window.clearTimeout(t);
  }, [project]);

  // Responsive panel guard
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 768) {
        setFilesOpen(false);
        if (aiLayout === 'side') setAiOpen(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [aiLayout]);

  const activeFile = useMemo(
    () => project.files.find((f) => f.path === activePath) ?? null,
    [project.files, activePath]
  );

  // Debounced static diagnostics so typing stays instantaneous
  const [diagnostics, setDiagnostics] = useState(() => analyzeWorkspace(project.files));
  useEffect(() => {
    const t = window.setTimeout(() => setDiagnostics(analyzeWorkspace(project.files)), 300);
    return () => window.clearTimeout(t);
  }, [project.files]);

  const activeDiagnostics = useMemo(
    () => (activeFile ? diagnostics.filter((d) => d.filePath === activeFile.path) : []),
    [diagnostics, activeFile]
  );

  const openFile = useCallback((path: string) => {
    setActivePath(path);
    setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
    if (window.innerWidth < 768) setFilesOpen(false);
  }, []);

  const closeTab = useCallback(
    (path: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      setOpenTabs((prev) => {
        const next = prev.filter((p) => p !== path);
        if (activePath === path) setActivePath(next[next.length - 1] ?? null);
        return next;
      });
    },
    [activePath]
  );

  const updateFileContent = useCallback((path: string, content: string) => {
    setProject((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      files: prev.files.map((f) => (f.path === path ? { ...f, content, updatedAt: Date.now() } : f)),
    }));
    setDirtyPaths((prev) => {
      if (prev.has(path)) return prev;
      const next = new Set(prev);
      next.add(path);
      return next;
    });
  }, []);

  const createFile = useCallback(
    (rawPath: string, initialContent?: string) => {
      const clean = normalizeFilePath(rawPath);
      if (!clean) return;
      const existing = project.files.find((f) => f.path.toLowerCase() === clean.toLowerCase());
      if (existing) {
        if (initialContent !== undefined) updateFileContent(existing.path, initialContent);
        openFile(existing.path);
        return;
      }
      const lang = detectLanguageFromPath(clean);
      const meta = getLanguageMeta(lang);
      const file: ProjectFile = {
        id: uid('f'),
        path: clean,
        content: initialContent ?? meta.boilerplate,
        language: lang,
        updatedAt: Date.now(),
      };
      setProject((prev) => ({ ...prev, updatedAt: Date.now(), files: [...prev.files, file] }));
      setOpenTabs((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
      setActivePath(clean);
      if (window.innerWidth < 768) setFilesOpen(false);
    },
    [project.files, updateFileContent, openFile]
  );

  const duplicateFile = useCallback(
    (path: string) => {
      const src = project.files.find((f) => f.path === path);
      if (!src) return;
      const dot = path.lastIndexOf('.');
      const slash = path.lastIndexOf('/');
      const hasExt = dot > slash;
      const base = hasExt ? path.slice(0, dot) : path;
      const ext = hasExt ? path.slice(dot) : '';
      let candidate = `${base}-copy${ext}`;
      let i = 2;
      while (project.files.some((f) => f.path.toLowerCase() === candidate.toLowerCase())) {
        candidate = `${base}-copy-${i}${ext}`;
        i++;
      }
      createFile(candidate, src.content);
      notify(`Duplicated ${getFileName(candidate)}`);
    },
    [project.files, createFile, notify]
  );

  const renameFile = useCallback(
    (oldPath: string, rawNew: string) => {
      const clean = normalizeFilePath(rawNew);
      if (!clean || clean === oldPath) return;
      if (project.files.some((f) => f.path.toLowerCase() === clean.toLowerCase())) {
        notify('File exists');
        return;
      }
      setProject((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        files: prev.files.map((f) =>
          f.path === oldPath ? { ...f, path: clean, language: detectLanguageFromPath(clean), updatedAt: Date.now() } : f
        ),
      }));
      setOpenTabs((prev) => prev.map((p) => (p === oldPath ? clean : p)));
      if (activePath === oldPath) setActivePath(clean);
    },
    [project.files, activePath, notify]
  );

  const deleteFile = useCallback(
    (path: string) => {
      setProject((prev) => ({ ...prev, updatedAt: Date.now(), files: prev.files.filter((f) => f.path !== path) }));
      setOpenTabs((prev) => {
        const next = prev.filter((p) => p !== path);
        if (activePath === path) setActivePath(next[next.length - 1] ?? null);
        return next;
      });
      setDirtyPaths((prev) => {
        const n = new Set(prev);
        n.delete(path);
        return n;
      });
      setAiContextFlags((prev) =>
        prev.pinnedFiles.includes(path)
          ? { ...prev, pinnedFiles: prev.pinnedFiles.filter((p) => p !== path) }
          : prev
      );
    },
    [activePath]
  );

  const saveProject = useCallback(() => {
    try {
      localStorage.setItem(STORAGE_PROJECT_KEY, JSON.stringify(project));
      setDirtyPaths(new Set());
      notify('Saved');
    } catch {
      notify('Storage full');
    }
  }, [project, notify]);

  const formatActive = useCallback(
    (targetPath?: string) => {
      const file = targetPath ? project.files.find((f) => f.path === targetPath) : activeFile;
      if (!file) return;
      try {
        updateFileContent(file.path, formatCode(file.content, file.language, settings.tabSize));
        notify('Formatted');
      } catch {
        notify('Format error');
      }
    },
    [project.files, activeFile, settings.tabSize, updateFileContent, notify]
  );

  const handleExportZip = useCallback(async () => {
    try {
      const size = await exportProjectAsZip(project);
      notify(`ZIP ${formatBytes(size)}`);
    } catch {
      notify('ZIP failed');
    }
  }, [project, notify]);

  // Smart ZIP / Folder / Multi-file import inspection
  const handleInspectFileList = useCallback(
    async (list: FileList | File[], sourceHint: 'folder' | 'files') => {
      try {
        const summary = await inspectFileListImport(list, sourceHint);
        setImportSummary(summary);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Import failed');
      }
    },
    [notify]
  );

  const handleDropDataTransfer = useCallback(
    async (dt: DataTransfer) => {
      try {
        const summary = await inspectDataTransferImport(dt);
        if (summary) setImportSummary(summary);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Drop import failed');
      }
    },
    [notify]
  );

  const applyImport = useCallback(
    (mode: 'replace' | 'merge') => {
      if (!importSummary || importSummary.files.length === 0) return;
      const incoming = importSummary.files;
      const entryPath = pickBestEntryFile(incoming);

      if (mode === 'replace') {
        setProject({
          id: uid('proj'),
          name: importSummary.projectName,
          files: incoming,
          updatedAt: Date.now(),
        });
        setDirtyPaths(new Set());
        const tabs = [entryPath, ...incoming.map((f) => f.path).filter((p) => p !== entryPath)]
          .filter((p): p is string => Boolean(p))
          .slice(0, 6);
        setOpenTabs(tabs);
        setActivePath(entryPath);
        setAiContextFlags((prev) => ({ ...prev, pinnedFiles: [] }));
        if (incoming.some((f) => f.language === 'html' || f.language === 'svg')) {
          setCenterMode('split-preview');
          setRunNonce((n) => n + 1);
        }
        pushTerminal([{ type: 'success', text: `Loaded ${importSummary.projectName} (${incoming.length} files)` }]);
        notify(`Loaded ${incoming.length} files`);
      } else {
        setProject((prev) => {
          const map = new Map(prev.files.map((f) => [f.path, f]));
          for (const f of incoming) map.set(f.path, f);
          return { ...prev, updatedAt: Date.now(), files: Array.from(map.values()) };
        });
        if (entryPath) openFile(entryPath);
        pushTerminal([{ type: 'success', text: `Merged ${incoming.length} files` }]);
        notify(`Merged ${incoming.length} files`);
      }
      setImportSummary(null);
    },
    [importSummary, openFile, pushTerminal, notify]
  );

  const executeJsFile = useCallback((file: ProjectFile): { ok: boolean; logs: ConsoleLogEntry[] } => {
    const logs: ConsoleLogEntry[] = [];
    const safeConsole = {
      log: (...a: unknown[]) =>
        logs.push({
          id: uid('c'),
          level: 'log',
          source: 'runner',
          message: `[${file.path}] ${a.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ')}`,
        }),
      warn: (...a: unknown[]) =>
        logs.push({ id: uid('c'), level: 'warn', source: 'runner', message: `[${file.path}] ${a.map(String).join(' ')}` }),
      error: (...a: unknown[]) =>
        logs.push({ id: uid('c'), level: 'error', source: 'runner', message: `[${file.path}] ${a.map(String).join(' ')}` }),
      info: (...a: unknown[]) =>
        logs.push({ id: uid('c'), level: 'info', source: 'runner', message: `[${file.path}] ${a.map(String).join(' ')}` }),
    };
    try {
      const scrubbed = file.content
        .replace(/^\s*export\s+default\s+/gm, 'const __def = ')
        .replace(/^\s*export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm, '')
        .replace(/^\s*export\s*\{[^}]*\};?/gm, '');
      const res = new Function('console', `"use strict";\n${scrubbed}`)(safeConsole);
      if (logs.length === 0 && res !== undefined) {
        logs.push({ id: uid('c'), level: 'log', source: 'runner', message: `[${file.path}] ${String(res)}` });
      }
      return { ok: true, logs };
    } catch (err) {
      logs.push({
        id: uid('c'),
        level: 'error',
        source: 'runner',
        message: `[${file.path}] ${err instanceof Error ? `${err.name}: ${err.message}` : String(err)}`,
      });
      return { ok: false, logs };
    }
  }, []);

  // Run active file -> immediately displays actual live output inside sandboxed LivePreview
  const runActiveFile = useCallback(
    (targetPath?: string) => {
      const file = targetPath
        ? project.files.find((f) => f.path.toLowerCase() === targetPath.toLowerCase())
        : activeFile;
      if (!file) return;

      if (aiOpen && aiLayout === 'full') setAiOpen(false);

      if (PREVIEWABLE_LANGS.has(file.language)) {
        setRunNonce((n) => n + 1);
        setCenterMode((m) => (m === 'preview' ? 'preview' : 'split-preview'));
        if (file.language === 'python') {
          notify('Running Python in browser WASM...');
        } else {
          notify(`Live Output: ${getFileName(file.path)}`);
        }
        return;
      }

      setBottomOpen(true);
      setBottomTab('problems');
      const issues = diagnostics.filter((d) => d.filePath === file.path).length;
      notify(`${file.path}: ${issues} issue${issues === 1 ? '' : 's'}`);
    },
    [project.files, activeFile, aiOpen, aiLayout, diagnostics, notify]
  );

  // Run All: analyzes workspace, opens Live Output for previewable projects, runs standalone JS scripts
  const runAllFiles = useCallback(() => {
    if (aiOpen && aiLayout === 'full') setAiOpen(false);
    setBottomOpen(true);
    setBottomTab('output');
    const issues = analyzeWorkspace(project.files);
    setDiagnostics(issues);

    const out: ConsoleLogEntry[] = [
      {
        id: uid('c'),
        level: issues.length > 0 ? 'warn' : 'info',
        source: 'runner',
        message: `Checked ${project.files.length} files · ${issues.length} issue${issues.length === 1 ? '' : 's'}`,
      },
    ];

    const hasHtml = project.files.some((f) => f.language === 'html');
    const hasAnyPreviewable = project.files.some((f) => PREVIEWABLE_LANGS.has(f.language));
    if (hasAnyPreviewable) {
      setRunNonce((n) => n + 1);
      setCenterMode((m) => (m === 'preview' ? 'preview' : 'split-preview'));
      out.push({ id: uid('c'), level: 'info', source: 'preview', message: 'Live output refreshed' });
    }

    let ranJs = 0;
    let failedJs = 0;
    // Only run headless JS checks if there's no HTML preview (prevents duplicate DOM logs & SecurityErrors)
    if (!hasHtml) {
      for (const f of project.files) {
        if (f.language === 'javascript' && !/\bdocument\.|\bwindow\.|\bawait\b|\bimport\s+/.test(f.content)) {
          ranJs++;
          const { ok, logs } = executeJsFile(f);
          if (!ok) failedJs++;
          out.push(...logs);
        }
      }
    } else {
      ranJs = project.files.filter((f) => f.language === 'javascript' || f.language === 'typescript').length;
    }

    setConsoleLogs((prev) => [...prev.slice(-100), ...out]);
    pushTerminal([
      {
        type: failedJs > 0 || issues.length > 0 ? 'error' : 'success',
        text: `Run All: ${project.files.length} files · ${ranJs} JS/TS · ${issues.length} issues`,
      },
    ]);
    notify(failedJs > 0 ? `Done (${failedJs} failed)` : `All OK (${project.files.length})`);
  }, [project.files, aiOpen, aiLayout, executeJsFile, pushTerminal, notify]);

  const handleCancelAi = useCallback(() => {
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    setAiBusy(false);
    notify('Cancelled');
  }, [notify]);

  // Multi-turn AI execution (Single AI or 3-AI Team) with context, selection, diagnostics, options & cancellation
  const handleRunTeam = useCallback(
    async (promptText: string, overrideSlots?: AiSlotConfig[]) => {
      aiAbortRef.current?.abort();
      const controller = new AbortController();
      aiAbortRef.current = controller;

      setAiError(null);
      setAiBusy(true);

      const attachedSet = new Set<string>();
      const extraFiles: Array<{ path: string; content: string }> = [];

      // Pinned @file mentions
      for (const pinned of aiContextFlags.pinnedFiles) {
        if (pinned === activeFile?.path && aiContextFlags.includeActiveFile) continue;
        const found = project.files.find((f) => f.path === pinned);
        if (found && extraFiles.length < 12) {
          extraFiles.push({ path: found.path, content: found.content });
          attachedSet.add(found.path);
        }
      }

      // Workspace-wide context toggle
      if (aiContextFlags.includeAllFiles) {
        for (const f of project.files) {
          if (extraFiles.length >= 12) break;
          if (f.path === activeFile?.path || attachedSet.has(f.path)) continue;
          extraFiles.push({ path: f.path, content: f.content });
          attachedSet.add(f.path);
        }
      }

      const selection = aiContextFlags.includeSelection ? editorRef.current?.getSelection() || '' : '';
      const diagnosticsText =
        aiContextFlags.includeDiagnostics && diagnostics.length > 0
          ? diagnostics
              .slice(0, 20)
              .map((d) => `[${d.severity}] ${d.filePath}:${d.line}:${d.column} — ${d.message}`)
              .join('\n')
          : '';

      const history = aiMessages.slice(-6).map((m) => ({
        role: m.role,
        content:
          m.role === 'user'
            ? m.prompt
            : (m.results || [])
                .map((r) => (r.error ? `${r.role} error: ${r.error}` : `${ROLE_META[r.role].title}: ${r.text}`))
                .join('\n\n')
                .slice(0, 5000),
      }));

      const userAttached = [
        ...(aiContextFlags.includeActiveFile && activeFile ? [activeFile.path] : []),
        ...extraFiles.map((f) => f.path),
      ];

      const userMsg: AiChatMessage = {
        id: uid('msg'),
        role: 'user',
        prompt: promptText,
        attachedFiles: userAttached,
        createdAt: Date.now(),
      };
      setAiMessages((prev) => [...prev, userMsg]);

      try {
        const activeSlotsToUse = overrideSlots || aiSlots;
        const effectiveMode: 'collab' | 'parallel' =
          overrideSlots && overrideSlots.length === 1 ? 'parallel' : aiMode;

        const res = await requestAiTeam({
          prompt: promptText,
          code: aiContextFlags.includeActiveFile ? activeFile?.content || '' : '',
          fileName: aiContextFlags.includeActiveFile ? activeFile?.path || '' : '',
          language: activeFile?.language || 'plaintext',
          projectFiles: project.files.map((f) => f.path),
          extraFiles,
          selection,
          diagnosticsText,
          history,
          options: {
            temperature: aiAdvancedOptions.temperature,
            maxTokens: aiAdvancedOptions.maxTokens,
            customSystemPrompt: aiAdvancedOptions.customSystemPrompt,
          },
          slots: activeSlotsToUse,
          mode: effectiveMode,
          signal: controller.signal,
        });

        const assistantMsg: AiChatMessage = {
          id: uid('msg'),
          role: 'assistant',
          prompt: promptText,
          results: res.results,
          mode: overrideSlots && overrideSlots.length === 1 ? 'single' : effectiveMode,
          createdAt: Date.now(),
        };
        setAiMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          setAiError(null);
        } else {
          setAiError(err instanceof Error ? err.message : 'Request failed');
        }
      } finally {
        if (aiAbortRef.current === controller) {
          aiAbortRef.current = null;
          setAiBusy(false);
        }
      }
    },
    [
      activeFile,
      project.files,
      aiSlots,
      aiMode,
      aiContextFlags,
      aiAdvancedOptions,
      aiMessages,
      diagnostics,
    ]
  );

  const handleApplyAiFiles = useCallback(
    (filesToApply: Array<{ path: string; content: string }>) => {
      if (!filesToApply.length) return;
      setProject((prev) => {
        const map = new Map(prev.files.map((f) => [f.path, f]));
        for (const item of filesToApply) {
          const clean = normalizeFilePath(item.path);
          if (!clean) continue;
          const existing = map.get(clean);
          map.set(clean, {
            id: existing?.id || uid('f'),
            path: clean,
            content: item.content,
            language: detectLanguageFromPath(clean),
            updatedAt: Date.now(),
          });
        }
        return { ...prev, updatedAt: Date.now(), files: Array.from(map.values()) };
      });
      const first = normalizeFilePath(filesToApply[0].path);
      if (first) openFile(first);
      if (filesToApply.some((f) => f.path.toLowerCase().endsWith('.html'))) {
        setRunNonce((n) => n + 1);
        setCenterMode('split-preview');
      }
      notify(`Applied ${filesToApply.length} files`);
    },
    [openFile, notify]
  );

  const handlePreviewDiff = useCallback(
    (code: string, pathHint?: string) => {
      const targetPath = pathHint ? normalizeFilePath(pathHint) : activeFile?.path || 'snippet.txt';
      const existing = project.files.find((f) => f.path.toLowerCase() === targetPath.toLowerCase());
      setDiffState({
        open: true,
        filePath: existing?.path || targetPath,
        original: existing?.content || '',
        modified: code,
      });
    },
    [activeFile, project.files]
  );

  const handleInsertCode = useCallback(
    (code: string) => {
      if (!activeFile) {
        createFile('snippet.txt', code);
        notify('Created snippet.txt');
        return;
      }
      editorRef.current?.insertAtCursor(code);
      notify('Inserted at cursor');
    },
    [activeFile, createFile, notify]
  );

  const handleCreateFileFromCode = useCallback(
    (code: string, lang: string) => {
      const ext = inferExtensionForLang(lang);
      let idx = 1;
      let candidate = `snippet-${idx}${ext}`;
      while (project.files.some((f) => f.path.toLowerCase() === candidate.toLowerCase())) {
        idx++;
        candidate = `snippet-${idx}${ext}`;
      }
      createFile(candidate, code);
      notify(`Created ${candidate}`);
    },
    [project.files, createFile, notify]
  );

  const handleFixWithAi = useCallback(
    (d: DiagnosticItem) => {
      openFile(d.filePath);
      setTimeout(() => editorRef.current?.goToLine(d.line), 50);
      setAiOpen(true);
      seedCounterRef.current += 1;
      setExternalPromptSeed({
        id: seedCounterRef.current,
        text: `Fix this ${d.severity} in ${d.filePath} at line ${d.line}: ${d.message}. Output the complete fixed file using ### FILE: ${d.filePath}.`,
      });
    },
    [openFile]
  );

  const cycleFontSize = useCallback(() => {
    setSettings((s) => {
      const idx = FONT_SIZE_STEPS.indexOf(s.fontSize);
      const next = FONT_SIZE_STEPS[(idx + 1) % FONT_SIZE_STEPS.length];
      return { ...s, fontSize: next };
    });
  }, []);

  const toggleZenMode = useCallback(() => {
    setSettings((s) => {
      const nextZen = !s.zenMode;
      if (nextZen) {
        setFilesOpen(false);
        setAiOpen(false);
        setBottomOpen(false);
      } else {
        setFilesOpen(window.innerWidth >= 820);
      }
      return { ...s, zenMode: nextZen };
    });
  }, []);

  // Terminal commands
  const handleTerminalSubmit = useCallback(
    (raw: string) => {
      pushTerminal([{ type: 'command', text: raw }]);
      const res = evaluateTerminalCommand(raw, project.files, activePath, diagnostics);
      if (res.clear) {
        setTerminalEntries([]);
        return;
      }
      if (res.outputs.length) pushTerminal(res.outputs);
      const a = res.action;
      if (!a) return;
      if (a.kind === 'open') openFile(a.path);
      else if (a.kind === 'create') createFile(a.path);
      else if (a.kind === 'delete') deleteFile(a.path);
      else if (a.kind === 'rename') renameFile(a.from, a.to);
      else if (a.kind === 'theme') setSettings((s) => ({ ...s, theme: a.mode }));
      else if (a.kind === 'export-zip') void handleExportZip();
      else if (a.kind === 'run') runActiveFile(a.path);
      else if (a.kind === 'run-all') runAllFiles();
      else if (a.kind === 'preview') {
        setRunNonce((n) => n + 1);
        setCenterMode('split-preview');
      } else if (a.kind === 'format') formatActive(a.path);
    },
    [
      project.files,
      activePath,
      diagnostics,
      pushTerminal,
      openFile,
      createFile,
      deleteFile,
      renameFile,
      handleExportZip,
      runActiveFile,
      runAllFiles,
      formatActive,
    ]
  );

  // Fast workflow keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && (key === 'k' || (key === 'p' && !e.shiftKey))) {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (mod && key === 's') {
        e.preventDefault();
        saveProject();
      } else if (mod && e.shiftKey && key === 'enter') {
        e.preventDefault();
        runAllFiles();
      } else if (mod && key === 'enter') {
        e.preventDefault();
        runActiveFile();
      } else if (mod && key === 'n') {
        e.preventDefault();
        setFilesOpen(true);
        setCreatingFile(true);
        setTimeout(() => newFileInputRef.current?.focus(), 30);
      } else if (mod && key === 'w' && activePath) {
        e.preventDefault();
        closeTab(activePath);
      } else if (mod && key === 'b') {
        e.preventDefault();
        setFilesOpen((v) => !v);
      } else if (mod && key === 'j') {
        e.preventDefault();
        setBottomOpen((v) => !v);
      } else if (mod && e.shiftKey && key === 'a') {
        e.preventDefault();
        setAiOpen((v) => !v);
      } else if (mod && e.shiftKey && key === 'p') {
        e.preventDefault();
        setCenterMode((m) => (m === 'split-preview' ? 'editor' : 'split-preview'));
      } else if (mod && e.shiftKey && key === 'd') {
        e.preventDefault();
        setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }));
      } else if (mod && e.shiftKey && key === 'z') {
        e.preventDefault();
        toggleZenMode();
      } else if (mod && key === 'e') {
        e.preventDefault();
        void handleExportZip();
      } else if (mod && key === '/') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.shiftKey && e.altKey && key === 'f') {
        e.preventDefault();
        formatActive();
      } else if (mod && /^[1-9]$/.test(key)) {
        const idx = Number(key) - 1;
        if (openTabs[idx]) {
          e.preventDefault();
          openFile(openTabs[idx]);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    saveProject,
    runActiveFile,
    runAllFiles,
    activePath,
    closeTab,
    handleExportZip,
    formatActive,
    openTabs,
    openFile,
    toggleZenMode,
  ]);

  const handleBottomResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = bottomHeight;
    const onMove = (ev: MouseEvent) =>
      setBottomHeight(Math.min(Math.max(110, startH + (startY - ev.clientY)), window.innerHeight * 0.55));
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const paletteActions: PaletteAction[] = useMemo(
    () => [
      { id: 'run-all', label: 'Run All', category: 'Run', shortcut: 'Ctrl+Shift+Enter', onRun: runAllFiles },
      { id: 'run', label: 'Run File (Live Output)', category: 'Run', shortcut: 'Ctrl+Enter', onRun: () => runActiveFile() },
      { id: 'new', label: 'New File', category: 'File', shortcut: 'Ctrl+N', onRun: () => { setFilesOpen(true); setCreatingFile(true); } },
      { id: 'upload-zip', label: 'Upload ZIP or Files', category: 'File', onRun: () => zipInputRef.current?.click() },
      { id: 'upload-folder', label: 'Upload Folder', category: 'File', onRun: () => folderInputRef.current?.click() },
      { id: 'save', label: 'Save', category: 'File', shortcut: 'Ctrl+S', onRun: saveProject },
      { id: 'zip', label: 'Export ZIP', category: 'File', shortcut: 'Ctrl+E', onRun: () => void handleExportZip() },
      { id: 'format', label: 'Format Document', category: 'Edit', shortcut: 'Alt+Shift+F', onRun: () => formatActive() },
      { id: 'font-up', label: 'Increase Font Size', category: 'View', onRun: () => setSettings((s) => ({ ...s, fontSize: Math.min(20, s.fontSize + 1) })) },
      { id: 'font-down', label: 'Decrease Font Size', category: 'View', onRun: () => setSettings((s) => ({ ...s, fontSize: Math.max(11, s.fontSize - 1) })) },
      { id: 'preview', label: 'Toggle Live Output', category: 'View', shortcut: 'Ctrl+Shift+P', onRun: () => setCenterMode((m) => (m === 'split-preview' ? 'editor' : 'split-preview')) },
      { id: 'zen', label: settings.zenMode ? 'Exit Zen Mode' : 'Enter Zen Mode', category: 'View', shortcut: 'Ctrl+Shift+Z', onRun: toggleZenMode },
      { id: 'ai', label: 'Toggle AI Studio', category: 'AI', shortcut: 'Ctrl+Shift+A', onRun: () => setAiOpen((v) => !v) },
      { id: 'ai-clear', label: 'New AI Chat', category: 'AI', onRun: () => { setAiMessages([]); setAiError(null); setAiOpen(true); } },
      { id: 'terminal', label: 'Toggle Terminal', category: 'View', shortcut: 'Ctrl+J', onRun: () => setBottomOpen((v) => !v) },
      { id: 'theme', label: settings.theme === 'dark' ? 'Light Theme' : 'Dark Theme', category: 'View', shortcut: 'Ctrl+Shift+D', onRun: () => setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' })) },
      { id: 'keys', label: 'Shortcuts', category: 'Help', shortcut: 'Ctrl+/', onRun: () => setShortcutsOpen(true) },
    ],
    [runAllFiles, runActiveFile, saveProject, handleExportZip, formatActive, settings.theme, settings.zenMode, toggleZenMode]
  );

  const folderInputProps = { webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Hidden ZIP / Multi-file & Folder Inputs */}
      <input
        ref={zipInputRef}
        type="file"
        accept=".zip,*/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleInspectFileList(e.target.files, 'files');
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        {...folderInputProps}
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleInspectFileList(e.target.files, 'folder');
          e.target.value = '';
        }}
      />

      {/* CLEAN TOP BAR */}
      {!settings.zenMode ? (
        <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              aria-label="Toggle files"
              title="Files (Ctrl+B)"
              onClick={() => setFilesOpen((v) => !v)}
              className={`rounded-md p-1.5 transition-colors ${
                filesOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <FolderOpen className="h-4 w-4" />
            </button>
            <img
              src={`${import.meta.env.BASE_URL}favicon.svg`}
              alt=""
              aria-hidden="true"
              className="h-6 w-6 shrink-0 rounded-md"
            />
            <span className="truncate text-[14px] font-bold tracking-tight whitespace-nowrap bg-gradient-to-r from-blue-600 via-cyan-600 to-indigo-600 bg-clip-text text-transparent dark:from-cyan-400 dark:via-blue-400 dark:to-indigo-400">
              Koda Studio
            </span>
          </div>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Quick open"
            className="hidden h-7 w-full max-w-[260px] items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[12px] text-[var(--text-muted)] transition-all hover:border-[var(--border-strong)] md:flex"
          >
            <span className="inline-flex items-center gap-1.5">
              <Command className="h-3.5 w-3.5" />
              Quick open
            </span>
            <kbd className="font-mono-code text-[10px]">Ctrl+K</kbd>
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => runActiveFile()}
              title="Run (Ctrl+Enter)"
              aria-label="Run active file"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span className="hidden sm:inline">Run</span>
            </button>

            <button
              type="button"
              onClick={runAllFiles}
              title="Run All (Ctrl+Shift+Enter)"
              aria-label="Run all files"
              className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 text-[12px] font-medium text-white transition-all hover:bg-emerald-500 dark:bg-emerald-600 dark:shadow-[0_0_12px_rgba(16,185,129,0.28)] dark:hover:shadow-[0_0_16px_rgba(16,185,129,0.42)] whitespace-nowrap"
            >
              <PlaySquare className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Run All</span>
            </button>

            <button
              type="button"
              onClick={() => setCenterMode((m) => (m === 'split-preview' ? 'editor' : 'split-preview'))}
              aria-label="Toggle live output"
              title="Live Output (Ctrl+Shift+P)"
              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                centerMode !== 'editor'
                  ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={saveProject}
              aria-label="Save"
              title="Save (Ctrl+S)"
              className="hidden h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] sm:inline-flex"
            >
              <Save className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => void handleExportZip()}
              aria-label="Export ZIP"
              title="Export ZIP (Ctrl+E)"
              className="hidden h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] sm:inline-flex"
            >
              <Archive className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))}
              aria-label={`Switch to ${settings.theme === 'dark' ? 'light' : 'dark'} theme`}
              title="Theme (Ctrl+Shift+D)"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              {settings.theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setAiOpen((v) => !v)}
              aria-label="Toggle AI Studio"
              title="AI Studio (Ctrl+Shift+A)"
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium whitespace-nowrap transition-all ${
                aiOpen
                  ? 'bg-[var(--accent)] text-white shadow-sm dark:shadow-[0_0_14px_rgba(59,130,246,0.4)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 hover:text-[var(--accent)]'
              }`}
            >
              <Sparkles className={`h-3.5 w-3.5 ${aiOpen ? 'text-white' : 'text-[var(--accent)]'}`} />
              <span className="hidden sm:inline">AI</span>
            </button>
          </div>
        </header>
      ) : (
        <button
          type="button"
          onClick={toggleZenMode}
          aria-label="Exit Zen Mode"
          className="fixed right-3 top-3 z-40 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] shadow-md backdrop-blur hover:text-[var(--text-primary)]"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          Exit Zen
        </button>
      )}

      {/* WORKSPACE */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Files Sidebar (slide-over on mobile) */}
        {filesOpen && !settings.zenMode && (
          <>
            <button
              type="button"
              aria-label="Close files"
              onClick={() => setFilesOpen(false)}
              className="fixed inset-0 z-30 bg-black/40 md:hidden"
            />
            <div className="absolute inset-y-0 left-0 z-40 w-[256px] max-w-[82vw] shrink-0 overflow-hidden shadow-xl md:static md:z-auto md:w-[244px] md:shadow-none">
              <FilesSidebar
                projectName={project.name}
                onRenameProject={(name) => setProject((p) => ({ ...p, name }))}
                files={project.files}
                activePath={activePath}
                dirtyPaths={dirtyPaths}
                onSelectFile={openFile}
                onCreateFile={(p) => createFile(p)}
                onDuplicateFile={duplicateFile}
                onRenameFile={renameFile}
                onDeleteFile={deleteFile}
                onDownloadFile={(f) => exportSingleFile(f)}
                onDropDataTransfer={(dt) => void handleDropDataTransfer(dt)}
                onOpenZip={() => zipInputRef.current?.click()}
                onOpenFolder={() => folderInputRef.current?.click()}
                onExportZip={() => void handleExportZip()}
                onJumpToLine={(path, line) => {
                  openFile(path);
                  setTimeout(() => editorRef.current?.goToLine(line), 50);
                }}
                newFileInputRef={newFileInputRef}
                creatingFile={creatingFile}
                setCreatingFile={setCreatingFile}
              />
            </div>
          </>
        )}

        {/* Center Editor + Live Output + Bottom Panel */}
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Tabs bar */}
          {!settings.zenMode && (
            <div className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="flex h-full min-w-0 flex-1 items-center overflow-x-auto" role="tablist">
                {openTabs.map((path) => {
                  const file = project.files.find((f) => f.path === path);
                  if (!file) return null;
                  const active = path === activePath;
                  const meta = getLanguageMeta(file.language);
                  return (
                    <div
                      key={path}
                      role="tab"
                      aria-selected={active}
                      className={`flex h-full shrink-0 items-center gap-1.5 border-r border-t-2 border-r-[var(--border-subtle)] px-3 text-[12px] ${
                        active
                          ? 'border-t-[var(--accent)] bg-[var(--bg-editor)] text-[var(--text-primary)] font-medium'
                          : 'border-t-transparent text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openFile(path)}
                        className="flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <span className="font-mono-code text-[9px] font-semibold" style={{ color: meta.color }}>
                          {meta.shortLabel}
                        </span>
                        <span className="font-mono-code">{getFileName(path)}</span>
                        {dirtyPaths.has(path) && <span className="text-[9px] text-[var(--accent)]">●</span>}
                      </button>
                      <button
                        type="button"
                        aria-label={`Close ${path}`}
                        onClick={(e) => closeTab(path, e)}
                        className="rounded p-0.5 opacity-60 hover:bg-[var(--bg-active)] hover:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex shrink-0 items-center gap-0.5 border-l border-[var(--border-subtle)] px-1">
                <button
                  type="button"
                  onClick={() => formatActive()}
                  disabled={!activeFile}
                  title="Format (Alt+Shift+F)"
                  aria-label="Format"
                  className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
                >
                  <Code2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, wordWrap: !s.wordWrap }))}
                  title="Wrap"
                  aria-label="Word wrap"
                  className={`rounded p-1.5 hover:bg-[var(--bg-hover)] ${
                    settings.wordWrap ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <WrapText className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setBottomOpen((v) => !v)}
                  title="Terminal (Ctrl+J)"
                  aria-label="Toggle terminal"
                  className={`rounded p-1.5 hover:bg-[var(--bg-hover)] ${
                    bottomOpen ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShortcutsOpen(true)}
                  title="Shortcuts (Ctrl+/)"
                  aria-label="Shortcuts"
                  className="hidden rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:inline-flex"
                >
                  <Keyboard className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Editor / Live Output split */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
            {centerMode !== 'preview' && (
              <div
                className={`${
                  centerMode === 'split-preview'
                    ? 'h-1/2 border-b md:h-full md:w-1/2 md:border-b-0 md:border-r'
                    : 'h-full w-full'
                } border-[var(--border-subtle)] overflow-hidden`}
              >
                {activeFile ? (
                  <CodeMirrorEditor
                    fileKey={activeFile.id}
                    value={activeFile.content}
                    language={activeFile.language}
                    theme={settings.theme}
                    fontSize={settings.fontSize}
                    tabSize={settings.tabSize}
                    wordWrap={settings.wordWrap}
                    showLineNumbers={settings.lineNumbers}
                    diagnostics={activeDiagnostics}
                    onChange={(val) => updateFileContent(activeFile.path, val)}
                    onCursorChange={(line, col, selectedChars = 0) =>
                      setCursorPos({ line, col, selectedChars })
                    }
                    onSave={saveProject}
                    onRun={() => runActiveFile()}
                    onRunAll={runAllFiles}
                    editorRef={editorRef}
                  />
                ) : (
                  <div className="flex h-full items-center justify-center gap-2 p-4">
                    <button
                      type="button"
                      onClick={() => {
                        setFilesOpen(true);
                        setCreatingFile(true);
                      }}
                      className="rounded-md bg-[var(--accent)] px-4 py-2 text-[13px] font-medium text-white hover:bg-[var(--accent-hover)]"
                    >
                      New File
                    </button>
                    <button
                      type="button"
                      onClick={() => zipInputRef.current?.click()}
                      className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    >
                      Upload ZIP
                    </button>
                  </div>
                )}
              </div>
            )}

            {centerMode !== 'editor' && (
              <div className={`${centerMode === 'split-preview' ? 'h-1/2 md:h-full md:flex-1' : 'h-full w-full'} overflow-hidden`}>
                <LivePreview
                  files={project.files}
                  activeFilePath={activePath}
                  viewport={previewViewport}
                  theme={settings.theme}
                  onViewportChange={setPreviewViewport}
                  fullscreen={centerMode === 'preview'}
                  onToggleFullscreen={() =>
                    setCenterMode((m) => (m === 'preview' ? 'split-preview' : 'preview'))
                  }
                  onOpenConsole={() => {
                    setBottomOpen(true);
                    setBottomTab('output');
                  }}
                  onClose={() => setCenterMode('editor')}
                  onConsoleLog={(l) => pushConsole(l)}
                  runNonce={runNonce}
                />
              </div>
            )}
          </div>

          {bottomOpen && !settings.zenMode && (
            <BottomPanel
              activeTab={bottomTab}
              onTabChange={setBottomTab}
              onClose={() => setBottomOpen(false)}
              height={bottomHeight}
              onResizeStart={handleBottomResize}
              terminalEntries={terminalEntries}
              onTerminalSubmit={handleTerminalSubmit}
              onClearTerminal={() => setTerminalEntries([])}
              fileNames={project.files.map((f) => f.path)}
              diagnostics={diagnostics}
              onJumpToDiagnostic={(d) => {
                openFile(d.filePath);
                setTimeout(() => editorRef.current?.goToLine(d.line), 50);
              }}
              consoleLogs={consoleLogs}
              onClearConsole={() => setConsoleLogs([])}
              onRunAll={runAllFiles}
              onFixWithAi={handleFixWithAi}
            />
          )}
        </main>

        {/* Futuristic AI Studio: FULL-PAGE by default (or optional side split panel) */}
        {aiOpen && !settings.zenMode && (
          aiLayout === 'full' ? (
            <div className="absolute inset-0 z-40 flex overflow-hidden bg-[var(--bg-canvas)]">
              <React.Suspense
                fallback={
                  <div className="flex h-full w-full items-center justify-center text-[13px] text-[var(--text-muted)]">
                    Loading AI Studio...
                  </div>
                }
              >
                <AiTeamPanel
                  slots={aiSlots}
                  onUpdateSlot={(id, patch) =>
                    setAiSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
                  }
                  mode={aiMode}
                  onModeChange={setAiMode}
                  layout="full"
                  onToggleLayout={() => setAiLayout('side')}
                  busy={aiBusy}
                  error={aiError}
                  messages={aiMessages}
                  onClearChat={() => {
                    setAiMessages([]);
                    setAiError(null);
                  }}
                  onDeleteMessage={(id) => setAiMessages((prev) => prev.filter((m) => m.id !== id))}
                  onCancel={handleCancelAi}
                  onRunTeam={(p, overrideSlots) => void handleRunTeam(p, overrideSlots)}
                  onApplyFiles={handleApplyAiFiles}
                  onApplyToActive={(code) => {
                    if (!activeFile) {
                      createFile('output.txt', code);
                      return;
                    }
                    updateFileContent(activeFile.path, code);
                    setAiOpen(false);
                    notify('Applied to editor');
                  }}
                  onInsertCode={(code) => {
                    handleInsertCode(code);
                    setAiOpen(false);
                  }}
                  onPreviewDiff={handlePreviewDiff}
                  onCreateFileFromCode={handleCreateFileFromCode}
                  onClose={() => setAiOpen(false)}
                  activeFileName={activeFile?.path}
                  activeLanguage={activeFile?.language}
                  selectionLength={cursorPos.selectedChars}
                  projectFilePaths={project.files.map((f) => f.path)}
                  diagnosticsCount={diagnostics.length}
                  contextFlags={aiContextFlags}
                  onContextFlagsChange={setAiContextFlags}
                  advancedOptions={aiAdvancedOptions}
                  onAdvancedOptionsChange={setAiAdvancedOptions}
                  externalPromptSeed={externalPromptSeed}
                />
              </React.Suspense>
            </div>
          ) : (
            <>
              <button
                type="button"
                aria-label="Close AI Studio"
                onClick={() => setAiOpen(false)}
                className="fixed inset-0 z-30 bg-black/40 lg:hidden"
              />
              <div className="absolute inset-y-0 right-0 z-40 w-[360px] max-w-[94vw] shrink-0 overflow-hidden shadow-xl lg:static lg:z-auto lg:w-[400px] lg:shadow-none">
                <React.Suspense
                  fallback={
                    <div className="flex h-full w-full items-center justify-center bg-[var(--bg-surface)] text-[12px] text-[var(--text-muted)]">
                      Loading AI...
                    </div>
                  }
                >
                  <AiTeamPanel
                    slots={aiSlots}
                    onUpdateSlot={(id, patch) =>
                      setAiSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
                    }
                    mode={aiMode}
                    onModeChange={setAiMode}
                    layout="side"
                    onToggleLayout={() => setAiLayout('full')}
                    busy={aiBusy}
                    error={aiError}
                    messages={aiMessages}
                    onClearChat={() => {
                      setAiMessages([]);
                      setAiError(null);
                    }}
                    onDeleteMessage={(id) => setAiMessages((prev) => prev.filter((m) => m.id !== id))}
                    onCancel={handleCancelAi}
                    onRunTeam={(p, overrideSlots) => void handleRunTeam(p, overrideSlots)}
                    onApplyFiles={handleApplyAiFiles}
                    onApplyToActive={(code) => {
                      if (!activeFile) {
                        createFile('output.txt', code);
                        return;
                      }
                      updateFileContent(activeFile.path, code);
                      notify('Applied to editor');
                    }}
                    onInsertCode={handleInsertCode}
                    onPreviewDiff={handlePreviewDiff}
                    onCreateFileFromCode={handleCreateFileFromCode}
                    onClose={() => setAiOpen(false)}
                    activeFileName={activeFile?.path}
                    activeLanguage={activeFile?.language}
                    selectionLength={cursorPos.selectedChars}
                    projectFilePaths={project.files.map((f) => f.path)}
                    diagnosticsCount={diagnostics.length}
                    contextFlags={aiContextFlags}
                    onContextFlagsChange={setAiContextFlags}
                    advancedOptions={aiAdvancedOptions}
                    onAdvancedOptionsChange={setAiAdvancedOptions}
                    externalPromptSeed={externalPromptSeed}
                  />
                </React.Suspense>
              </div>
            </>
          )
        )}
      </div>

      {/* CLEAN STATUS BAR */}
      {!settings.zenMode && (
        <footer className="flex h-6 shrink-0 items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[11px] tabular-nums text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label={`${diagnostics.length} issues`}
              onClick={() => {
                setBottomOpen(true);
                setBottomTab('problems');
              }}
              className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
            >
              <AlertCircle className={`h-3 w-3 ${diagnostics.length > 0 ? 'text-[var(--danger)]' : ''}`} />
              {diagnostics.length}
            </button>
            <span className="hidden sm:inline">{project.files.length} files</span>
            <span className="hidden md:inline">{LANGUAGES.length} langs</span>
          </div>

          <div className="flex items-center gap-3">
            <span>
              Ln {cursorPos.line}, Col {cursorPos.col}
              {cursorPos.selectedChars > 0 ? ` (${cursorPos.selectedChars} sel)` : ''}
            </span>
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, tabSize: s.tabSize === 2 ? 4 : 2 }))}
              className="hidden sm:inline hover:text-[var(--text-primary)]"
            >
              {settings.tabSize} sp
            </button>
            <button
              type="button"
              onClick={cycleFontSize}
              title="Cycle font size"
              className="hidden sm:inline hover:text-[var(--text-primary)]"
            >
              {settings.fontSize}px
            </button>
            <span className="hidden lg:inline">UTF-8</span>
            {activeFile && (
              <label className="relative inline-flex cursor-pointer items-center gap-0.5 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]">
                <span className="max-w-[120px] truncate whitespace-nowrap">
                  {getLanguageMeta(activeFile.language).label}
                </span>
                <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />
                <select
                  aria-label="Language"
                  value={activeFile.language}
                  onChange={(e) => {
                    const next = e.target.value as ProjectFile['language'];
                    setProject((prev) => ({
                      ...prev,
                      files: prev.files.map((f) => (f.path === activeFile.path ? { ...f, language: next } : f)),
                    }));
                  }}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                >
                  {GROUPED_LANGUAGES.map((group) => (
                    <optgroup
                      key={group.id}
                      label={group.label}
                      className="bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                    >
                      {group.items.map((l) => (
                        <option key={l.id} value={l.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                          {l.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            )}
          </div>
        </footer>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-8 right-3 z-50 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)] shadow-lg"
        >
          {toast}
        </div>
      )}

      <React.Suspense fallback={null}>
        {importSummary && (
          <ImportProjectModal
            summary={importSummary}
            existingCount={project.files.length}
            onReplace={() => applyImport('replace')}
            onMerge={() => applyImport('merge')}
            onCancel={() => setImportSummary(null)}
          />
        )}

        {diffState?.open && (
          <DiffModal
            open={true}
            filePath={diffState.filePath}
            original={diffState.original}
            modified={diffState.modified}
            onApply={() => {
              const existing = project.files.find((f) => f.path.toLowerCase() === diffState.filePath.toLowerCase());
              if (existing) {
                updateFileContent(existing.path, diffState.modified);
              } else {
                createFile(diffState.filePath, diffState.modified);
              }
              notify(`Applied ${getFileName(diffState.filePath)}`);
            }}
            onClose={() => setDiffState(null)}
          />
        )}

        {paletteOpen && (
          <CommandPalette
            open={true}
            onClose={() => setPaletteOpen(false)}
            files={project.files}
            onSelectFile={openFile}
            actions={paletteActions}
          />
        )}

        {shortcutsOpen && <ShortcutsModal open={true} onClose={() => setShortcutsOpen(false)} />}
      </React.Suspense>
    </div>
  );
}
