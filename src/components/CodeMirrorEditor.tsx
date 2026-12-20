import React, { useEffect, useRef } from 'react';
import {
  Compartment,
  EditorState,
  type Extension,
} from '@codemirror/state';
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  rectangularSelection,
} from '@codemirror/view';
import {
  StreamLanguage,
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { type Diagnostic, lintGutter, linter } from '@codemirror/lint';
import { oneDark } from '@codemirror/theme-one-dark';
// Keep only core everyday languages eager so initial load stays ultra-fast for 1,000+ concurrent users
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { sql } from '@codemirror/lang-sql';
import { xml } from '@codemirror/lang-xml';
import type { DiagnosticItem, LanguageId, ThemeMode } from '../types/ide';

export interface CodeMirrorHandle {
  focus: () => void;
  goToLine: (line: number) => void;
  insertAtCursor: (text: string) => void;
  getSelection: () => string;
  replaceSelection: (text: string) => void;
}

interface CodeMirrorEditorProps {
  fileKey: string;
  value: string;
  language: LanguageId;
  theme: ThemeMode;
  fontSize: number;
  tabSize: 2 | 4;
  wordWrap: boolean;
  showLineNumbers: boolean;
  diagnostics: DiagnosticItem[];
  onChange: (value: string) => void;
  onCursorChange: (line: number, col: number, selectedChars: number) => void;
  onSave: () => void;
  onRun: () => void;
  onRunAll: () => void;
  editorRef?: React.MutableRefObject<CodeMirrorHandle | null>;
}

const lazyLangCache = new Map<LanguageId, Extension>();

function getEagerLanguageExtension(language: LanguageId): Extension | null {
  switch (language) {
    case 'javascript': return javascript();
    case 'jsx': return javascript({ jsx: true });
    case 'typescript': return javascript({ typescript: true });
    case 'tsx': return javascript({ typescript: true, jsx: true });
    case 'python':
    case 'nim': return python();
    case 'html':
    case 'vue':
    case 'svelte':
    case 'astro': return html();
    case 'css':
    case 'less': return css();
    case 'json': return json();
    case 'markdown': return markdown();
    case 'sql':
    case 'graphql':
    case 'prisma': return sql();
    case 'xml':
    case 'svg': return xml();
    case 'plaintext': return [];
    default: return lazyLangCache.get(language) ?? null;
  }
}

async function loadLazyLanguageExtension(language: LanguageId): Promise<Extension> {
  const cached = lazyLangCache.get(language);
  if (cached) return cached;

  let ext: Extension = [];
  switch (language) {
    case 'c':
    case 'cpp':
    case 'solidity':
    case 'glsl':
    case 'zig': ext = (await import('@codemirror/lang-cpp')).cpp(); break;
    case 'java': ext = (await import('@codemirror/lang-java')).java(); break;
    case 'rust': ext = (await import('@codemirror/lang-rust')).rust(); break;
    case 'go': ext = (await import('@codemirror/lang-go')).go(); break;
    case 'php': ext = (await import('@codemirror/lang-php')).php(); break;
    case 'scss': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/sass')).sass); break;
    case 'stylus': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/stylus')).stylus); break;
    case 'objc': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/clike')).objectiveC); break;
    case 'csharp': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/clike')).csharp); break;
    case 'kotlin': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/clike')).kotlin); break;
    case 'dart': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/clike')).dart); break;
    case 'scala': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/clike')).scala); break;
    case 'ruby':
    case 'elixir': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/ruby')).ruby); break;
    case 'swift': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/swift')).swift); break;
    case 'yaml':
    case 'terraform': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/yaml')).yaml); break;
    case 'toml': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/toml')).toml); break;
    case 'bash':
    case 'makefile':
    case 'bat': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/shell')).shell); break;
    case 'powershell': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/powershell')).powerShell); break;
    case 'lua': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/lua')).lua); break;
    case 'r': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/r')).r); break;
    case 'perl': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/perl')).perl); break;
    case 'haskell': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/haskell')).haskell); break;
    case 'dockerfile': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/dockerfile')).dockerFile); break;
    case 'ini':
    case 'nginxconf': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/properties')).properties); break;
    case 'clojure': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/clojure')).clojure); break;
    case 'cmake': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/cmake')).cmake); break;
    case 'cobol': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/cobol')).cobol); break;
    case 'coffeescript': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/coffeescript')).coffeeScript); break;
    case 'commonlisp': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/commonlisp')).commonLisp); break;
    case 'crystal': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/crystal')).crystal); break;
    case 'cypher': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/cypher')).cypher); break;
    case 'd': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/d')).d); break;
    case 'diff': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/diff')).diff); break;
    case 'dtd': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/dtd')).dtd); break;
    case 'dylan': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/dylan')).dylan); break;
    case 'ebnf': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/ebnf')).ebnf); break;
    case 'ecl': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/ecl')).ecl); break;
    case 'eiffel': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/eiffel')).eiffel); break;
    case 'elm': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/elm')).elm); break;
    case 'erlang': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/erlang')).erlang); break;
    case 'factor': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/factor')).factor); break;
    case 'fcl': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/fcl')).fcl); break;
    case 'forth': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/forth')).forth); break;
    case 'fortran': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/fortran')).fortran); break;
    case 'fsharp': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/mllike')).fSharp); break;
    case 'ocaml': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/mllike')).oCaml); break;
    case 'sml': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/mllike')).sml); break;
    case 'gas': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/gas')).gas); break;
    case 'gherkin': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/gherkin')).gherkin); break;
    case 'groovy': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/groovy')).groovy); break;
    case 'haxe': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/haxe')).haxe); break;
    case 'http': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/http')).http); break;
    case 'idl': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/idl')).idl); break;
    case 'jinja2': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/jinja2')).jinja2); break;
    case 'julia': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/julia')).julia); break;
    case 'latex': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/stex')).stex); break;
    case 'livescript': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/livescript')).liveScript); break;
    case 'mathematica': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/mathematica')).mathematica); break;
    case 'matlab': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/octave')).octave); break;
    case 'modelica': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/modelica')).modelica); break;
    case 'nginx': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/nginx')).nginx); break;
    case 'nsis': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/nsis')).nsis); break;
    case 'oz': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/oz')).oz); break;
    case 'pascal': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/pascal')).pascal); break;
    case 'pegjs': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/pegjs')).pegjs); break;
    case 'pig': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/pig')).pig); break;
    case 'protobuf': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/protobuf')).protobuf); break;
    case 'pug': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/pug')).pug); break;
    case 'puppet': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/puppet')).puppet); break;
    case 'q': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/q')).q); break;
    case 'sas': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/sas')).sas); break;
    case 'scheme': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/scheme')).scheme); break;
    case 'sieve': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/sieve')).sieve); break;
    case 'smalltalk': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/smalltalk')).smalltalk); break;
    case 'sparql': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/sparql')).sparql); break;
    case 'tcl': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/tcl')).tcl); break;
    case 'textile': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/textile')).textile); break;
    case 'troff': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/troff')).troff); break;
    case 'turtle': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/turtle')).turtle); break;
    case 'vb': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/vb')).vb); break;
    case 'vbscript': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/vbscript')).vbScript); break;
    case 'velocity': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/velocity')).velocity); break;
    case 'verilog': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/verilog')).verilog); break;
    case 'vhdl': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/vhdl')).vhdl); break;
    case 'wasm': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/wast')).wast); break;
    case 'webidl': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/webidl')).webIDL); break;
    case 'xquery': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/xquery')).xQuery); break;
    case 'yacas': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/yacas')).yacas); break;
    case 'z80': ext = StreamLanguage.define((await import('@codemirror/legacy-modes/mode/z80')).z80); break;
    default: ext = [];
  }
  lazyLangCache.set(language, ext);
  return ext;
}

export const CodeMirrorEditor = React.memo(function CodeMirrorEditor({
  fileKey,
  value,
  language,
  theme,
  fontSize,
  tabSize,
  wordWrap,
  showLineNumbers,
  diagnostics,
  onChange,
  onCursorChange,
  onSave,
  onRun,
  onRunAll,
  editorRef,
}: CodeMirrorEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const langComp = useRef(new Compartment());
  const themeComp = useRef(new Compartment());
  const wrapComp = useRef(new Compartment());
  const lineNumComp = useRef(new Compartment());
  const indentComp = useRef(new Compartment());
  const fontComp = useRef(new Compartment());
  const callbacksRef = useRef({ onChange, onCursorChange, onSave, onRun, onRunAll });
  callbacksRef.current = { onChange, onCursorChange, onSave, onRun, onRunAll };
  const diagRef = useRef<DiagnosticItem[]>(diagnostics);
  diagRef.current = diagnostics;
  const suppressChangeRef = useRef(false);

  useEffect(() => {
    if (!containerRef.current) return;

    const customLinter = linter(
      (view) => {
        const out: Diagnostic[] = [];
        for (const d of diagRef.current) {
          const lineNum = Math.min(Math.max(1, d.line), view.state.doc.lines);
          const lineObj = view.state.doc.line(lineNum);
          const from = Math.min(lineObj.to, lineObj.from + Math.max(0, d.column - 1));
          const to = Math.min(lineObj.to, Math.max(from + 1, lineObj.to));
          out.push({ from, to, severity: d.severity, message: d.message });
        }
        return out;
      },
      { delay: 400 }
    );

    const initialLang = getEagerLanguageExtension(language) ?? [];

    const state = EditorState.create({
      doc: value,
      extensions: [
        highlightSpecialChars(),
        history(),
        foldGutter(),
        drawSelection(),
        EditorState.allowMultipleSelections.of(true),
        indentOnInput(),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        bracketMatching(),
        closeBrackets(),
        autocompletion(),
        rectangularSelection(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        highlightSelectionMatches(),
        lintGutter(),
        langComp.current.of(initialLang),
        themeComp.current.of(theme === 'dark' ? oneDark : []),
        wrapComp.current.of(wordWrap ? EditorView.lineWrapping : []),
        lineNumComp.current.of(showLineNumbers ? lineNumbers() : []),
        indentComp.current.of([EditorState.tabSize.of(tabSize), indentUnit.of(' '.repeat(tabSize))]),
        fontComp.current.of(
          EditorView.theme({
            '&': { fontSize: `${fontSize}px` },
            '.cm-content': { padding: '10px 0' },
          })
        ),
        customLinter,
        keymap.of([
          { key: 'Mod-s', preventDefault: true, run: () => { callbacksRef.current.onSave(); return true; } },
          { key: 'Mod-Enter', preventDefault: true, run: () => { callbacksRef.current.onRun(); return true; } },
          { key: 'Mod-Shift-Enter', preventDefault: true, run: () => { callbacksRef.current.onRunAll(); return true; } },
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...foldKeymap,
          ...completionKeymap,
          indentWithTab,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !suppressChangeRef.current) {
            callbacksRef.current.onChange(update.state.doc.toString());
          }
          if (update.selectionSet || update.docChanged) {
            const main = update.state.selection.main;
            const lineObj = update.state.doc.lineAt(main.head);
            const selectedChars = Math.abs(main.to - main.from);
            callbacksRef.current.onCursorChange(lineObj.number, main.head - lineObj.from + 1, selectedChars);
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: containerRef.current });
    viewRef.current = view;

    if (editorRef) {
      editorRef.current = {
        focus: () => view.focus(),
        goToLine: (line: number) => {
          const safeLine = Math.min(Math.max(1, line), view.state.doc.lines);
          const info = view.state.doc.line(safeLine);
          view.dispatch({ selection: { anchor: info.from }, scrollIntoView: true });
          view.focus();
        },
        insertAtCursor: (text: string) => {
          const main = view.state.selection.main;
          view.dispatch({
            changes: { from: main.from, to: main.to, insert: text },
            selection: { anchor: main.from + text.length },
            scrollIntoView: true,
          });
          view.focus();
        },
        getSelection: () => {
          const main = view.state.selection.main;
          return main.from === main.to ? '' : view.state.sliceDoc(main.from, main.to);
        },
        replaceSelection: (text: string) => {
          const main = view.state.selection.main;
          view.dispatch({
            changes: { from: main.from, to: main.to, insert: text },
            scrollIntoView: true,
          });
          view.focus();
        },
      };
    }

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileKey]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      suppressChangeRef.current = true;
      view.dispatch({ changes: { from: 0, to: current.length, insert: value } });
      suppressChangeRef.current = false;
    }
  }, [value]);

  // Lazy-load non-core grammars on demand and cache them
  useEffect(() => {
    let cancelled = false;
    const eager = getEagerLanguageExtension(language);
    if (eager !== null) {
      viewRef.current?.dispatch({ effects: langComp.current.reconfigure(eager) });
      return;
    }
    void loadLazyLanguageExtension(language).then((ext) => {
      if (!cancelled && viewRef.current) {
        viewRef.current.dispatch({ effects: langComp.current.reconfigure(ext) });
      }
    }).catch(() => {
      /* fallback safely to plain highlighting */
    });
    return () => { cancelled = true; };
  }, [language]);

  useEffect(() => { viewRef.current?.dispatch({ effects: themeComp.current.reconfigure(theme === 'dark' ? oneDark : []) }); }, [theme]);
  useEffect(() => { viewRef.current?.dispatch({ effects: wrapComp.current.reconfigure(wordWrap ? EditorView.lineWrapping : []) }); }, [wordWrap]);
  useEffect(() => { viewRef.current?.dispatch({ effects: lineNumComp.current.reconfigure(showLineNumbers ? lineNumbers() : []) }); }, [showLineNumbers]);
  useEffect(() => { viewRef.current?.dispatch({ effects: indentComp.current.reconfigure([EditorState.tabSize.of(tabSize), indentUnit.of(' '.repeat(tabSize))]) }); }, [tabSize]);
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: fontComp.current.reconfigure(EditorView.theme({ '&': { fontSize: `${fontSize}px` }, '.cm-content': { padding: '10px 0' } })),
    });
  }, [fontSize]);

  return <div ref={containerRef} data-testid="code-editor" className="h-full w-full overflow-hidden bg-[var(--bg-editor)]" />;
});
