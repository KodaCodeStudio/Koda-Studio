import type { AiProviderId, AiRole, AiSlotConfig } from '../types/ide';

export interface ModelOption {
  id: string;
  name: string;
  tag?: string;
}

export interface ProviderMeta {
  id: AiProviderId;
  label: string;
  keyPlaceholder: string;
  needsBaseUrl?: boolean;
  defaultModel: string;
  models: ModelOption[];
}

export const AI_PROVIDERS: ProviderMeta[] = [
  {
    id: 'google',
    label: 'Google Gemini',
    keyPlaceholder: 'AIza...',
    defaultModel: 'gemini-2.5-flash',
    models: [
      { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', tag: 'Fast' },
      { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', tag: 'Reasoning' },
      { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash', tag: 'Balanced' },
      { id: 'gemini-2.0-flash-lite', name: 'Gemini 2.0 Flash Lite', tag: 'Lite' },
      { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro', tag: '1M ctx' },
      { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash', tag: 'Fast' },
    ],
  },
  {
    id: 'openai',
    label: 'OpenAI',
    keyPlaceholder: 'sk-...',
    defaultModel: 'gpt-4o',
    models: [
      { id: 'gpt-4o', name: 'GPT-4o', tag: 'Flagship' },
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini', tag: 'Fast' },
      { id: 'gpt-4.1', name: 'GPT-4.1', tag: 'Coding' },
      { id: 'gpt-4.1-mini', name: 'GPT-4.1 Mini', tag: 'Fast' },
      { id: 'o3-mini', name: 'o3-mini', tag: 'Reasoning' },
      { id: 'o1', name: 'o1', tag: 'Reasoning' },
      { id: 'o1-mini', name: 'o1-mini', tag: 'Fast' },
      { id: 'gpt-4-turbo', name: 'GPT-4 Turbo', tag: '128k' },
    ],
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    keyPlaceholder: 'sk-ant-...',
    defaultModel: 'claude-3-7-sonnet-20250219',
    models: [
      { id: 'claude-3-7-sonnet-20250219', name: 'Claude 3.7 Sonnet', tag: 'Thinking' },
      { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', tag: 'Coding' },
      { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku', tag: 'Fast' },
      { id: 'claude-3-opus-20240229', name: 'Claude 3 Opus', tag: 'Deep' },
    ],
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    keyPlaceholder: 'sk-...',
    defaultModel: 'deepseek-chat',
    models: [
      { id: 'deepseek-chat', name: 'DeepSeek V3', tag: 'General' },
      { id: 'deepseek-reasoner', name: 'DeepSeek R1', tag: 'Reasoning' },
      { id: 'deepseek-coder', name: 'DeepSeek Coder', tag: 'Coding' },
    ],
  },
  {
    id: 'groq',
    label: 'Groq',
    keyPlaceholder: 'gsk_...',
    defaultModel: 'llama-3.3-70b-versatile',
    models: [
      { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B', tag: 'Fast' },
      { id: 'deepseek-r1-distill-llama-70b', name: 'DeepSeek R1 70B', tag: 'Reasoning' },
      { id: 'qwen-2.5-coder-32b', name: 'Qwen 2.5 Coder 32B', tag: 'Coding' },
      { id: 'llama-3.1-8b-instant', name: 'Llama 3.1 8B', tag: 'Instant' },
    ],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    keyPlaceholder: 'sk-or-...',
    defaultModel: 'openrouter/auto',
    models: [
      { id: 'openrouter/auto', name: 'OpenRouter Auto', tag: 'Auto' },
      { id: 'anthropic/claude-3.7-sonnet', name: 'Claude 3.7 Sonnet' },
      { id: 'openai/gpt-4o', name: 'GPT-4o' },
      { id: 'deepseek/deepseek-r1', name: 'DeepSeek R1' },
      { id: 'deepseek/deepseek-chat', name: 'DeepSeek V3' },
      { id: 'google/gemini-2.5-pro-preview', name: 'Gemini 2.5 Pro' },
      { id: 'qwen/qwen-2.5-coder-32b-instruct', name: 'Qwen 2.5 Coder 32B' },
    ],
  },
  {
    id: 'mistral',
    label: 'Mistral AI',
    keyPlaceholder: 'API key',
    defaultModel: 'codestral-latest',
    models: [
      { id: 'codestral-latest', name: 'Codestral Latest', tag: 'Coding' },
      { id: 'mistral-large-latest', name: 'Mistral Large' },
      { id: 'mistral-small-latest', name: 'Mistral Small', tag: 'Fast' },
    ],
  },
  {
    id: 'xai',
    label: 'xAI Grok',
    keyPlaceholder: 'xai-...',
    defaultModel: 'grok-2-1212',
    models: [
      { id: 'grok-2-1212', name: 'Grok 2' },
      { id: 'grok-2-vision-1212', name: 'Grok 2 Vision' },
    ],
  },
  {
    id: 'together',
    label: 'Together AI',
    keyPlaceholder: 'API key',
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    models: [
      { id: 'meta-llama/Llama-3.3-70B-Instruct-Turbo', name: 'Llama 3.3 70B Turbo' },
      { id: 'Qwen/Qwen2.5-Coder-32B-Instruct', name: 'Qwen 2.5 Coder 32B' },
      { id: 'deepseek-ai/DeepSeek-R1', name: 'DeepSeek R1' },
    ],
  },
  {
    id: 'fireworks',
    label: 'Fireworks AI',
    keyPlaceholder: 'fw_...',
    defaultModel: 'accounts/fireworks/models/deepseek-r1',
    models: [
      { id: 'accounts/fireworks/models/deepseek-r1', name: 'DeepSeek R1' },
      { id: 'accounts/fireworks/models/deepseek-v3', name: 'DeepSeek V3' },
      { id: 'accounts/fireworks/models/llama-v3p3-70b-instruct', name: 'Llama 3.3 70B' },
    ],
  },
  {
    id: 'cohere',
    label: 'Cohere',
    keyPlaceholder: 'API key',
    defaultModel: 'command-r-plus-08-2024',
    models: [
      { id: 'command-r-plus-08-2024', name: 'Command R+' },
      { id: 'command-r-08-2024', name: 'Command R' },
    ],
  },
  {
    id: 'perplexity',
    label: 'Perplexity',
    keyPlaceholder: 'pplx-...',
    defaultModel: 'sonar-pro',
    models: [
      { id: 'sonar-reasoning-pro', name: 'Sonar Reasoning Pro' },
      { id: 'sonar-pro', name: 'Sonar Pro' },
      { id: 'sonar', name: 'Sonar' },
    ],
  },
  {
    id: 'custom',
    label: 'Custom OpenAI URL',
    keyPlaceholder: 'API key',
    needsBaseUrl: true,
    defaultModel: '',
    models: [],
  },
];

export const ROLE_META: Record<AiRole, { title: string; short: string; roleNote: string }> = {
  coder: {
    title: 'AI 1 · Coder',
    short: 'Coder',
    roleNote: 'Writes complete code',
  },
  fixer: {
    title: 'AI 2 · Fixer',
    short: 'Fixer',
    roleNote: 'Reviews & fixes bugs',
  },
  manager: {
    title: 'AI 3 · Manager',
    short: 'Manager',
    roleNote: 'Merges & finalizes files',
  },
};

export const DEFAULT_AI_SLOTS: AiSlotConfig[] = [
  {
    id: 'slot-1',
    role: 'coder',
    enabled: true,
    provider: 'google',
    model: 'gemini-2.5-flash',
    apiKey: '',
  },
  {
    id: 'slot-2',
    role: 'fixer',
    enabled: false,
    provider: 'openai',
    model: 'gpt-4o',
    apiKey: '',
  },
  {
    id: 'slot-3',
    role: 'manager',
    enabled: false,
    provider: 'anthropic',
    model: 'claude-3-7-sonnet-20250219',
    apiKey: '',
  },
];

export function getProviderMeta(id: AiProviderId): ProviderMeta {
  return AI_PROVIDERS.find((p) => p.id === id) ?? AI_PROVIDERS[0];
}

export function mergeModelOptions(
  liveModels: ModelOption[] | undefined,
  fallbackModels: ModelOption[]
): { list: ModelOption[]; isLive: boolean } {
  const sortAZ = (items: ModelOption[]) =>
    items.sort((a, b) => a.id.localeCompare(b.id, undefined, { sensitivity: 'base' }));

  if (liveModels && liveModels.length > 0) {
    const seen = new Set<string>();
    const out: ModelOption[] = [];
    for (const m of liveModels) {
      const id = m.id.trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, name: m.name?.trim() || id });
    }
    return { list: sortAZ(out), isLive: true };
  }
  return { list: sortAZ([...fallbackModels]), isLive: false };
}

export function filterModelOptions(models: ModelOption[], query: string): ModelOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return models;
  return models.filter(
    (m) =>
      m.id.toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q) ||
      (m.tag ? m.tag.toLowerCase().includes(q) : false)
  );
}

export interface ParsedAiFile {
  path: string;
  content: string;
}

/**
 * Extracts files from `### FILE: path/name.ext` or `FILE: path/name.ext`
 * headers followed by fenced code blocks.
 */
export function extractFilesFromAiText(text: string): ParsedAiFile[] {
  const files: ParsedAiFile[] = [];
  const headerRegex = /(?:^|\n)(?:#+\s*)?FILE:\s*`?([^\n`]+?)`?\s*\n```[\w+-]*\n([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = headerRegex.exec(text)) !== null) {
    const rawPath = match[1].trim().replace(/^\/+/, '');
    if (rawPath && !rawPath.includes('..')) {
      files.push({ path: rawPath, content: match[2].replace(/\n$/, '') + '\n' });
    }
  }
  return files;
}

export function extractFirstCodeBlock(text: string): string | null {
  const match = text.match(/```[\w+-]*\n([\s\S]*?)```/);
  return match ? match[1].replace(/\n$/, '') + '\n' : null;
}
