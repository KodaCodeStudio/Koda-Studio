export interface AgentSlotInput {
  id: string;
  provider: string;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  role: 'coder' | 'fixer' | 'manager';
  enabled: boolean;
}

export interface LiveModelEntry {
  id: string;
  name: string;
}

export interface AiSlotResult {
  slotId: string;
  role: 'coder' | 'fixer' | 'manager';
  provider: string;
  model: string;
  text: string;
  durationMs: number;
  error?: string;
}

export interface AiGenerationOptions {
  temperature?: number;
  maxTokens?: number;
  customSystemPrompt?: string;
}

export interface AiHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export const REQUEST_TIMEOUT_MS = 45_000;
export const MODELS_TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 3;
const MAX_MODEL_PAGES = 25;

export const OPENAI_COMPAT_BASES: Record<string, string> = {
  openai: 'https://api.openai.com/v1',
  groq: 'https://api.groq.com/openai/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  deepseek: 'https://api.deepseek.com/v1',
  mistral: 'https://api.mistral.ai/v1',
  xai: 'https://api.x.ai/v1',
  together: 'https://api.together.xyz/v1',
  fireworks: 'https://api.fireworks.ai/inference/v1',
  perplexity: 'https://api.perplexity.ai',
};

export const ROLE_PROMPTS: Record<'coder' | 'fixer' | 'manager', string> = {
  coder: [
    'You are AI #1 (Lead Coder) in a 3-AI engineering team.',
    'Write complete, clean, working code solving the user request in the exact requested language(s).',
    'When returning files, put each file in a fenced code block starting with the filename comment or header line: `### FILE: path/to/file.ext`.',
    'Be direct, complete, and zero fluff.',
  ].join(' '),
  fixer: [
    'You are AI #2 (Reviewer & Bug Fixer) in a 3-AI engineering team.',
    'Inspect the request and AI #1 code (if present). Catch syntax bugs, edge cases, missing imports, logic errors, security issues, and performance problems.',
    'Return concise bullet fixes followed by the improved complete code using `### FILE: path/to/file.ext` headers before fenced code blocks.',
  ].join(' '),
  manager: [
    'You are AI #3 (Team Manager & Final Architect) in a 3-AI engineering team.',
    'You oversee AI #1 (Coder) and AI #2 (Reviewer/Fixer) AND contribute your own improvements directly.',
    'Reconcile any conflicts, ensure every requirement is 100% satisfied, polish structure, and output the FINAL production-ready result.',
    'Always put every final file right under a `### FILE: path/to/file.ext` line followed by a fenced code block so the IDE can apply all files in one click.',
  ].join(' '),
};

export function clampString(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  return v.length > max ? v.slice(0, max) : v;
}

export function defaultModelFor(provider: string): string {
  switch (provider) {
    case 'google': return 'gemini-2.5-flash';
    case 'openai': return 'gpt-4o';
    case 'anthropic': return 'claude-3-7-sonnet-20250219';
    case 'groq': return 'llama-3.3-70b-versatile';
    case 'openrouter': return 'openrouter/auto';
    case 'deepseek': return 'deepseek-reasoner';
    case 'mistral': return 'codestral-latest';
    case 'xai': return 'grok-2-1212';
    case 'together': return 'meta-llama/Llama-3.3-70B-Instruct-Turbo';
    case 'fireworks': return 'accounts/fireworks/models/deepseek-r1';
    case 'cohere': return 'command-r-plus-08-2024';
    case 'perplexity': return 'sonar-reasoning-pro';
    default: return 'gemini-2.5-flash';
  }
}

/**
 * Strips invisible/control/zero-width characters, surrounding quotes,
 * accidental leading "Bearer " prefixes, and whitespace so HTTP auth headers
 * are never corrupted or dropped.
 */
export function sanitizeApiKey(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let key = clampString(raw, 500)
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[\r\n\t]/g, '')
    .trim();

  // Repeatedly strip matching quotes and accidental leading "Bearer " prefixes in any order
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

  // Strip any remaining non-printable ASCII control chars that break fetch headers
  key = key.replace(/[^\x21-\x7E]/g, '');
  if (/^bearer$/i.test(key)) return '';
  return key;
}

export function redactSecret(text: string, secret?: string): string {
  if (!text) return '';
  let out = text;
  if (secret && secret.length >= 8) {
    out = out.split(secret).join('[redacted]');
  }
  return out;
}

export function detectKeyMismatchHint(provider: string, apiKey: string): string | null {
  if (!apiKey) return null;
  if (apiKey.startsWith('sk-or-') && provider !== 'openrouter' && provider !== 'custom') {
    return 'This looks like an OpenRouter key (sk-or-...). Select OpenRouter as the provider.';
  }
  if (apiKey.startsWith('AIza') && provider !== 'google' && provider !== 'custom') {
    return 'This looks like a Google Gemini key (AIza...). Select Google Gemini as the provider.';
  }
  if (apiKey.startsWith('sk-ant-') && provider !== 'anthropic' && provider !== 'custom') {
    return 'This looks like an Anthropic key (sk-ant-...). Select Anthropic Claude as the provider.';
  }
  if (apiKey.startsWith('gsk_') && provider !== 'groq' && provider !== 'custom') {
    return 'This looks like a Groq key (gsk_...). Select Groq as the provider.';
  }
  if (apiKey.startsWith('pplx-') && provider !== 'perplexity' && provider !== 'custom') {
    return 'This looks like a Perplexity key (pplx-...). Select Perplexity as the provider.';
  }
  if (apiKey.startsWith('xai-') && provider !== 'xai' && provider !== 'custom') {
    return 'This looks like an xAI key (xai-...). Select xAI Grok as the provider.';
  }
  if (apiKey.startsWith('fw_') && provider !== 'fireworks' && provider !== 'custom') {
    return 'This looks like a Fireworks key (fw_...). Select Fireworks AI as the provider.';
  }
  return null;
}

function isBlockedIpv4Parts(a: number, b: number, c: number, d: number): boolean {
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // Carrier-grade NAT
  if (a >= 224) return true; // Multicast / reserved
  void c;
  void d;
  return false;
}

export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === 'ip6-localhost' ||
    host === 'ip6-loopback' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  // IPv6 loopback, unspecified, link-local, unique-local, and IPv4-mapped loopback/private
  if (host.includes(':')) {
    if (host === '::' || host === '::1' || host === '0:0:0:0:0:0:0:1') return true;
    if (/^fe[89ab][0-9a-f]:/i.test(host) || /^f[cd][0-9a-f]{2}:/i.test(host)) return true;
    const mapped = host.match(/^::ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/i);
    if (mapped) {
      return isBlockedIpv4Parts(
        Number(mapped[1]),
        Number(mapped[2]),
        Number(mapped[3]),
        Number(mapped[4])
      );
    }
    const mappedHex = host.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
    if (mappedHex) {
      const hi = parseInt(mappedHex[1], 16);
      const lo = parseInt(mappedHex[2], 16);
      return isBlockedIpv4Parts((hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff);
    }
    return false;
  }

  // Dotted IPv4
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const parts = [ipv4[1], ipv4[2], ipv4[3], ipv4[4]].map(Number);
    if (parts.some((n) => n < 0 || n > 255)) return true;
    return isBlockedIpv4Parts(parts[0], parts[1], parts[2], parts[3]);
  }

  // Decimal / hex single-integer IPv4 (e.g. 2130706433 or 0x7f000001)
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(host)) {
    const num = Number(host);
    if (!Number.isFinite(num) || num < 0 || num > 0xffffffff) return true;
    return isBlockedIpv4Parts(
      (num >>> 24) & 0xff,
      (num >>> 16) & 0xff,
      (num >>> 8) & 0xff,
      num & 0xff
    );
  }

  return false;
}

export function validateExternalUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Custom provider requires a Base URL.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid custom provider URL.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Provider URL must use https:// or http://.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Provider URL must not include embedded credentials.');
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new Error('Private or loopback provider URLs are blocked for security.');
  }
  return parsed.toString().replace(/\/+$/, '');
}

export function normalizeBaseUrl(rawUrl: string): string {
  const validated = validateExternalUrl(rawUrl);
  return validated
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/models$/i, '')
    .replace(/\/+$/, '');
}

function isOpenRouterUrl(urlStr: string): boolean {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    return host === 'openrouter.ai' || host.endsWith('.openrouter.ai');
  } catch {
    return false;
  }
}

export function resolveChatEndpoint(
  provider: string,
  rawBaseUrl?: string
): { endpoint: string; baseUrl: string; isOpenRouterHost: boolean } {
  let baseUrl = OPENAI_COMPAT_BASES[provider];
  if (provider === 'custom') {
    if (!rawBaseUrl?.trim()) throw new Error('Custom provider requires a Base URL.');
    baseUrl = normalizeBaseUrl(rawBaseUrl);
  }
  if (!baseUrl) {
    throw new Error(`Unsupported provider: ${provider}`);
  }
  return {
    baseUrl,
    endpoint: `${baseUrl}/chat/completions`,
    isOpenRouterHost: provider === 'openrouter' || isOpenRouterUrl(baseUrl),
  };
}

export function resolveModelsEndpoint(
  provider: string,
  rawBaseUrl?: string
): { endpoint: string; baseUrl: string; isOpenRouterHost: boolean } {
  let baseUrl = OPENAI_COMPAT_BASES[provider];
  if (provider === 'custom') {
    if (!rawBaseUrl?.trim()) throw new Error('Enter a Base URL for your custom provider.');
    baseUrl = normalizeBaseUrl(rawBaseUrl);
  }
  if (!baseUrl) {
    throw new Error(`Unsupported provider: ${provider}`);
  }
  return {
    baseUrl,
    endpoint: `${baseUrl}/models`,
    isOpenRouterHost: provider === 'openrouter' || isOpenRouterUrl(baseUrl),
  };
}

export function buildOpenRouterReferer(): string {
  const envUrl = (process.env.APP_URL || '').replace(/[\r\n]/g, '').trim();
  if (envUrl && envUrl !== 'MY_APP_URL') {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // fall through to safe default
    }
  }
  return 'https://koda-studio.app';
}

export function buildOpenAiHeaders(
  apiKey: string,
  isOpenRouterHost: boolean
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (isOpenRouterHost) {
    headers['HTTP-Referer'] = buildOpenRouterReferer();
    headers['X-Title'] = 'Koda Studio';
  }
  return headers;
}

export function parseJsonSafe(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function summarizeRawText(rawText: string): string {
  const cleaned = rawText
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clampString(cleaned, 220);
}

export function extractProviderError(
  provider: string,
  status: number,
  raw: unknown,
  rawText = '',
  secret?: string
): string {
  let msg = '';
  if (raw && typeof raw === 'object') {
    const obj = raw as {
      error?:
        | {
            message?: string;
            code?: string | number;
            metadata?: { raw?: string; provider_name?: string };
          }
        | string;
      message?: string;
      detail?: string | Array<{ msg?: string }>;
      choices?: Array<{ error?: { message?: string } | string }>;
    };

    const choiceErr = obj.choices?.[0]?.error;
    if (choiceErr) {
      msg = typeof choiceErr === 'string' ? choiceErr : choiceErr.message || '';
    }

    if (!msg && obj.error && typeof obj.error === 'object') {
      const baseMsg = obj.error.message || '';
      const meta = obj.error.metadata;
      const metaParts: string[] = [];
      if (meta?.provider_name) metaParts.push(meta.provider_name);
      if (meta?.raw) {
        const parsedRaw = parseJsonSafe(meta.raw) as {
          error?: { message?: string } | string;
          message?: string;
        } | null;
        const nested = parsedRaw
          ? typeof parsedRaw.error === 'string'
            ? parsedRaw.error
            : parsedRaw.error?.message || parsedRaw.message || meta.raw
          : meta.raw;
        metaParts.push(clampString(String(nested), 240));
      }
      if (baseMsg && metaParts.length > 0) {
        msg = `${baseMsg} (${metaParts.join(': ')})`;
      } else if (baseMsg) {
        msg = `${baseMsg} (${status})`;
      }
    }

    if (!msg && typeof obj.error === 'string' && obj.error.trim()) {
      msg = `${obj.error.trim()} (${status})`;
    }
    if (!msg && typeof obj.message === 'string' && obj.message.trim()) {
      msg = `${obj.message.trim()} (${status})`;
    }
    if (!msg && typeof obj.detail === 'string' && obj.detail.trim()) {
      msg = `${obj.detail.trim()} (${status})`;
    }
    if (!msg && Array.isArray(obj.detail) && obj.detail[0]?.msg) {
      msg = `${obj.detail[0].msg} (${status})`;
    }
  }

  if (!msg && rawText) {
    const snippet = summarizeRawText(rawText);
    if (snippet) msg = `${snippet} (${status})`;
  }

  if (!msg) {
    msg = `${provider} error (${status}).`;
  }
  return redactSecret(msg, secret);
}

/**
 * Some gateways (including OpenRouter) can return HTTP 200 OK with an embedded
 * `{ error: ... }` or `choices[0].error` body.
 */
export function extractEmbeddedError(data: unknown): { message: string; code: number } | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as {
    error?: { message?: string; code?: number; metadata?: { raw?: string; provider_name?: string } } | string;
    choices?: Array<{
      error?: { message?: string; code?: number } | string;
      finish_reason?: string;
    }>;
    promptFeedback?: { blockReason?: string };
  };

  if (obj.error) {
    const code =
      typeof obj.error === 'object' && typeof obj.error.code === 'number'
        ? obj.error.code
        : 502;
    return { message: extractProviderError('provider', code, data), code };
  }

  const firstChoice = obj.choices?.[0];
  if (firstChoice?.error) {
    const code =
      typeof firstChoice.error === 'object' && typeof firstChoice.error.code === 'number'
        ? firstChoice.error.code
        : 502;
    return { message: extractProviderError('provider', code, data), code };
  }

  if (obj.promptFeedback?.blockReason) {
    return {
      message: `Request blocked by safety filter (${obj.promptFeedback.blockReason}).`,
      code: 400,
    };
  }

  return null;
}

export function extractOpenAiContent(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (
          part &&
          typeof part === 'object' &&
          'text' in part &&
          typeof (part as { text?: unknown }).text === 'string'
        ) {
          return (part as { text: string }).text;
        }
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }
  return '';
}

export function extractTextContent(provider: string, data: unknown): string {
  if (!data || typeof data !== 'object') return '';

  if (provider === 'google') {
    const candidates = (data as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    }).candidates;
    const parts = candidates?.[0]?.content?.parts;
    if (Array.isArray(parts)) {
      return parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('');
    }
    return '';
  }

  if (provider === 'anthropic') {
    const contentArr = (data as {
      content?: Array<{ type?: string; text?: string }>;
    }).content;
    if (Array.isArray(contentArr)) {
      return contentArr
        .filter((c) => c.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text as string)
        .join('\n');
    }
    return '';
  }

  if (provider === 'cohere') {
    const contentArr = (data as {
      message?: { content?: Array<{ text?: string }> };
    }).message?.content;
    if (Array.isArray(contentArr)) {
      return contentArr.map((c) => (typeof c?.text === 'string' ? c.text : '')).join('\n');
    }
    return '';
  }

  const obj = data as {
    output_text?: string;
    choices?: Array<{
      text?: string;
      message?: {
        content?: unknown;
        reasoning_content?: unknown;
        reasoning?: unknown;
      };
    }>;
  };
  const first = obj.choices?.[0];
  const primary = extractOpenAiContent(first?.message?.content);
  if (primary.trim()) return primary;
  if (typeof first?.text === 'string' && first.text.trim()) return first.text;
  if (typeof obj.output_text === 'string' && obj.output_text.trim()) return obj.output_text;

  const reasoning =
    extractOpenAiContent(first?.message?.reasoning_content) ||
    extractOpenAiContent(first?.message?.reasoning);
  if (reasoning.trim()) return reasoning;
  return '';
}

export function shouldRetryWithoutSystemRole(status: number, errMsg: string): boolean {
  if (status === 401 || status === 403 || status === 404 || status === 429) {
    return false;
  }
  const lower = errMsg.toLowerCase();
  if (
    lower.includes('missing authentication') ||
    lower.includes('invalid api key') ||
    lower.includes('unauthorized') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('quota') ||
    lower.includes('insufficient') ||
    lower.includes('credit') ||
    lower.includes('billing') ||
    lower.includes('permission') ||
    lower.includes('model not found') ||
    lower.includes('does not exist')
  ) {
    return false;
  }
  if (status === 200 || status === 400 || status === 422 || status === 500 || status === 502) {
    return (
      lower.includes('system') ||
      lower.includes('developer') ||
      lower.includes('instruction') ||
      lower.includes('invalid role') ||
      lower.includes('provider returned error')
    );
  }
  return false;
}

export function formatNetworkError(err: unknown, provider: string, secret?: string): string {
  if (err instanceof Error) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      return `Request to ${provider} timed out. Try a faster model or shorter prompt.`;
    }
    const msg = redactSecret(err.message, secret);
    if (/fetch failed/i.test(msg)) {
      return `Could not reach ${provider}. Check your connection or Base URL.`;
    }
    return msg || `${provider} request failed.`;
  }
  return `${provider} request failed.`;
}

/**
 * Executes an outbound HTTP request with `redirect: 'manual'` so Node's fetch
 * never strips `Authorization` / `x-api-key` / `x-goog-api-key` across
 * redirects (a common cause of 401 Missing Authentication header), while
 * re-validating every redirect target against SSRF rules.
 */
export async function fetchWithAuth(
  initialUrl: string,
  init: RequestInit,
  options: { timeoutMs?: number; secret?: string; provider?: string } = {}
): Promise<{ resp: Response; text: string; json: unknown }> {
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const provider = options.provider ?? 'provider';
  const baseHeaders = new Headers(init.headers);
  let currentUrl = initialUrl;
  let method = (init.method || 'GET').toUpperCase();
  let body = init.body;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let resp: Response;
    try {
      resp = await fetch(currentUrl, {
        ...init,
        method,
        body,
        headers: baseHeaders,
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new Error(formatNetworkError(err, provider, options.secret));
    }

    const isRedirect =
      resp.status === 301 ||
      resp.status === 302 ||
      resp.status === 303 ||
      resp.status === 307 ||
      resp.status === 308;

    if (isRedirect && hop < MAX_REDIRECTS) {
      const location = resp.headers.get('location');
      if (!location) {
        const text = await resp.text().catch(() => '');
        return { resp, text, json: parseJsonSafe(text) };
      }

      const currentParsed = new URL(currentUrl);
      const nextUrl = new URL(location, currentParsed).toString();
      const validatedNext = validateExternalUrl(nextUrl);
      const nextParsed = new URL(validatedNext);

      // Prevent HTTPS -> HTTP downgrade when forwarding API credentials
      if (currentParsed.protocol === 'https:' && nextParsed.protocol !== 'https:') {
        throw new Error('Blocked insecure redirect downgrade while sending API credentials.');
      }

      // Preserve method/body on 307/308 or same-host trailing-slash redirects
      if (
        (resp.status === 301 || resp.status === 302 || resp.status === 303) &&
        !(nextParsed.host === currentParsed.host && method === 'POST')
      ) {
        method = 'GET';
        body = undefined;
      }

      currentUrl = validatedNext;
      continue;
    }

    const text = await resp.text().catch(() => '');
    return { resp, text, json: parseJsonSafe(text) };
  }

  throw new Error(`Too many redirects from ${provider}.`);
}

function appendHintIfAuthError(
  message: string,
  status: number,
  provider: string,
  apiKey: string
): string {
  if (status === 401 || status === 403 || /missing authentication|invalid api key|unauthorized/i.test(message)) {
    const hint = detectKeyMismatchHint(provider, apiKey);
    if (hint && !message.includes(hint)) {
      return `${message} ${hint}`;
    }
  }
  return message;
}

export async function callSingleProvider(
  slot: AgentSlotInput,
  systemInstruction: string,
  userPrompt: string,
  options?: AiGenerationOptions,
  history?: AiHistoryTurn[]
): Promise<{ text: string; provider: string; model: string }> {
  const provider = clampString(slot.provider, 40).toLowerCase() || 'google';
  let model = clampString(slot.model, 160).trim() || defaultModelFor(provider);
  const apiKey = sanitizeApiKey(slot.apiKey);

  if (!apiKey) {
    throw new Error(`API key required for ${provider}.`);
  }

  const safeTemp =
    typeof options?.temperature === 'number' && Number.isFinite(options.temperature)
      ? Math.min(1.5, Math.max(0, options.temperature))
      : undefined;
  const safeMaxTokens =
    typeof options?.maxTokens === 'number' && Number.isFinite(options.maxTokens)
      ? Math.min(8192, Math.max(256, Math.round(options.maxTokens)))
      : 4096;
  const mergedSystem = options?.customSystemPrompt?.trim()
    ? `${systemInstruction}\n\nAdditional user instructions:\n${clampString(options.customSystemPrompt, 3000).trim()}`
    : systemInstruction;
  const cleanHistory: AiHistoryTurn[] = Array.isArray(history)
    ? history
        .slice(-6)
        .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string' && h.content.trim())
        .map((h) => ({ role: h.role, content: clampString(h.content, 6000) }))
    : [];

  // 1. Google Gemini (native v1beta REST with x-goog-api-key header — zero env key fallback)
  if (provider === 'google') {
    model = model.replace(/^models\//, '');
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'x-goog-api-key': apiKey,
    };

    const sendGemini = (payload: Record<string, unknown>) =>
      fetchWithAuth(
        endpoint,
        { method: 'POST', headers, body: JSON.stringify(payload) },
        { timeoutMs: REQUEST_TIMEOUT_MS, secret: apiKey, provider: 'Google Gemini' }
      );

    const geminiContents = [
      ...cleanHistory.map((h) => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: h.content }],
      })),
      { role: 'user', parts: [{ text: userPrompt }] },
    ];
    const generationConfig: Record<string, unknown> = { maxOutputTokens: safeMaxTokens };
    if (safeTemp !== undefined) generationConfig.temperature = safeTemp;

    let result = await sendGemini({
      systemInstruction: { parts: [{ text: mergedSystem }] },
      contents: geminiContents,
      generationConfig,
    });

    if (!result.resp.ok) {
      const firstErr = extractProviderError(
        'Google Gemini',
        result.resp.status,
        result.json,
        result.text,
        apiKey
      );
      if (shouldRetryWithoutSystemRole(result.resp.status, firstErr)) {
        result = await sendGemini({
          contents: [
            ...cleanHistory.map((h) => ({
              role: h.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: h.content }],
            })),
            { role: 'user', parts: [{ text: `${mergedSystem}\n\n${userPrompt}` }] },
          ],
          generationConfig,
        });
      }
      if (!result.resp.ok) {
        const finalErr = extractProviderError(
          'Google Gemini',
          result.resp.status,
          result.json,
          result.text,
          apiKey
        );
        throw new Error(appendHintIfAuthError(finalErr, result.resp.status, provider, apiKey));
      }
    }

    const embedded = extractEmbeddedError(result.json);
    if (embedded) {
      throw new Error(redactSecret(embedded.message, apiKey));
    }
    const text = extractTextContent('google', result.json);
    return { text: text || 'No output returned.', provider, model };
  }

  // 2. Anthropic Claude (/v1/messages)
  if (provider === 'anthropic') {
    const anthropicBody: Record<string, unknown> = {
      model,
      max_tokens: safeMaxTokens,
      system: mergedSystem,
      messages: [
        ...cleanHistory.map((h) => ({ role: h.role, content: h.content })),
        { role: 'user', content: userPrompt },
      ],
    };
    if (safeTemp !== undefined) anthropicBody.temperature = Math.min(1, safeTemp);

    const result = await fetchWithAuth(
      'https://api.anthropic.com/v1/messages',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify(anthropicBody),
      },
      { timeoutMs: REQUEST_TIMEOUT_MS, secret: apiKey, provider: 'Anthropic' }
    );

    if (!result.resp.ok) {
      const errMsg = extractProviderError(
        'Anthropic',
        result.resp.status,
        result.json,
        result.text,
        apiKey
      );
      throw new Error(appendHintIfAuthError(errMsg, result.resp.status, provider, apiKey));
    }
    const embedded = extractEmbeddedError(result.json);
    if (embedded) {
      throw new Error(redactSecret(embedded.message, apiKey));
    }
    const text = extractTextContent('anthropic', result.json);
    return { text: text || 'No output returned.', provider, model };
  }

  // 3. Cohere (/v2/chat)
  if (provider === 'cohere') {
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${apiKey}`,
    };
    const sendCohere = (messages: Array<{ role: string; content: string }>) => {
      const payload: Record<string, unknown> = { model, messages, max_tokens: safeMaxTokens };
      if (safeTemp !== undefined) payload.temperature = Math.min(1, safeTemp);
      return fetchWithAuth(
        'https://api.cohere.com/v2/chat',
        { method: 'POST', headers, body: JSON.stringify(payload) },
        { timeoutMs: REQUEST_TIMEOUT_MS, secret: apiKey, provider: 'Cohere' }
      );
    };

    let result = await sendCohere([
      { role: 'system', content: mergedSystem },
      ...cleanHistory,
      { role: 'user', content: userPrompt },
    ]);

    if (!result.resp.ok) {
      const firstErr = extractProviderError('Cohere', result.resp.status, result.json, result.text, apiKey);
      if (shouldRetryWithoutSystemRole(result.resp.status, firstErr)) {
        result = await sendCohere([
          ...cleanHistory,
          { role: 'user', content: `${mergedSystem}\n\n${userPrompt}` },
        ]);
      }
      if (!result.resp.ok) {
        const finalErr = extractProviderError('Cohere', result.resp.status, result.json, result.text, apiKey);
        throw new Error(appendHintIfAuthError(finalErr, result.resp.status, provider, apiKey));
      }
    }

    const embedded = extractEmbeddedError(result.json);
    if (embedded) {
      throw new Error(redactSecret(embedded.message, apiKey));
    }
    const text = extractTextContent('cohere', result.json);
    return { text: text || 'No output returned.', provider, model };
  }

  // 4. OpenAI-compatible providers + Custom OpenAI URL
  const { endpoint, isOpenRouterHost } = resolveChatEndpoint(provider, slot.baseUrl);
  const headers = buildOpenAiHeaders(apiKey, isOpenRouterHost);

  const sendChat = (
    messages: Array<{ role: string; content: string }>,
    includeOptionalParams = true
  ) => {
    const payload: Record<string, unknown> = { model, messages };
    if (includeOptionalParams) {
      if (safeTemp !== undefined) payload.temperature = safeTemp;
      if (options?.maxTokens !== undefined) payload.max_tokens = safeMaxTokens;
    }
    return fetchWithAuth(
      endpoint,
      { method: 'POST', headers, body: JSON.stringify(payload) },
      { timeoutMs: REQUEST_TIMEOUT_MS, secret: apiKey, provider }
    );
  };

  let result = await sendChat([
    { role: 'system', content: mergedSystem },
    ...cleanHistory,
    { role: 'user', content: userPrompt },
  ]);

  let embeddedErr = result.resp.ok ? extractEmbeddedError(result.json) : null;

  if (!result.resp.ok || embeddedErr) {
    const firstStatus = embeddedErr ? embeddedErr.code : result.resp.status;
    const firstErr = embeddedErr
      ? redactSecret(embeddedErr.message, apiKey)
      : extractProviderError(provider, result.resp.status, result.json, result.text, apiKey);

    const rejectsParams =
      (firstStatus === 400 || firstStatus === 422) &&
      /temperature|max_tokens|max_completion_tokens|unsupported parameter/i.test(firstErr);

    if (shouldRetryWithoutSystemRole(firstStatus, firstErr) || rejectsParams) {
      const retryMessages = rejectsParams
        ? [{ role: 'system', content: mergedSystem }, ...cleanHistory, { role: 'user', content: userPrompt }]
        : [...cleanHistory, { role: 'user', content: `${mergedSystem}\n\n${userPrompt}` }];
      const retry = await sendChat(retryMessages, false);
      const retryEmbedded = retry.resp.ok ? extractEmbeddedError(retry.json) : null;
      if (retry.resp.ok && !retryEmbedded) {
        result = retry;
        embeddedErr = null;
      } else {
        const retryStatus = retryEmbedded ? retryEmbedded.code : retry.resp.status;
        const retryErr = retryEmbedded
          ? redactSecret(retryEmbedded.message, apiKey)
          : extractProviderError(provider, retry.resp.status, retry.json, retry.text, apiKey);
        throw new Error(appendHintIfAuthError(retryErr, retryStatus, provider, apiKey));
      }
    } else {
      throw new Error(appendHintIfAuthError(firstErr, firstStatus, provider, apiKey));
    }
  }

  const text = extractTextContent(provider, result.json);
  return { text: text || 'No output returned.', provider, model };
}

export function dedupeAndSortModels(items: LiveModelEntry[]): LiveModelEntry[] {
  const map = new Map<string, LiveModelEntry>();
  for (const item of items) {
    const id = item.id.trim();
    if (!id) continue;
    if (!map.has(id)) {
      map.set(id, { id, name: item.name?.trim() || id });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    a.id.localeCompare(b.id, undefined, { sensitivity: 'base' })
  );
}

export class AiHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function fetchAllProviderModels(params: {
  provider: string;
  apiKey: unknown;
  baseUrl?: string;
}): Promise<LiveModelEntry[]> {
  const provider = clampString(params.provider, 40).toLowerCase() || 'google';
  const apiKey = sanitizeApiKey(params.apiKey);
  const rawBaseUrl = clampString(params.baseUrl, 400).trim();

  if (!apiKey) {
    throw new AiHttpError(401, 'Enter your API key first to load models.');
  }

  // 1. Google Gemini (ALL models, paginated v1beta/models, zero filtering)
  if (provider === 'google') {
    const collected: LiveModelEntry[] = [];
    let pageToken = '';
    for (let page = 0; page < MAX_MODEL_PAGES; page++) {
      const url = new URL('https://generativelanguage.googleapis.com/v1beta/models');
      url.searchParams.set('pageSize', '1000');
      if (pageToken) url.searchParams.set('pageToken', pageToken);

      const { resp, text, json } = await fetchWithAuth(
        url.toString(),
        { method: 'GET', headers: { Accept: 'application/json', 'x-goog-api-key': apiKey } },
        { timeoutMs: MODELS_TIMEOUT_MS, secret: apiKey, provider: 'Google Gemini' }
      );
      if (!resp.ok) {
        const msg = appendHintIfAuthError(
          extractProviderError('Google Gemini', resp.status, json, text, apiKey),
          resp.status,
          provider,
          apiKey
        );
        throw new AiHttpError(resp.status === 401 || resp.status === 403 ? 401 : 502, msg);
      }
      const data = (json && typeof json === 'object' ? json : {}) as {
        models?: Array<{ name?: string; displayName?: string }>;
        nextPageToken?: string;
      };
      for (const m of data.models || []) {
        if (!m?.name) continue;
        const cleanId = m.name.replace(/^models\//, '');
        collected.push({ id: cleanId, name: m.displayName || cleanId });
      }
      if (!data.nextPageToken || data.nextPageToken === pageToken) break;
      pageToken = data.nextPageToken;
    }
    return dedupeAndSortModels(collected);
  }

  // 2. Anthropic Claude (ALL models, cursor paginated /v1/models)
  if (provider === 'anthropic') {
    const collected: LiveModelEntry[] = [];
    let afterId = '';
    for (let page = 0; page < MAX_MODEL_PAGES; page++) {
      const url = new URL('https://api.anthropic.com/v1/models');
      url.searchParams.set('limit', '1000');
      if (afterId) url.searchParams.set('after_id', afterId);

      const { resp, text, json } = await fetchWithAuth(
        url.toString(),
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
        },
        { timeoutMs: MODELS_TIMEOUT_MS, secret: apiKey, provider: 'Anthropic' }
      );
      if (!resp.ok) {
        const msg = appendHintIfAuthError(
          extractProviderError('Anthropic', resp.status, json, text, apiKey),
          resp.status,
          provider,
          apiKey
        );
        throw new AiHttpError(resp.status === 401 || resp.status === 403 ? 401 : 502, msg);
      }
      const data = (json && typeof json === 'object' ? json : {}) as {
        data?: Array<{ id?: string; display_name?: string }>;
        has_more?: boolean;
        last_id?: string;
      };
      for (const m of data.data || []) {
        if (!m?.id) continue;
        collected.push({ id: m.id, name: m.display_name || m.id });
      }
      if (!data.has_more || !data.last_id || data.last_id === afterId) break;
      afterId = data.last_id;
    }
    return dedupeAndSortModels(collected);
  }

  // 3. Cohere (ALL models, token paginated /v1/models, zero endpoint filtering)
  if (provider === 'cohere') {
    const collected: LiveModelEntry[] = [];
    let pageToken = '';
    for (let page = 0; page < MAX_MODEL_PAGES; page++) {
      const url = new URL('https://api.cohere.com/v1/models');
      url.searchParams.set('page_size', '1000');
      if (pageToken) url.searchParams.set('page_token', pageToken);

      const { resp, text, json } = await fetchWithAuth(
        url.toString(),
        {
          method: 'GET',
          headers: { Accept: 'application/json', Authorization: `Bearer ${apiKey}` },
        },
        { timeoutMs: MODELS_TIMEOUT_MS, secret: apiKey, provider: 'Cohere' }
      );
      if (!resp.ok) {
        const msg = appendHintIfAuthError(
          extractProviderError('Cohere', resp.status, json, text, apiKey),
          resp.status,
          provider,
          apiKey
        );
        throw new AiHttpError(resp.status === 401 || resp.status === 403 ? 401 : 502, msg);
      }
      const data = (json && typeof json === 'object' ? json : {}) as {
        models?: Array<{ name?: string; id?: string }>;
        next_page_token?: string;
      };
      for (const m of data.models || []) {
        const id = m?.name || m?.id;
        if (!id) continue;
        collected.push({ id, name: id });
      }
      if (!data.next_page_token || data.next_page_token === pageToken) break;
      pageToken = data.next_page_token;
    }
    return dedupeAndSortModels(collected);
  }

  // 4. OpenAI-compatible providers + Custom OpenAI URL
  let endpoint: string;
  let isOpenRouterHost = false;
  try {
    const resolved = resolveModelsEndpoint(provider, rawBaseUrl);
    endpoint = resolved.endpoint;
    isOpenRouterHost = resolved.isOpenRouterHost;
  } catch (err) {
    throw new AiHttpError(400, err instanceof Error ? err.message : 'Invalid Base URL.');
  }

  const collected: LiveModelEntry[] = [];
  let pageToken = '';
  for (let page = 0; page < MAX_MODEL_PAGES; page++) {
    const url = new URL(endpoint);
    if (provider === 'fireworks') url.searchParams.set('pageSize', '200');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const { resp, text, json } = await fetchWithAuth(
      url.toString(),
      { method: 'GET', headers: buildOpenAiHeaders(apiKey, isOpenRouterHost) },
      { timeoutMs: MODELS_TIMEOUT_MS, secret: apiKey, provider }
    );
    if (!resp.ok) {
      const msg = appendHintIfAuthError(
        extractProviderError(provider, resp.status, json, text, apiKey),
        resp.status,
        provider,
        apiKey
      );
      throw new AiHttpError(resp.status === 401 || resp.status === 403 ? 401 : 502, msg);
    }

    type ModelRow = { id?: string; name?: string; display_name?: string };
    const body = (json ?? {}) as
      | {
          data?: ModelRow[];
          models?: ModelRow[];
          items?: ModelRow[];
          nextPageToken?: string;
          next_page_token?: string;
        }
      | ModelRow[];

    const rawList = Array.isArray(body)
      ? body
      : Array.isArray(body.data)
        ? body.data
        : Array.isArray(body.models)
          ? body.models
          : Array.isArray(body.items)
            ? body.items
            : [];

    for (const m of rawList) {
      const id = m?.id || m?.name;
      if (!id) continue;
      collected.push({ id, name: m.display_name || m.name || id });
    }

    const nextToken = !Array.isArray(body)
      ? body.nextPageToken || body.next_page_token || ''
      : '';
    if (!nextToken || nextToken === pageToken) break;
    pageToken = nextToken;
  }

  return dedupeAndSortModels(collected);
}

export async function runAiTeam(params: {
  prompt?: unknown;
  code?: unknown;
  fileName?: unknown;
  language?: unknown;
  projectFiles?: unknown;
  extraFiles?: unknown;
  selection?: unknown;
  diagnosticsText?: unknown;
  history?: unknown;
  options?: unknown;
  slots?: unknown;
  mode?: unknown;
}): Promise<{ results: AiSlotResult[]; mode: 'collab' | 'parallel' }> {
  const cleanPrompt = clampString(params.prompt, 12_000).trim();
  if (!cleanPrompt) {
    throw new AiHttpError(400, 'Enter a task or prompt.');
  }

  const mode: 'collab' | 'parallel' = params.mode === 'parallel' ? 'parallel' : 'collab';

  const activeSlots: AgentSlotInput[] = Array.isArray(params.slots)
    ? (params.slots as AgentSlotInput[])
        .filter((s) => s && s.enabled)
        .slice(0, 3)
        .map((s) => ({
          ...s,
          apiKey: sanitizeApiKey(s.apiKey),
          provider: clampString(s.provider, 40).toLowerCase() || 'google',
          model: clampString(s.model, 160).trim(),
          role: s.role === 'fixer' || s.role === 'manager' ? s.role : 'coder',
        }))
    : [];

  if (activeSlots.length === 0) {
    throw new AiHttpError(400, 'Enable at least one AI slot.');
  }

  const missingKeySlot = activeSlots.find((s) => !s.apiKey);
  if (missingKeySlot) {
    throw new AiHttpError(
      401,
      `API key required for ${missingKeySlot.role} (${missingKeySlot.provider}). Add your API key to run.`
    );
  }

  const fileName = clampString(params.fileName, 160);
  const language = clampString(params.language, 40) || 'plaintext';
  const code = clampString(params.code, 24_000);
  const selection = clampString(params.selection, 8_000).trim();
  const diagnosticsText = clampString(params.diagnosticsText, 4_000).trim();
  const projectFiles = Array.isArray(params.projectFiles)
    ? params.projectFiles.slice(0, 60).map((f) => clampString(f, 120)).filter(Boolean)
    : [];

  const extraFileBlocks: string[] = [];
  if (Array.isArray(params.extraFiles)) {
    let budget = 36_000;
    for (const item of params.extraFiles.slice(0, 12)) {
      if (!item || typeof item !== 'object') continue;
      const p = clampString((item as { path?: unknown }).path, 160).trim();
      const c = clampString((item as { content?: unknown }).content, Math.min(8_000, budget));
      if (!p || !c || budget <= 0) continue;
      budget -= c.length;
      extraFileBlocks.push(`File: ${p}\n\`\`\`\n${c}\n\`\`\``);
    }
  }

  const rawOpts = params.options && typeof params.options === 'object'
    ? (params.options as AiGenerationOptions)
    : undefined;
  const history = Array.isArray(params.history) ? (params.history as AiHistoryTurn[]) : undefined;

  const context = [
    fileName ? `Active file: ${fileName} (${language})` : '',
    projectFiles.length > 0 ? `Workspace files: ${projectFiles.join(', ')}` : '',
    code ? `Current code:\n\`\`\`${clampString(language, 30)}\n${code}\n\`\`\`` : '',
    selection ? `Selected snippet:\n\`\`\`${clampString(language, 30)}\n${selection}\n\`\`\`` : '',
    diagnosticsText ? `Detected errors/diagnostics:\n${diagnosticsText}` : '',
    extraFileBlocks.length > 0 ? `Attached workspace files:\n\n${extraFileBlocks.join('\n\n')}` : '',
    `Task:\n${cleanPrompt}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const results: AiSlotResult[] = [];

  if (mode === 'parallel' || activeSlots.length === 1) {
    const settled = await Promise.all(
      activeSlots.map(async (slot): Promise<AiSlotResult> => {
        const started = Date.now();
        try {
          const out = await callSingleProvider(
            slot,
            ROLE_PROMPTS[slot.role] || ROLE_PROMPTS.coder,
            context,
            rawOpts,
            history
          );
          return {
            slotId: slot.id,
            role: slot.role,
            provider: out.provider,
            model: out.model,
            text: out.text,
            durationMs: Date.now() - started,
          };
        } catch (err) {
          return {
            slotId: slot.id,
            role: slot.role,
            provider: slot.provider,
            model: slot.model,
            text: '',
            durationMs: Date.now() - started,
            error: redactSecret(
              err instanceof Error ? err.message : 'Provider request failed.',
              slot.apiKey
            ),
          };
        }
      })
    );
    results.push(...settled);
  } else {
    const coder = activeSlots.find((s) => s.role === 'coder') || activeSlots[0];
    const fixer = activeSlots.find((s) => s.role === 'fixer' && s.id !== coder.id);
    const manager = activeSlots.find(
      (s) => s.role === 'manager' && s.id !== coder.id && s.id !== fixer?.id
    );

    let coderText = '';
    {
      const t0 = Date.now();
      try {
        const out = await callSingleProvider(coder, ROLE_PROMPTS.coder, context, rawOpts, history);
        coderText = out.text;
        results.push({
          slotId: coder.id,
          role: coder.role,
          provider: out.provider,
          model: out.model,
          text: out.text,
          durationMs: Date.now() - t0,
        });
      } catch (err) {
        results.push({
          slotId: coder.id,
          role: coder.role,
          provider: coder.provider,
          model: coder.model,
          text: '',
          durationMs: Date.now() - t0,
          error: redactSecret(err instanceof Error ? err.message : 'Coder failed.', coder.apiKey),
        });
      }
    }

    let fixerText = '';
    if (fixer) {
      const t0 = Date.now();
      const fixerInput = [
        context,
        coderText ? `--- AI #1 (Coder) Output ---\n${clampString(coderText, 24_000)}` : '',
        'Review, find every bug/edge case, optimize, and output improved complete code.',
      ]
        .filter(Boolean)
        .join('\n\n');
      try {
        const out = await callSingleProvider(fixer, ROLE_PROMPTS.fixer, fixerInput, rawOpts);
        fixerText = out.text;
        results.push({
          slotId: fixer.id,
          role: fixer.role,
          provider: out.provider,
          model: out.model,
          text: out.text,
          durationMs: Date.now() - t0,
        });
      } catch (err) {
        results.push({
          slotId: fixer.id,
          role: fixer.role,
          provider: fixer.provider,
          model: fixer.model,
          text: '',
          durationMs: Date.now() - t0,
          error: redactSecret(err instanceof Error ? err.message : 'Fixer failed.', fixer.apiKey),
        });
      }
    }

    if (manager) {
      const t0 = Date.now();
      const managerInput = [
        context,
        coderText ? `--- AI #1 (Coder) Output ---\n${clampString(coderText, 20_000)}` : '',
        fixerText ? `--- AI #2 (Fixer & Reviewer) Output ---\n${clampString(fixerText, 20_000)}` : '',
        'Combine the best of AI #1 and AI #2, fix anything remaining yourself, and output the FINAL clean files.',
      ]
        .filter(Boolean)
        .join('\n\n');
      try {
        const out = await callSingleProvider(manager, ROLE_PROMPTS.manager, managerInput, rawOpts);
        results.push({
          slotId: manager.id,
          role: manager.role,
          provider: out.provider,
          model: out.model,
          text: out.text,
          durationMs: Date.now() - t0,
        });
      } catch (err) {
        results.push({
          slotId: manager.id,
          role: manager.role,
          provider: manager.provider,
          model: manager.model,
          text: '',
          durationMs: Date.now() - t0,
          error: redactSecret(err instanceof Error ? err.message : 'Manager failed.', manager.apiKey),
        });
      }
    }
  }

  return { results, mode };
}
