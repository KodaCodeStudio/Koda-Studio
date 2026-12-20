import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildOpenAiHeaders,
  callSingleProvider,
  detectKeyMismatchHint,
  extractEmbeddedError,
  extractProviderError,
  extractTextContent,
  fetchAllProviderModels,
  normalizeBaseUrl,
  redactSecret,
  resolveChatEndpoint,
  resolveModelsEndpoint,
  sanitizeApiKey,
  shouldRetryWithoutSystemRole,
  validateExternalUrl,
} from './aiEngine.ts';

test('sanitizeApiKey cleans quotes, Bearer prefix, newlines, and zero-width chars', () => {
  assert.equal(sanitizeApiKey('  "Bearer sk-or-v1-abc123"\n'), 'sk-or-v1-abc123');
  assert.equal(sanitizeApiKey("Bearer Bearer 'sk-test-xyz'\u200B\uFEFF"), 'sk-test-xyz');
  assert.equal(sanitizeApiKey('   \t\n   '), '');
  assert.equal(sanitizeApiKey(' "Bearer " '), '');
  assert.equal(sanitizeApiKey('AIzaSyExampleKey_99'), 'AIzaSyExampleKey_99');
});

test('redactSecret removes API key from returned error text', () => {
  const secret = 'sk-or-v1-supersecretvalue123';
  assert.equal(
    redactSecret(`Invalid key ${secret} rejected`, secret),
    'Invalid key [redacted] rejected'
  );
});

test('detectKeyMismatchHint catches obvious provider/key mismatches', () => {
  assert.match(detectKeyMismatchHint('openai', 'sk-or-v1-abc') || '', /OpenRouter/i);
  assert.match(detectKeyMismatchHint('openrouter', 'AIzaSy12345') || '', /Google Gemini/i);
  assert.match(detectKeyMismatchHint('openai', 'sk-ant-api03-x') || '', /Anthropic/i);
  assert.equal(detectKeyMismatchHint('openrouter', 'sk-or-v1-abc'), null);
  assert.equal(detectKeyMismatchHint('custom', 'sk-or-v1-abc'), null);
});

test('validateExternalUrl blocks private, loopback, metadata, IPv4-mapped IPv6, and integer IPs', () => {
  const blocked = [
    'http://localhost:8080/v1',
    'http://127.0.0.1:8080/v1',
    'http://0.0.0.0/v1',
    'http://[::1]/v1',
    'http://[::ffff:127.0.0.1]/v1',
    'http://169.254.169.254/latest/meta-data',
    'http://10.0.0.5/v1',
    'http://192.168.1.10/v1',
    'http://172.16.0.2/v1',
    'http://2130706433/v1',
    'http://0x7f000001/v1',
    'https://api.local/v1',
    'https://internal.service.internal/v1',
    'file:///etc/passwd',
    'https://user:pass@example.com/v1',
  ];
  for (const url of blocked) {
    assert.throws(() => validateExternalUrl(url), `expected blocked: ${url}`);
  }
  assert.equal(validateExternalUrl('https://api.example.com/v1/'), 'https://api.example.com/v1');
});

test('endpoint normalization avoids double slashes, /v1/v1, and /models/models', () => {
  assert.equal(
    normalizeBaseUrl('https://api.example.com/v1/chat/completions/'),
    'https://api.example.com/v1'
  );
  assert.equal(
    normalizeBaseUrl('https://api.example.com/v1/models/'),
    'https://api.example.com/v1'
  );
  assert.equal(
    resolveChatEndpoint('custom', 'https://api.example.com/v1/chat/completions').endpoint,
    'https://api.example.com/v1/chat/completions'
  );
  assert.equal(
    resolveModelsEndpoint('custom', 'https://api.example.com/v1/models').endpoint,
    'https://api.example.com/v1/models'
  );
  assert.equal(resolveChatEndpoint('openrouter').isOpenRouterHost, true);
  assert.equal(
    resolveChatEndpoint('custom', 'https://openrouter.ai/api/v1').isOpenRouterHost,
    true
  );
});

test('extractProviderError parses OpenRouter metadata, detail arrays, HTML, and redacts secrets', () => {
  const openrouterBody = {
    error: {
      message: 'Provider returned error',
      metadata: {
        provider_name: 'DeepInfra',
        raw: JSON.stringify({ error: { message: 'Model overloaded for sk-or-v1-secretkey' } }),
      },
    },
  };
  const parsed = extractProviderError('openrouter', 502, openrouterBody, '', 'sk-or-v1-secretkey');
  assert.match(parsed, /Provider returned error/);
  assert.match(parsed, /DeepInfra/);
  assert.match(parsed, /\[redacted\]/);
  assert.doesNotMatch(parsed, /sk-or-v1-secretkey/);

  assert.equal(
    extractProviderError('custom', 422, { detail: [{ msg: 'Invalid model field' }] }),
    'Invalid model field (422)'
  );
  assert.match(
    extractProviderError('custom', 502, null, '<html><body>Bad Gateway</body></html>'),
    /Bad Gateway \(502\)/
  );
});

test('extractEmbeddedError and extractTextContent handle HTTP 200 errors and multi-format content', () => {
  const embedded = extractEmbeddedError({ error: { message: 'Provider returned error', code: 502 } });
  assert.ok(embedded);
  assert.equal(embedded?.code, 502);

  assert.equal(
    extractTextContent('openrouter', {
      choices: [{ message: { content: [{ type: 'text', text: 'line1' }, { type: 'text', text: 'line2' }] } }],
    }),
    'line1\nline2'
  );
  assert.equal(
    extractTextContent('deepseek', {
      choices: [{ message: { content: '', reasoning_content: 'thinking result' } }],
    }),
    'thinking result'
  );
  assert.equal(
    extractTextContent('google', {
      candidates: [{ content: { parts: [{ text: 'Hello ' }, { text: 'Gemini' }] } }],
    }),
    'Hello Gemini'
  );
  assert.equal(
    extractTextContent('anthropic', {
      content: [{ type: 'text', text: 'Hello Claude' }],
    }),
    'Hello Claude'
  );
  assert.equal(
    extractTextContent('cohere', {
      message: { content: [{ text: 'Hello Cohere' }] },
    }),
    'Hello Cohere'
  );
});

test('shouldRetryWithoutSystemRole retries role/provider errors but never auth or rate-limit errors', () => {
  assert.equal(shouldRetryWithoutSystemRole(400, 'Developer instruction is not enabled'), true);
  assert.equal(shouldRetryWithoutSystemRole(200, 'Provider returned error'), true);
  assert.equal(shouldRetryWithoutSystemRole(502, 'Provider returned error'), true);
  assert.equal(shouldRetryWithoutSystemRole(401, 'Missing Authentication header (401)'), false);
  assert.equal(shouldRetryWithoutSystemRole(400, 'Missing Authentication header'), false);
  assert.equal(shouldRetryWithoutSystemRole(429, 'Rate limit exceeded'), false);
  assert.equal(shouldRetryWithoutSystemRole(502, 'Insufficient credits for model'), false);
});

test('callSingleProvider preserves Authorization header across HTTP 307 redirects', async () => {
  const originalFetch = globalThis.fetch;
  const seenHeaders: Array<string | null> = [];
  const seenUrls: string[] = [];

  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    seenUrls.push(url);
    const hdrs = new Headers(init?.headers);
    seenHeaders.push(hdrs.get('authorization'));
    if (seenUrls.length === 1) {
      return new Response('', {
        status: 307,
        headers: { location: 'https://redirected.example.com/v1/chat/completions' },
      });
    }
    return new Response(
      JSON.stringify({ choices: [{ message: { content: 'Redirect OK' } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const res = await callSingleProvider(
      {
        id: 's1',
        role: 'coder',
        provider: 'custom',
        model: 'demo-model',
        baseUrl: 'https://origin.example.com/v1',
        apiKey: '  Bearer sk-custom-12345  ',
        enabled: true,
      },
      'System prompt',
      'User prompt'
    );
    assert.equal(res.text, 'Redirect OK');
    assert.deepEqual(seenHeaders, ['Bearer sk-custom-12345', 'Bearer sk-custom-12345']);
    assert.equal(seenUrls[1], 'https://redirected.example.com/v1/chat/completions');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('callSingleProvider handles OpenRouter HTTP 200 embedded error with single-user retry and headers', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;

  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    calls++;
    const hdrs = new Headers(init?.headers);
    assert.equal(hdrs.get('authorization'), 'Bearer sk-or-v1-testtoken');
    assert.ok(hdrs.get('http-referer'));
    assert.equal(hdrs.get('x-title'), 'Koda Studio');
    const body = JSON.parse(String(init?.body || '{}')) as {
      messages: Array<{ role: string; content: string }>;
    };

    if (calls === 1) {
      assert.equal(body.messages[0].role, 'system');
      return new Response(
        JSON.stringify({ error: { message: 'Provider returned error', code: 502 } }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }

    assert.equal(body.messages.length, 1);
    assert.equal(body.messages[0].role, 'user');
    return new Response(
      JSON.stringify({ choices: [{ message: { content: 'Recovered OK' } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const res = await callSingleProvider(
      {
        id: 's1',
        role: 'coder',
        provider: 'openrouter',
        model: 'test/free-model',
        apiKey: '"sk-or-v1-testtoken"',
        enabled: true,
      },
      'Be concise',
      'Write hello'
    );
    assert.equal(res.text, 'Recovered OK');
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('callSingleProvider surfaces 401 Missing Authentication header without wasting retry + adds hint', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;

  globalThis.fetch = (async () => {
    calls++;
    return new Response(
      JSON.stringify({ error: { message: 'Missing Authentication header', code: 401 } }),
      { status: 401, headers: { 'content-type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    await assert.rejects(
      () =>
        callSingleProvider(
          {
            id: 's1',
            role: 'coder',
            provider: 'openai',
            model: 'gpt-4o',
            apiKey: 'sk-or-v1-wrongprovider',
            enabled: true,
          },
          'Sys',
          'Hi'
        ),
      /Missing Authentication header.*OpenRouter/i
    );
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('callSingleProvider sends Google x-goog-api-key, strips models/ prefix, and retries without systemInstruction', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;

  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    calls++;
    const url = String(input);
    assert.match(url, /\/models\/gemma-3-27b-it:generateContent$/);
    const hdrs = new Headers(init?.headers);
    assert.equal(hdrs.get('x-goog-api-key'), 'AIzaSyMockKey1234');
    if (calls === 1) {
      return new Response(
        JSON.stringify({ error: { message: 'Developer instruction is not enabled for models/gemma-3-27b-it' } }),
        { status: 400 }
      );
    }
    const body = JSON.parse(String(init?.body || '{}')) as { systemInstruction?: unknown };
    assert.equal(body.systemInstruction, undefined);
    return new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Gemma OK' }] } }] }),
      { status: 200 }
    );
  }) as typeof fetch;

  try {
    const res = await callSingleProvider(
      {
        id: 's1',
        role: 'coder',
        provider: 'google',
        model: 'models/gemma-3-27b-it',
        apiKey: 'AIzaSyMockKey1234',
        enabled: true,
      },
      'Sys',
      'Hi'
    );
    assert.equal(res.text, 'Gemma OK');
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchAllProviderModels paginates and sorts A-Z without filtering', async () => {
  const originalFetch = globalThis.fetch;
  let page = 0;

  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    page++;
    const hdrs = new Headers(init?.headers);
    assert.equal(hdrs.get('authorization'), 'Bearer sk-or-v1-models');
    if (page === 1) {
      return new Response(
        JSON.stringify({
          data: [{ id: 'z-model', name: 'Z' }, { id: 'a-model', name: 'A' }],
          nextPageToken: 'p2',
        }),
        { status: 200 }
      );
    }
    return new Response(
      JSON.stringify({
        data: [{ id: 'm-model', name: 'M' }, { id: 'a-model', name: 'A dup' }],
      }),
      { status: 200 }
    );
  }) as typeof fetch;

  try {
    const list = await fetchAllProviderModels({
      provider: 'openrouter',
      apiKey: 'Bearer sk-or-v1-models',
    });
    assert.deepEqual(
      list.map((m) => m.id),
      ['a-model', 'm-model', 'z-model']
    );
    assert.equal(buildOpenAiHeaders('k', true)['X-Title'], 'Koda Studio');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
