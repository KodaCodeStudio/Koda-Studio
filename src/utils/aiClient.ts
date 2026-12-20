import type {
  AiAdvancedOptions,
  AiProviderId,
  AiSlotConfig,
  AiTeamResultItem,
  LanguageId,
} from '../types/ide';
import type { ModelOption } from './providers';

export function cleanApiKey(raw: string): string {
  let key = (raw || '')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[\r\n\t]/g, '')
    .trim();

  let prev = '';
  while (key !== prev) {
    prev = key;
    if (
      (key.startsWith('"') && key.endsWith('"')) ||
      (key.startsWith("'") && key.endsWith("'"))
    ) {
      key = key.slice(1, -1).trim();
    }
    if (/^bearer\s+/i.test(key)) {
      key = key.replace(/^bearer\s+/i, '').trim();
    }
  }
  key = key.replace(/[^\x21-\x7E]/g, '');
  return /^bearer$/i.test(key) ? '' : key;
}

export interface RequestAiTeamParams {
  prompt: string;
  code: string;
  fileName: string;
  language: LanguageId;
  projectFiles: string[];
  extraFiles?: Array<{ path: string; content: string }>;
  selection?: string;
  diagnosticsText?: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  options?: Partial<AiAdvancedOptions>;
  slots: AiSlotConfig[];
  mode: 'collab' | 'parallel';
  signal?: AbortSignal;
}

export async function requestAiTeam(
  params: RequestAiTeamParams
): Promise<{ results: AiTeamResultItem[]; mode: string }> {
  const { signal, ...rest } = params;
  const sanitizedSlots = rest.slots.map((s) => ({
    ...s,
    apiKey: cleanApiKey(s.apiKey),
  }));
  const res = await fetch('/api/ai/team', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...rest, slots: sanitizedSlots }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    results?: AiTeamResultItem[];
    mode?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return { results: data.results ?? [], mode: data.mode ?? params.mode };
}

export async function fetchProviderModels(params: {
  provider: AiProviderId;
  apiKey: string;
  baseUrl?: string;
}): Promise<ModelOption[]> {
  const res = await fetch('/api/ai/models', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...params,
      apiKey: cleanApiKey(params.apiKey),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    models?: ModelOption[];
  };
  if (!res.ok) {
    throw new Error(data.error || `Failed to load models (${res.status}).`);
  }
  return Array.isArray(data.models) ? data.models : [];
}
