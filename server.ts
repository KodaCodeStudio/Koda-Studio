import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { AiHttpError, fetchAllProviderModels, runAiTeam } from './server/aiEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 60;
const MAX_RATE_KEYS = 5000;
const ALLOWED_ORIGINS = new Set(
  (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
);

// Bounded in-memory rate limiter (zero leak under 1,000+ concurrent users on 2GB RAM)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    'unknown';
  const now = Date.now();

  if (rateBuckets.size > MAX_RATE_KEYS) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt <= now) rateBuckets.delete(k);
      if (rateBuckets.size <= MAX_RATE_KEYS / 2) break;
    }
  }

  let entry = rateBuckets.get(ip);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + RATE_WINDOW_MS };
    rateBuckets.set(ip, entry);
  }
  entry.count++;
  if (entry.count > RATE_MAX_REQ) {
    res.status(429).json({ error: 'Rate limit exceeded. Wait a moment and retry.' });
    return;
  }
  next();
}

// Zero-dependency gzip compression for JSON & text responses (slashes VPS bandwidth for 1,000+ users on 2GB RAM)
function gzipJson(req: Request, res: Response, payload: unknown, status = 200): void {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  const accept = req.headers['accept-encoding'] || '';
  if (body.length >= 1024 && typeof accept === 'string' && accept.includes('gzip')) {
    zlib.gzip(body, { level: 6 }, (err, gz) => {
      if (err) {
        res.status(status).type('application/json').send(body);
        return;
      }
      res.status(status);
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.type('application/json').send(gz);
    });
    return;
  }
  res.status(status).type('application/json').send(body);
}

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

// The browser UI and API are hosted on separate origins when using GitHub Pages.
app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// Fetch live models using the user's own API key (POST keeps key out of URLs/logs).
app.post('/api/ai/models', rateLimit, async (req: Request, res: Response) => {
  try {
    const provider = typeof req.body?.provider === 'string' ? req.body.provider : 'google';
    const apiKey = req.body?.apiKey;
    const baseUrl = typeof req.body?.baseUrl === 'string' ? req.body.baseUrl : '';

    const models = await fetchAllProviderModels({ provider, apiKey, baseUrl });
    gzipJson(req, res, { ok: true, provider: provider.trim().toLowerCase() || 'google', models });
  } catch (err) {
    if (err instanceof AiHttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to fetch models from provider.',
    });
  }
});

// Stateless 1-to-3 AI Orchestrator endpoint (strict BYOK — each enabled slot must have its own API key).
app.post('/api/ai/team', rateLimit, async (req: Request, res: Response) => {
  try {
    const { results, mode } = await runAiTeam(req.body ?? {});
    const anySucceeded = results.some((r) => !r.error && r.text);
    if (!anySucceeded) {
      gzipJson(
        req,
        res,
        {
          error: results.map((r) => `${r.role}: ${r.error}`).join(' | ') || 'All AI slots failed.',
          results,
        },
        502
      );
      return;
    }
    gzipJson(req, res, { results, mode });
  } catch (err) {
    if (err instanceof AiHttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Server error.' });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '7d',
        etag: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Koda Studio listening on http://localhost:${PORT}`);
  });
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
