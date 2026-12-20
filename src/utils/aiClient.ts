import type {
  AiAdvancedOptions,
  AiProviderId,
  AiSlotConfig,
  AiTeamResultItem,
  LanguageId,
} from '../types/ide';
import type { ModelOption } from './providers';

// GitHub Pages hosts the static UI only. Point this at the separately deployed
// Node API (for example, the Render service described in render.yaml).
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
const IS_KODA_GITHUB_PAGES =
  import.meta.env.PROD && import.meta.env.BASE_URL.startsWith('/Koda-Studio/');

function apiEndpoint(path: string): string {
  if (IS_KODA_GITHUB_PAGES && !API_BASE_URL) {
    throw new Error(
      'Koda Studio AI is not connected yet. Deploy the API service, then set the GitHub Actions repository variable VITE_API_BASE_URL to its HTTPS URL and redeploy.'
    );
  }
  return `${API_BASE_URL}${path}`;
}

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
  const res = await fetch(apiEndpoint('/api/ai/team'), {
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
  const res = await fetch(apiEndpoint('/api/ai/models'), {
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
