import React, { useMemo, useState } from 'react';
import {
  Archive,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderUp,
  List,
  Network,
  Pencil,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ProjectFile } from '../types/ide';
import { getFileName, getLanguageMeta } from '../utils/languages';

interface FilesSidebarProps {
  projectName: string;
  onRenameProject: (name: string) => void;
  files: ProjectFile[];
  activePath: string | null;
  dirtyPaths: Set<string>;
  onSelectFile: (path: string) => void;
  onCreateFile: (path: string) => void;
  onDuplicateFile: (path: string) => void;
  onRenameFile: (oldPath: string, newPath: string) => void;
  onDeleteFile: (path: string) => void;
  onDownloadFile: (file: ProjectFile) => void;
  onDropDataTransfer: (dt: DataTransfer) => void;
  onOpenZip: () => void;
  onOpenFolder: () => void;
  onExportZip: () => void;
  onJumpToLine: (path: string, line: number) => void;
  newFileInputRef?: React.RefObject<HTMLInputElement | null>;
  creatingFile: boolean;
  setCreatingFile: (v: boolean) => void;
}

interface TreeNode {
  name: string;
  path: string;
  kind: 'dir' | 'file';
  file?: ProjectFile;
  children: TreeNode[];
}

function buildFileTree(files: ProjectFile[]): TreeNode[] {
  const root: TreeNode = { name: '', path: '', kind: 'dir', children: [] };
  for (const file of files) {
    const parts = file.path.split('/').filter(Boolean);
    let node = root;
    let accum = '';
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      accum = accum ? `${accum}/${part}` : part;
      const isLast = i === parts.length - 1;
      let existing = node.children.find((c) => c.name === part && c.kind === (isLast ? 'file' : 'dir'));
      if (!existing) {
        existing = {
          name: part,
          path: accum,
          kind: isLast ? 'file' : 'dir',
          file: isLast ? file : undefined,
          children: [],
        };
        node.children.push(existing);
      }
      node = existing;
    }
  }
  const sortNodes = (list: TreeNode[]) => {
    list.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const n of list) {
      if (n.children.length) sortNodes(n.children);
    }
  };
  sortNodes(root.children);
  return root.children;
}

export const FilesSidebar = React.memo(function FilesSidebar({
  projectName,
  onRenameProject,
  files,
  activePath,
  dirtyPaths,
  onSelectFile,
  onCreateFile,
  onDuplicateFile,
  onRenameFile,
  onDeleteFile,
  onDownloadFile,
  onDropDataTransfer,
  onOpenZip,
  onOpenFolder,
  onExportZip,
  onJumpToLine,
  newFileInputRef,
  creatingFile,
  setCreatingFile,
}: FilesSidebarProps) {
  const [newPath, setNewPath] = useState('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'tree' | 'flat'>('tree');
  const [collapsedDirs, setCollapsedDirs] = useState<Set<string>>(new Set());
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [editingProj, setEditingProj] = useState(false);
  const [projDraft, setProjDraft] = useState(projectName);
  const [dragOver, setDragOver] = useState(false);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files
      .filter((f) => !q || f.path.toLowerCase().includes(q) || f.content.toLowerCase().includes(q))
      .sort((a, b) => a.path.localeCompare(b.path));
  }, [files, search]);

  const tree = useMemo(() => buildFileTree(filteredFiles), [filteredFiles]);

  const contentHits = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: Array<{ path: string; line: number; text: string }> = [];
    for (const f of files) {
      const lines = f.content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].toLowerCase().includes(q)) {
          hits.push({ path: f.path, line: i + 1, text: lines[i].trim().slice(0, 60) });
          if (hits.length >= 30) return hits;
        }
      }
    }
    return hits;
  }, [files, search]);

  const toggleDir = (dirPath: string) => {
    setCollapsedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) next.delete(dirPath);
      else next.add(dirPath);
      return next;
    });
  };

  const renderFileRow = (file: ProjectFile, label: string, depth = 0) => {
    const meta = getLanguageMeta(file.language);
    const active = file.path === activePath;
    const dirty = dirtyPaths.has(file.path);

    if (renamingPath === file.path) {
      return (
        <li key={file.id} style={{ paddingLeft: `${depth * 12 + 4}px` }} className="pr-1 py-0.5">
          <input
            autoFocus
            aria-label={`Rename ${file.path}`}
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            onBlur={() => {
              if (renameDraft.trim() && renameDraft.trim() !== file.path) onRenameFile(file.path, renameDraft.trim());
              setRenamingPath(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (renameDraft.trim() && renameDraft.trim() !== file.path) onRenameFile(file.path, renameDraft.trim());
                setRenamingPath(null);
              } else if (e.key === 'Escape') setRenamingPath(null);
            }}
            className="w-full rounded border border-[var(--accent)] bg-[var(--bg-elevated)] px-2 py-1 font-mono-code text-[12px] text-[var(--text-primary)] focus:outline-none"
          />
        </li>
      );
    }

    return (
      <li
        key={file.id}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        className={`group flex items-center justify-between rounded-md pr-1.5 py-1 text-[12px] transition-colors ${
          active
            ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelectFile(file.path)}
          title={file.path}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        >
          <span
            className="w-7 shrink-0 font-mono-code text-[9px] font-semibold"
            style={{ color: meta.color }}
          >
            {meta.shortLabel}
          </span>
          <span className="truncate font-mono-code text-[11.5px]">{label}</span>
          {dirty && <span className="ml-auto text-[9px] text-[var(--accent)]">●</span>}
        </button>

        <div className="ml-1 hidden shrink-0 items-center gap-0.5 group-hover:flex">
          <button
            type="button"
            title="Duplicate"
            aria-label={`Duplicate ${file.path}`}
            onClick={() => onDuplicateFile(file.path)}
            className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <Copy className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Rename"
            aria-label={`Rename ${file.path}`}
            onClick={() => { setRenamingPath(file.path); setRenameDraft(file.path); }}
            className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <Pencil className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Download"
            aria-label={`Download ${file.path}`}
            onClick={() => onDownloadFile(file)}
            className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <Download className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Delete"
            aria-label={`Delete ${file.path}`}
            onClick={() => onDeleteFile(file.path)}
            className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--danger)]"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </li>
    );
  };

  const renderTreeNodes = (nodes: TreeNode[], depth: number): React.ReactNode =>
    nodes.map((node) => {
      if (node.kind === 'file' && node.file) {
        return renderFileRow(node.file, node.name, depth);
      }
      const collapsed = collapsedDirs.has(node.path) && !search.trim();
      return (
        <React.Fragment key={`dir-${node.path}`}>
          <li>
            <button
              type="button"
              onClick={() => toggleDir(node.path)}
              style={{ paddingLeft: `${depth * 12 + 4}px` }}
              className="flex w-full items-center gap-1.5 rounded-md py-1 pr-2 text-left text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {collapsed ? (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              )}
              {collapsed ? (
                <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]/80" />
              ) : (
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              )}
              <span className="truncate font-mono-code">{node.name}</span>
            </button>
          </li>
          {!collapsed && renderTreeNodes(node.children, depth + 1)}
        </React.Fragment>
      );
    });

  return (
    <aside
      aria-label="Files"
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer) onDropDataTransfer(e.dataTransfer);
      }}
      className={`relative flex h-full w-full flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] ${
        dragOver ? 'ring-2 ring-inset ring-[var(--accent)] bg-[var(--accent-soft)]' : ''
      }`}
    >
      {/* Header */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-1.5 border-b border-[var(--border-subtle)] px-3">
        {editingProj ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (projDraft.trim()) onRenameProject(projDraft.trim());
              setEditingProj(false);
            }}
            className="flex-1"
          >
            <input
              autoFocus
              aria-label="Project name"
              value={projDraft}
              onChange={(e) => setProjDraft(e.target.value)}
              onBlur={() => {
                if (projDraft.trim()) onRenameProject(projDraft.trim());
                setEditingProj(false);
              }}
              className="w-full rounded border border-[var(--accent)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[12px] font-semibold text-[var(--text-primary)] focus:outline-none"
            />
          </form>
        ) : (
          <button
            type="button"
            onClick={() => { setProjDraft(projectName); setEditingProj(true); }}
            className="truncate text-[12px] font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
          >
            {projectName}
          </button>
        )}

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            aria-label={viewMode === 'tree' ? 'Switch to flat list' : 'Switch to folder tree'}
            title={viewMode === 'tree' ? 'Flat view' : 'Tree view'}
            onClick={() => setViewMode((m) => (m === 'tree' ? 'flat' : 'tree'))}
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {viewMode === 'tree' ? <List className="h-3.5 w-3.5" /> : <Network className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            aria-label="New file"
            title="New file (Ctrl+N)"
            onClick={() => setCreatingFile(true)}
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Inline filter */}
      <div className="border-b border-[var(--border-subtle)] p-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            type="text"
            aria-label="Search files"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter or search code..."
            className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1 pl-7 pr-2 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
      </div>

      {/* Any-extension New File input */}
      {creatingFile && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newPath.trim()) return;
            onCreateFile(newPath.trim());
            setNewPath('');
            setCreatingFile(false);
          }}
          className="border-b border-[var(--border-subtle)] p-2"
        >
          <input
            ref={newFileInputRef}
            autoFocus
            type="text"
            aria-label="New file name"
            value={newPath}
            onChange={(e) => setNewPath(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { setCreatingFile(false); setNewPath(''); }
            }}
            placeholder="src/app.py · main.rs · index.html"
            className="w-full rounded border border-[var(--accent)] bg-[var(--bg-elevated)] px-2 py-1 font-mono-code text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
        </form>
      )}

      {/* Drag Overlay Hint */}
      {dragOver && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[var(--accent)]/15 backdrop-blur-[1px]">
          <div className="rounded-xl border border-[var(--accent)] bg-[var(--bg-surface)] px-3 py-2 text-[12px] font-medium text-[var(--accent)] shadow-lg">
            Drop ZIP, folder, or files
          </div>
        </div>
      )}

      {/* File Tree / List */}
      <div className="flex-1 overflow-auto p-1.5">
        <ul className="space-y-0.5">
          {viewMode === 'tree'
            ? renderTreeNodes(tree, 0)
            : filteredFiles.map((f) => renderFileRow(f, f.path || getFileName(f.path), 0))}
        </ul>

        {filteredFiles.length === 0 && (
          <div className="px-2 py-6 text-center text-[11.5px] text-[var(--text-muted)]">
            No matching files.
          </div>
        )}

        {search.trim().length >= 2 && contentHits.length > 0 && (
          <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
            <div className="px-2 pb-1 text-[10px] font-medium text-[var(--text-muted)]">
              Matches ({contentHits.length})
            </div>
            {contentHits.map((h, idx) => (
              <button
                key={`${h.path}-${h.line}-${idx}`}
                type="button"
                onClick={() => onJumpToLine(h.path, h.line)}
                className="block w-full rounded px-2 py-1 text-left font-mono-code text-[11px] hover:bg-[var(--bg-hover)]"
              >
                <span className="text-[var(--accent)]">{h.path}:{h.line}</span>
                <div className="truncate text-[var(--text-muted)]">{h.text}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Compact Upload ZIP / Upload Folder / Export ZIP */}
      <div className="space-y-1.5 border-t border-[var(--border-subtle)] p-2">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onOpenZip}
            title="Upload ZIP or files"
            className="inline-flex items-center justify-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)]/40 hover:text-[var(--text-primary)]"
          >
            <Upload className="h-3.5 w-3.5" />
            ZIP / Files
          </button>
          <button
            type="button"
            onClick={onOpenFolder}
            title="Upload entire folder"
            className="inline-flex items-center justify-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)]/40 hover:text-[var(--text-primary)]"
          >
            <FolderUp className="h-3.5 w-3.5" />
            Folder
          </button>
        </div>
        <button
          type="button"
          onClick={onExportZip}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[var(--accent)] py-1.5 text-[11px] font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          <Archive className="h-3.5 w-3.5" />
          Export ZIP
        </button>
      </div>
    </aside>
  );
});
