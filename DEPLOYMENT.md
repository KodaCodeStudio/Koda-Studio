# Koda Studio — deployment and operations

## Live frontend

The GitHub account login is `KodaCodeStudio` and this is a project repository named `Koda-Studio`. Its GitHub Pages URL is:

https://kodacodestudio.github.io/Koda-Studio/

The GitHub Actions Pages build and deploy workflow publishes the Vite `dist/` output. Keep `GITHUB_PAGES=true` and the Vite base path set to `/Koda-Studio/`.

## Why the shorter hostname is different

A GitHub project repository uses `https://<username>.github.io/<repository>/`. A root user site at `https://kodacodestudio.github.io/` requires a separate repository named exactly `KodaCodeStudio.github.io` (GitHub lowercases the hostname). The names `koda.github.io` or `kodastudio.github.io` would require the matching GitHub account/organization or a verified custom domain with DNS; this account is currently `KodaCodeStudio`.

## AI API service

GitHub Pages is static hosting and cannot run the Express API in `server.ts`. The frontend needs a separate Node/Bun API service for:
- `POST /api/ai/team` — the one-to-three-agent AI orchestrator.
- `POST /api/ai/models` — live model discovery for providers.
- `GET /api/health` — health check.

A Railway Docker deployment configuration is included in `railway.json`; it builds from `Dockerfile` and health-checks `/api/health`.

After creating/deploying the Railway service:
1. Set the Railway service variable `CORS_ORIGINS` to `https://kodacodestudio.github.io,https://rafyvoidex-alt.github.io`.
2. Copy its generated HTTPS domain.
3. Add a GitHub repository Actions variable named `VITE_API_BASE_URL` containing that exact URL, with no trailing slash.
4. Re-run the **Build and deploy Koda Studio** workflow so the static frontend is rebuilt with the API URL.

The project already supports 13 Bring-Your-Own-Key provider options: Google Gemini, OpenAI, Anthropic, DeepSeek, Groq, OpenRouter, Mistral, xAI, Together AI, Fireworks AI, Cohere, Perplexity, and a custom OpenAI-compatible endpoint. Each user supplies their own API key in the in-app AI settings. Keys are not committed to this repository or bundled as server secrets.

## Memory and performance

GitHub Pages does not allocate configurable server RAM. RAM is allocated to the separate API service by its hosting plan. Start with the Railway plan you have selected and monitor actual memory usage before upgrading; no paid resource tier is selected automatically.

The production Vite build minifies JavaScript and disables source maps. That reduces casual source inspection but does not make client-side JavaScript private or secret.
