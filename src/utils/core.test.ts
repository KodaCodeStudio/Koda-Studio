import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguageFromPath, normalizeFilePath, LANGUAGES } from './languages';
import { analyzeFile } from './analyzer';
import { formatCode, minifyCode, sortJsonKeys } from './formatter';
import {
  buildPreviewHtml,
  parseDelimitedRows,
  renderMarkdownToHtml,
  runLocalSqlPreview,
} from './previewBuilder';
import {
  hasBinaryBytes,
  isBinaryExtension,
  pickBestEntryFile,
  shouldIgnoreImportPath,
  stripCommonRootFolder,
} from './archive';
import { evaluateTerminalCommand } from './terminal';
import { extractFilesFromAiText, filterModelOptions, mergeModelOptions, AI_PROVIDERS } from './providers';
import { cleanApiKey } from './aiClient';
import type { ProjectFile } from '../types/ide';

test('supports 100+ languages and arbitrary file paths', () => {
  assert.ok(LANGUAGES.length >= 100, `Expected 100+ languages, got ${LANGUAGES.length}`);
  assert.equal(detectLanguageFromPath('src/app.tsx'), 'tsx');
  assert.equal(detectLanguageFromPath('main.py'), 'python');
  assert.equal(detectLanguageFromPath('server.go'), 'go');
  assert.equal(detectLanguageFromPath('Program.cs'), 'csharp');
  assert.equal(detectLanguageFromPath('app.kt'), 'kotlin');
  assert.equal(detectLanguageFromPath('main.dart'), 'dart');
  assert.equal(detectLanguageFromPath('config.yaml'), 'yaml');
  assert.equal(detectLanguageFromPath('Dockerfile'), 'dockerfile');
  assert.equal(detectLanguageFromPath('CMakeLists.txt'), 'cmake');
  assert.equal(detectLanguageFromPath('nginx.conf'), 'nginx');
  assert.equal(detectLanguageFromPath('script.rb'), 'ruby');
  assert.equal(detectLanguageFromPath('style.scss'), 'scss');
  assert.equal(detectLanguageFromPath('main.zig'), 'zig');
  assert.equal(detectLanguageFromPath('kernel.glsl'), 'glsl');
  assert.equal(detectLanguageFromPath('schema.prisma'), 'prisma');
  assert.equal(detectLanguageFromPath('chip.sv'), 'verilog');
  assert.equal(detectLanguageFromPath('custom.xyz'), 'plaintext');
  assert.equal(normalizeFilePath('/src//a/../b.rs'), 'src/b.rs');
});

test('smart ZIP and folder import filters clutter, strips root wrapper, and picks entry file', () => {
  assert.equal(shouldIgnoreImportPath('node_modules/pkg/index.js'), true);
  assert.equal(shouldIgnoreImportPath('.git/config'), true);
  assert.equal(shouldIgnoreImportPath('__MACOSX/._index.html'), true);
  assert.equal(shouldIgnoreImportPath('project/../evil.js'), true);
  assert.equal(shouldIgnoreImportPath('src/index.ts'), false);
  assert.equal(isBinaryExtension('assets/logo.png'), true);
  assert.equal(isBinaryExtension('src/app.ts'), false);
  assert.equal(hasBinaryBytes('const x = 1;\nconsole.log(x);'), false);
  assert.equal(hasBinaryBytes('abc\0def'), true);

  const stripped = stripCommonRootFolder([
    { path: 'my-app-main/index.html', content: '<html/>' },
    { path: 'my-app-main/src/app.js', content: '' },
  ]);
  assert.equal(stripped.rootFolder, 'my-app-main');
  assert.deepEqual(
    stripped.items.map((i) => i.path),
    ['index.html', 'src/app.js']
  );

  const entry = pickBestEntryFile([
    { id: '1', path: 'README.md', content: '', language: 'markdown', updatedAt: 0 },
    { id: '2', path: 'src/util.ts', content: '', language: 'typescript', updatedAt: 0 },
    { id: '3', path: 'index.html', content: '', language: 'html', updatedAt: 0 },
  ]);
  assert.equal(entry, 'index.html');
});

test('universal live output renders HTML, JS, SVG, Markdown, CSV, JSON, SQL, and Python WASM', () => {
  const html = buildPreviewHtml([
    { id: '1', path: 'index.html', content: '<head><link rel="stylesheet" href="s.css"></head><body></body>', language: 'html', updatedAt: 0 },
    { id: '2', path: 's.css', content: 'body{color:blue}', language: 'css', updatedAt: 0 },
  ]);
  assert.ok(html.includes('body{color:blue}'));

  assert.ok(renderMarkdownToHtml('# Hello\n\n**bold** <script>alert(1)</script>').includes('<h1>Hello</h1>'));
  assert.ok(!renderMarkdownToHtml('<script>alert(1)</script>').includes('<script>'));

  const csvRows = parseDelimitedRows('name,role\n"Ali, A",dev', ',');
  assert.equal(csvRows.length, 2);
  assert.equal(csvRows[1][0], 'Ali, A');

  const sqlRes = runLocalSqlPreview(
    "CREATE TABLE users (id INT, name TEXT); INSERT INTO users VALUES (1, 'Sara'); SELECT name FROM users;"
  );
  assert.equal(sqlRes.length, 1);
  assert.deepEqual(sqlRes[0].rows, [['Sara']]);

  const svgOut = buildPreviewHtml(
    [{ id: '1', path: 'icon.svg', content: '<svg viewBox="0 0 10 10"></svg>', language: 'svg', updatedAt: 0 }],
    'icon.svg'
  );
  assert.ok(svgOut.includes('SVG Output'));

  const pyOut = buildPreviewHtml(
    [{ id: '1', path: 'main.py', content: 'print("hello")', language: 'python', updatedAt: 0 }],
    'main.py'
  );
  assert.ok(pyOut.includes('pyodide.js'));

  // Verify sandbox localStorage/history shims & defer DOMContentLoaded wrapper prevent web runtime errors
  const webOut = buildPreviewHtml([
    { id: '1', path: 'index.html', content: '<head><script src="app.js" defer></script></head><body><button id="b"></button></body>', language: 'html', updatedAt: 0 },
    { id: '2', path: 'app.js', content: 'localStorage.setItem("k","1");', language: 'javascript', updatedAt: 0 },
  ]);
  assert.ok(webOut.includes('makeMemStorage'), 'Sandbox localStorage shim missing');
  assert.ok(webOut.includes('DOMContentLoaded'), 'Defer script DOMContentLoaded wrapper missing');

  // Verify unlinked standalone JS runs directly even when index.html exists
  const standaloneOut = buildPreviewHtml(
    [
      { id: '1', path: 'index.html', content: '<head></head><body><h1>Site</h1></body>', language: 'html', updatedAt: 0 },
      { id: '2', path: 'calc.js', content: 'const x = await Promise.resolve(42); console.log(x);', language: 'javascript', updatedAt: 0 },
    ],
    'calc.js',
    'light'
  );
  assert.ok(standaloneOut.includes('Live JS Output'), 'Standalone JS should run directly');
  assert.ok(standaloneOut.includes('(async () => {'), 'Top-level await should be wrapped');
  assert.ok(standaloneOut.includes('#f8fafc'), 'Light theme background should apply');
});

test('supports 13 BYOK providers, API key cleanup, live model merge/filter, and multi-file extraction', () => {
  assert.ok(AI_PROVIDERS.length >= 13);
  for (const p of AI_PROVIDERS) {
    assert.ok(p.keyPlaceholder.length > 0, `Provider ${p.id} must have a keyPlaceholder`);
    if (p.id !== 'custom') {
      assert.ok(p.models.length > 0, `Provider ${p.id} must have preset models`);
      assert.ok(p.defaultModel, `Provider ${p.id} must have a defaultModel`);
    }
  }

  assert.equal(cleanApiKey('"Bearer sk-test-123"'), 'sk-test-123');
  assert.equal(cleanApiKey('Bearer'), '');

  const merged = mergeModelOptions(
    [
      { id: 'live-z', name: 'Live Z' },
      { id: 'live-b', name: 'Live B' },
      { id: 'live-b', name: 'Duplicate B' },
      { id: 'Live-a', name: 'Live A' },
    ],
    [{ id: 'preset-1', name: 'Preset 1' }]
  );
  assert.equal(merged.isLive, true);
  assert.equal(merged.list.length, 3);
  assert.deepEqual(merged.list.map((m) => m.id), ['Live-a', 'live-b', 'live-z']);
  assert.equal(filterModelOptions(merged.list, 'live-b').length, 1);

  const sample = [
    'Summary of changes',
    '### FILE: main.py',
    '```python',
    'print("ok")',
    '```',
    '### FILE: styles.css',
    '```css',
    'body { margin: 0; }',
    '```',
  ].join('\n');
  const parsed = extractFilesFromAiText(sample);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].path, 'main.py');
  assert.equal(parsed[1].path, 'styles.css');
});

test('analyzeFile detects syntax errors in JSON and JS', () => {
  const badJson: ProjectFile = { id: '1', path: 'a.json', content: '{ "x": }', language: 'json', updatedAt: 0 };
  assert.equal(analyzeFile(badJson)[0]?.severity, 'error');
  const badJs: ProjectFile = { id: '2', path: 'a.js', content: 'function f() { return 1;', language: 'javascript', updatedAt: 0 };
  assert.equal(analyzeFile(badJs)[0]?.severity, 'error');
});

test('formatter and terminal helpers work cleanly', () => {
  assert.equal(minifyCode('{ "a": 1 }', 'json'), '{"a":1}');
  assert.ok(sortJsonKeys('{"b":1,"a":2}', 2).indexOf('"a"') < sortJsonKeys('{"b":1,"a":2}', 2).indexOf('"b"'));
  assert.ok(formatCode('function x(){return 1;}', 'javascript', 2).includes('function x()'));

  const files: ProjectFile[] = [{ id: '1', path: 'app.js', content: 'console.log(1)', language: 'javascript', updatedAt: 0 }];
  assert.equal(evaluateTerminalCommand('run-all', files, 'app.js', []).action?.kind, 'run-all');
  assert.equal(evaluateTerminalCommand('touch main.rs', files, 'app.js', []).action?.kind, 'create');
});
