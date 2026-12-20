export type ThemeMode = 'dark' | 'light';

export type LanguageId =
  | 'javascript' | 'typescript' | 'jsx' | 'tsx' | 'html' | 'css' | 'scss' | 'less' | 'stylus'
  | 'json' | 'python' | 'java' | 'c' | 'cpp' | 'csharp' | 'rust' | 'go' | 'php' | 'ruby'
  | 'swift' | 'kotlin' | 'dart' | 'sql' | 'graphql' | 'yaml' | 'toml' | 'xml' | 'svg'
  | 'markdown' | 'bash' | 'powershell' | 'lua' | 'r' | 'perl' | 'scala' | 'elixir' | 'haskell'
  | 'solidity' | 'dockerfile' | 'makefile' | 'ini' | 'csv' | 'plaintext'
  // Expanded languages
  | 'clojure' | 'cmake' | 'cobol' | 'coffeescript' | 'commonlisp' | 'crystal' | 'cypher'
  | 'd' | 'diff' | 'dtd' | 'dylan' | 'ebnf' | 'ecl' | 'eiffel' | 'elm' | 'erlang' | 'factor'
  | 'fcl' | 'forth' | 'fortran' | 'fsharp' | 'gas' | 'gherkin' | 'glsl' | 'groovy' | 'haxe'
  | 'http' | 'idl' | 'jinja2' | 'julia' | 'latex' | 'livescript' | 'mathematica' | 'matlab'
  | 'modelica' | 'nginx' | 'nsis' | 'objc' | 'ocaml' | 'oz' | 'pascal' | 'pegjs' | 'pig'
  | 'protobuf' | 'pug' | 'puppet' | 'q' | 'sas' | 'scheme' | 'sieve' | 'smalltalk' | 'sml'
  | 'sparql' | 'tcl' | 'terraform' | 'textile' | 'troff' | 'turtle' | 'vb' | 'vbscript'
  | 'velocity' | 'verilog' | 'vhdl' | 'wasm' | 'webidl' | 'xquery' | 'yacas' | 'z80'
  | 'zig' | 'nim' | 'prisma' | 'svelte' | 'vue' | 'astro' | 'bat' | 'nginxconf';

export interface ProjectFile {
  id: string;
  path: string;
  content: string;
  language: LanguageId;
  updatedAt: number;
}

export interface ProjectData {
  id: string;
  name: string;
  files: ProjectFile[];
  updatedAt: number;
}

export interface DiagnosticItem {
  id: string;
  filePath: string;
  line: number;
  column: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  source: string;
}

export interface TerminalEntry {
  id: string;
  type: 'command' | 'output' | 'error' | 'success' | 'info';
  text: string;
}

export interface ConsoleLogEntry {
  id: string;
  level: 'log' | 'warn' | 'error' | 'info';
  message: string;
  source: 'preview' | 'runner';
}

export type AiRole = 'coder' | 'fixer' | 'manager';

export type AiProviderId =
  | 'google'
  | 'openai'
  | 'anthropic'
  | 'groq'
  | 'openrouter'
  | 'deepseek'
  | 'mistral'
  | 'xai'
  | 'together'
  | 'fireworks'
  | 'cohere'
  | 'perplexity'
  | 'custom';

export interface AiSlotConfig {
  id: string;
  role: AiRole;
  enabled: boolean;
  provider: AiProviderId;
  model: string;
  apiKey: string;
  baseUrl?: string;
}

export interface AiTeamResultItem {
  slotId: string;
  role: AiRole;
  provider: string;
  model: string;
  text: string;
  durationMs: number;
  error?: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  prompt: string;
  results?: AiTeamResultItem[];
  attachedFiles?: string[];
  createdAt: number;
  mode?: 'single' | 'collab' | 'parallel';
}

export interface AiAdvancedOptions {
  temperature: number;
  maxTokens: number;
  customSystemPrompt: string;
  preset: 'default' | 'architect' | 'debugger' | 'security' | 'performance' | 'ui';
}

export interface AiContextFlags {
  includeActiveFile: boolean;
  includeSelection: boolean;
  includeAllFiles: boolean;
  includeDiagnostics: boolean;
  pinnedFiles: string[];
}

export interface ImportSummary {
  projectName: string;
  files: ProjectFile[];
  skippedCount: number;
  skippedSamples: string[];
  languages: Array<{ label: string; count: number }>;
  totalBytes: number;
  source: 'zip' | 'folder' | 'files';
}

export type BottomTab = 'terminal' | 'problems' | 'output';
export type CenterViewMode = 'editor' | 'split-preview' | 'preview';
export type PreviewViewport = 'desktop' | 'tablet' | 'mobile';

export interface EditorSettings {
  theme: ThemeMode;
  fontSize: number;
  tabSize: 2 | 4;
  wordWrap: boolean;
  lineNumbers: boolean;
  zenMode?: boolean;
}
