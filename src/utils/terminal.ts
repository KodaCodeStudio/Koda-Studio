import type { DiagnosticItem, ProjectFile } from '../types/ide';

export interface TerminalCommandResult {
  outputs: Array<{ type: 'output' | 'error' | 'success' | 'info'; text: string }>;
  clear?: boolean;
  action?:
    | { kind: 'open'; path: string }
    | { kind: 'create'; path: string }
    | { kind: 'delete'; path: string }
    | { kind: 'rename'; from: string; to: string }
    | { kind: 'theme'; mode: 'dark' | 'light' }
    | { kind: 'export-zip' }
    | { kind: 'run'; path?: string }
    | { kind: 'run-all' }
    | { kind: 'preview' }
    | { kind: 'format'; path?: string };
}

export const TERMINAL_COMMANDS = [
  'help', 'ls', 'cat', 'touch', 'rm', 'mv', 'open', 'grep', 'run', 'run-all', 'format', 'check', 'preview', 'theme', 'zip', 'clear',
];

export function evaluateTerminalCommand(
  rawInput: string,
  files: ProjectFile[],
  activeFilePath: string | null,
  diagnostics: DiagnosticItem[]
): TerminalCommandResult {
  const input = rawInput.trim();
  if (!input) return { outputs: [] };

  const spaceIdx = input.indexOf(' ');
  const cmd = (spaceIdx === -1 ? input : input.slice(0, spaceIdx)).toLowerCase();
  const argStr = spaceIdx === -1 ? '' : input.slice(spaceIdx + 1).trim();
  const args = argStr ? argStr.split(/\s+/) : [];

  switch (cmd) {
    case 'clear':
    case 'cls':
      return { outputs: [], clear: true };

    case 'help':
      return {
        outputs: [{
          type: 'info',
          text: 'ls | cat <f> | touch <f> | rm <f> | mv <a> <b> | open <f> | grep <q> | run [f] | run-all | format | check | preview | theme dark|light | zip | clear',
        }],
      };

    case 'ls':
      return {
        outputs: [{ type: 'output', text: files.map((f) => f.path).sort().join('  ') || '(empty)' }],
      };

    case 'cat': {
      const target = args[0] || activeFilePath;
      const file = files.find((f) => f.path.toLowerCase() === (target || '').toLowerCase());
      if (!file) return { outputs: [{ type: 'error', text: `Not found: ${target || ''}` }] };
      return { outputs: [{ type: 'output', text: file.content }] };
    }

    case 'touch':
      if (!args[0]) return { outputs: [{ type: 'error', text: 'Usage: touch <file.ext>' }] };
      return { outputs: [{ type: 'success', text: `+ ${args[0]}` }], action: { kind: 'create', path: args[0] } };

    case 'rm':
      if (!args[0]) return { outputs: [{ type: 'error', text: 'Usage: rm <file>' }] };
      return { outputs: [{ type: 'success', text: `- ${args[0]}` }], action: { kind: 'delete', path: args[0] } };

    case 'mv':
      if (args.length < 2) return { outputs: [{ type: 'error', text: 'Usage: mv <old> <new>' }] };
      return { outputs: [{ type: 'success', text: `${args[0]} → ${args[1]}` }], action: { kind: 'rename', from: args[0], to: args[1] } };

    case 'open':
      if (!args[0]) return { outputs: [{ type: 'error', text: 'Usage: open <file>' }] };
      return { outputs: [], action: { kind: 'open', path: args[0] } };

    case 'grep': {
      if (!argStr) return { outputs: [{ type: 'error', text: 'Usage: grep <text>' }] };
      const needle = argStr.toLowerCase();
      const hits: string[] = [];
      for (const f of files) {
        f.content.split('\n').forEach((line, i) => {
          if (line.toLowerCase().includes(needle) && hits.length < 30) {
            hits.push(`${f.path}:${i + 1}: ${line.trim()}`);
          }
        });
      }
      return { outputs: [{ type: 'output', text: hits.join('\n') || '0 matches' }] };
    }

    case 'check':
    case 'lint':
      if (diagnostics.length === 0) return { outputs: [{ type: 'success', text: '0 errors' }] };
      return {
        outputs: [{
          type: 'output',
          text: diagnostics.slice(0, 20).map((d) => `${d.filePath}:${d.line} [${d.severity}] ${d.message}`).join('\n'),
        }],
      };

    case 'run':
    case 'node':
      return { outputs: [], action: { kind: 'run', path: args[0] } };

    case 'run-all':
      return { outputs: [], action: { kind: 'run-all' } };

    case 'format':
      return { outputs: [], action: { kind: 'format', path: args[0] } };

    case 'preview':
      return { outputs: [], action: { kind: 'preview' } };

    case 'theme': {
      const m = args[0]?.toLowerCase();
      if (m !== 'dark' && m !== 'light') return { outputs: [{ type: 'error', text: 'theme dark | light' }] };
      return { outputs: [{ type: 'success', text: `Theme: ${m}` }], action: { kind: 'theme', mode: m } };
    }

    case 'zip':
    case 'export-zip':
      return { outputs: [], action: { kind: 'export-zip' } };

    default:
      return { outputs: [{ type: 'error', text: `Unknown: ${cmd}` }] };
  }
}
