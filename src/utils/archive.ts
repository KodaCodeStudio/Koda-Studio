import JSZip from 'jszip';
import type { ImportSummary, ProjectData, ProjectFile } from '../types/ide';
import { detectLanguageFromPath, getLanguageMeta, normalizeFilePath } from './languages';

const MAX_IMPORT_FILES = 400;
const MAX_SINGLE_FILE_BYTES = 1_000_000;
const MAX_TOTAL_IMPORT_BYTES = 15_000_000;

const IGNORED_SEGMENTS = new Set([
  'node_modules',
  '.git',
  '.svn',
  '.hg',
  '.next',
  '.nuxt',
  'dist',
  'build',
  'out',
  '.cache',
  '__pycache__',
  '.venv',
  'venv',
  '__MACOSX',
  '.idea',
  '.turbo',
  'coverage',
]);

const IGNORED_FILENAMES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);

const BINARY_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico', 'icns', 'tif', 'tiff',
  'pdf', 'zip', 'tar', 'gz', 'bz2', 'xz', '7z', 'rar',
  'woff', 'woff2', 'ttf', 'otf', 'eot',
  'mp3', 'wav', 'ogg', 'flac', 'm4a', 'mp4', 'webm', 'mov', 'avi', 'mkv',
  'exe', 'dll', 'so', 'dylib', 'wasm', 'bin', 'o', 'a', 'class', 'pyc', 'pyo',
  'sqlite', 'sqlite3', 'db', 'psd', 'ai', 'sketch', 'fig',
]);

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function shouldIgnoreImportPath(rawPath: string): boolean {
  const norm = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!norm || norm.includes('..') || norm.includes('\0')) return true;
  const parts = norm.split('/').filter(Boolean);
  if (parts.length === 0) return true;
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i];
    if (IGNORED_SEGMENTS.has(seg)) return true;
    if (i === parts.length - 1 && IGNORED_FILENAMES.has(seg)) return true;
  }
  return false;
}

export function isBinaryExtension(filePath: string): boolean {
  const base = filePath.split('/').pop() || '';
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return false;
  return BINARY_EXTENSIONS.has(base.slice(dot + 1).toLowerCase());
}

export function hasBinaryBytes(text: string): boolean {
  const sample = text.slice(0, 4096);
  let suspicious = 0;
  for (let i = 0; i < sample.length; i++) {
    const code = sample.charCodeAt(i);
    if (code === 0) return true;
    if (code < 9 || (code > 13 && code < 32)) suspicious++;
  }
  return sample.length > 0 && suspicious / sample.length > 0.08;
}

/**
 * Strips a single shared top-level wrapper folder when every imported file sits
 * inside the same root directory (e.g. `my-app-main/src/index.ts` -> `src/index.ts`).
 */
export function stripCommonRootFolder<T extends { path: string }>(
  items: T[]
): { items: T[]; rootFolder: string | null } {
  if (items.length === 0) return { items, rootFolder: null };
  const firstParts = items[0].path.split('/').filter(Boolean);
  if (firstParts.length < 2) return { items, rootFolder: null };
  const candidate = firstParts[0];
  const prefix = `${candidate}/`;
  const allShare = items.every((item) => item.path.startsWith(prefix));
  if (!allShare) return { items, rootFolder: null };
  return {
    items: items.map((item) => ({ ...item, path: item.path.slice(prefix.length) })),
    rootFolder: candidate,
  };
}

export function pickBestEntryFile(files: ProjectFile[]): string | null {
  if (files.length === 0) return null;
  const preferred = [
    'index.html',
    'src/App.tsx',
    'src/App.jsx',
    'App.tsx',
    'App.jsx',
    'src/main.tsx',
    'src/main.ts',
    'src/index.tsx',
    'src/index.ts',
    'src/index.js',
    'app.js',
    'main.js',
    'index.js',
    'main.py',
    'app.py',
    'main.go',
    'src/main.rs',
    'package.json',
    'README.md',
  ];
  const pathMap = new Map(files.map((f) => [f.path.toLowerCase(), f.path]));
  for (const cand of preferred) {
    const found = pathMap.get(cand.toLowerCase());
    if (found) return found;
  }
  const html = files.find((f) => f.language === 'html');
  if (html) return html.path;
  return [...files].sort((a, b) => a.path.localeCompare(b.path))[0].path;
}

export function summarizeImportedFiles(
  rawFiles: Array<{ path: string; content: string }>,
  fallbackProjectName: string,
  skippedSamples: string[],
  skippedCount: number,
  source: 'zip' | 'folder' | 'files'
): ImportSummary {
  const { items, rootFolder } = stripCommonRootFolder(rawFiles);
  const now = Date.now();
  const files: ProjectFile[] = items.map((item, idx) => ({
    id: `imp-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    path: item.path,
    content: item.content,
    language: detectLanguageFromPath(item.path),
    updatedAt: now,
  }));

  const langCounts = new Map<string, number>();
  let totalBytes = 0;
  for (const f of files) {
    const label = getLanguageMeta(f.language).label;
    langCounts.set(label, (langCounts.get(label) || 0) + 1);
    totalBytes += f.content.length;
  }

  const languages = Array.from(langCounts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const projectName =
    (rootFolder || fallbackProjectName || 'Imported Project')
      .replace(/\.zip$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim() || 'Imported Project';

  return {
    projectName,
    files,
    skippedCount,
    skippedSamples: skippedSamples.slice(0, 6),
    languages,
    totalBytes,
    source,
  };
}

export async function exportProjectAsZip(project: ProjectData): Promise<number> {
  const zip = new JSZip();
  for (const file of project.files) {
    const cleanPath = normalizeFilePath(file.path);
    if (cleanPath) zip.file(cleanPath, file.content);
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const safeName = project.name.toLowerCase().replace(/[^a-z0-9-_]+/g, '-') || 'project';
  triggerDownload(blob, `${safeName}.zip`);
  return blob.size;
}

export function exportSingleFile(file: ProjectFile): void {
  const name = file.path.split('/').pop() || 'file.txt';
  const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, name);
}

export async function importProjectFromZip(file: File): Promise<ProjectFile[]> {
  const summary = await inspectZipImport(file);
  return summary.files;
}

export async function inspectZipImport(file: File): Promise<ImportSummary> {
  const zip = await JSZip.loadAsync(file);
  const collected: Array<{ path: string; content: string }> = [];
  const skippedSamples: string[] = [];
  let skippedCount = 0;
  let totalBytes = 0;

  const entries = Object.keys(zip.files).sort((a, b) => a.localeCompare(b));
  for (const entryPath of entries) {
    const zipObj = zip.files[entryPath];
    if (zipObj.dir) continue;
    if (shouldIgnoreImportPath(entryPath)) {
      skippedCount++;
      if (skippedSamples.length < 6) skippedSamples.push(entryPath);
      continue;
    }
    const cleanPath = normalizeFilePath(entryPath);
    if (!cleanPath || cleanPath.includes('..')) {
      skippedCount++;
      continue;
    }
    if (isBinaryExtension(cleanPath)) {
      skippedCount++;
      if (skippedSamples.length < 6) skippedSamples.push(`${cleanPath} (binary)`);
      continue;
    }
    if (collected.length >= MAX_IMPORT_FILES || totalBytes >= MAX_TOTAL_IMPORT_BYTES) {
      skippedCount++;
      if (skippedSamples.length < 6) skippedSamples.push('Import limit reached');
      continue;
    }
    const text = await zipObj.async('string');
    if (text.length > MAX_SINGLE_FILE_BYTES || hasBinaryBytes(text)) {
      skippedCount++;
      if (skippedSamples.length < 6) skippedSamples.push(cleanPath);
      continue;
    }
    totalBytes += text.length;
    collected.push({ path: cleanPath, content: text });
  }

  return summarizeImportedFiles(collected, file.name, skippedSamples, skippedCount, 'zip');
}

export async function inspectFileListImport(
  fileList: FileList | File[],
  sourceHint: 'folder' | 'files' = 'files'
): Promise<ImportSummary> {
  const arr = Array.from(fileList);
  // Single ZIP file dropped or selected directly
  if (arr.length === 1 && arr[0].name.toLowerCase().endsWith('.zip')) {
    return inspectZipImport(arr[0]);
  }

  const collected: Array<{ path: string; content: string }> = [];
  const skippedSamples: string[] = [];
  let skippedCount = 0;
  let totalBytes = 0;
  let detectedFolder = false;

  for (const f of arr) {
    const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    if (rel) detectedFolder = true;
    const rawPath = rel || f.name;
    if (f.name.toLowerCase().endsWith('.zip')) {
      const nested = await inspectZipImport(f);
      for (const nf of nested.files) {
        if (collected.length >= MAX_IMPORT_FILES || totalBytes + nf.content.length > MAX_TOTAL_IMPORT_BYTES) {
          skippedCount++;
          continue;
        }
        totalBytes += nf.content.length;
        collected.push({ path: nf.path, content: nf.content });
      }
      skippedCount += nested.skippedCount;
      continue;
    }
    if (shouldIgnoreImportPath(rawPath)) {
      skippedCount++;
      if (skippedSamples.length < 6) skippedSamples.push(rawPath);
      continue;
    }
    const cleanPath = normalizeFilePath(rawPath);
    if (!cleanPath || isBinaryExtension(cleanPath) || f.size > MAX_SINGLE_FILE_BYTES) {
      skippedCount++;
      if (skippedSamples.length < 6) skippedSamples.push(rawPath);
      continue;
    }
    if (collected.length >= MAX_IMPORT_FILES || totalBytes + f.size > MAX_TOTAL_IMPORT_BYTES) {
      skippedCount++;
      continue;
    }
    const text = await f.text();
    if (hasBinaryBytes(text)) {
      skippedCount++;
      if (skippedSamples.length < 6) skippedSamples.push(cleanPath);
      continue;
    }
    totalBytes += text.length;
    collected.push({ path: cleanPath, content: text });
  }

  const src = detectedFolder ? 'folder' : sourceHint;
  return summarizeImportedFiles(collected, 'Imported Files', skippedSamples, skippedCount, src);
}

interface FsEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
  file?: (cb: (f: File) => void, err?: (e: unknown) => void) => void;
  createReader?: () => { readEntries: (cb: (entries: FsEntry[]) => void, err?: (e: unknown) => void) => void };
}

async function readDirectoryEntries(entry: FsEntry): Promise<FsEntry[]> {
  if (!entry.createReader) return [];
  const reader = entry.createReader();
  const all: FsEntry[] = [];
  for (let i = 0; i < 40; i++) {
    const batch = await new Promise<FsEntry[]>((resolve) => {
      reader.readEntries(resolve, () => resolve([]));
    });
    if (!batch.length) break;
    all.push(...batch);
  }
  return all;
}

export async function inspectDataTransferImport(dataTransfer: DataTransfer): Promise<ImportSummary | null> {
  const items = Array.from(dataTransfer.items || []);
  const entries: FsEntry[] = [];
  for (const it of items) {
    const entry = (it as unknown as { webkitGetAsEntry?: () => FsEntry | null }).webkitGetAsEntry?.();
    if (entry) entries.push(entry);
  }

  const hasDir = entries.some((e) => e.isDirectory);
  if (!hasDir) {
    if (dataTransfer.files?.length) {
      return inspectFileListImport(dataTransfer.files, 'files');
    }
    return null;
  }

  const collected: Array<{ path: string; content: string }> = [];
  const skippedSamples: string[] = [];
  let skippedCount = 0;
  let totalBytes = 0;

  const walk = async (entry: FsEntry, prefix: string) => {
    const currentPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (shouldIgnoreImportPath(currentPath)) {
      skippedCount++;
      if (skippedSamples.length < 6) skippedSamples.push(currentPath);
      return;
    }
    if (entry.isDirectory) {
      const children = await readDirectoryEntries(entry);
      for (const child of children) {
        if (collected.length >= MAX_IMPORT_FILES) {
          skippedCount++;
          break;
        }
        await walk(child, currentPath);
      }
      return;
    }
    if (!entry.isFile || !entry.file) return;
    if (isBinaryExtension(currentPath)) {
      skippedCount++;
      if (skippedSamples.length < 6) skippedSamples.push(`${currentPath} (binary)`);
      return;
    }
    const f = await new Promise<File | null>((resolve) => {
      entry.file?.(resolve, () => resolve(null));
    });
    if (!f || f.size > MAX_SINGLE_FILE_BYTES) {
      skippedCount++;
      return;
    }
    if (collected.length >= MAX_IMPORT_FILES || totalBytes + f.size > MAX_TOTAL_IMPORT_BYTES) {
      skippedCount++;
      return;
    }
    const text = await f.text();
    if (hasBinaryBytes(text)) {
      skippedCount++;
      if (skippedSamples.length < 6) skippedSamples.push(currentPath);
      return;
    }
    totalBytes += text.length;
    collected.push({ path: normalizeFilePath(currentPath), content: text });
  };

  for (const e of entries) {
    await walk(e, '');
  }

  return summarizeImportedFiles(collected, 'Imported Folder', skippedSamples, skippedCount, 'folder');
}
