# Koda Studio — deployment and operations

## GitHub Pages — required configuration

The source repository is currently `KodaCodeStudio/Koda-Studio`. The project-site URL is:

https://kodacodestudio.github.io/Koda-Studio/

**Important: set GitHub Pages publishing source to GitHub Actions.**
In GitHub open **Settings → Pages → Build and deployment → Source → GitHub Actions**. Do not leave it on **Deploy from a branch**. The repository previously had both the automatic branch/Jekyll publisher and the Vite build workflow publishing to the same Pages site; the branch publisher serves the unbuilt source tree and can replace the working compiled artifact, resulting in a blank page. The `.github/workflows/deploy-pages.yml` workflow is the one that builds Vite `dist/` and deploys it.

After changing the Source setting, run **Actions → Build and deploy Koda Studio → Run workflow** and wait for both build and deploy jobs to complete successfully.

The Vite project-site base is `/Koda-Studio/`. If the repository is renamed, update the `base` setting in `vite.config.ts` and the Pages workflow build step to match the new repository path before publishing. A root account URL requires a repository named `KodaCodeStudio.github.io`; renaming this project repository to `Koda` changes its project URL to `https://kodacodestudio.github.io/Koda/`.

## AI API service

GitHub Pages is static hosting and cannot run the Express API in `server.ts`. The frontend requires a separately deployed API service for:
- `POST /api/ai/team` — AI team orchestration.
- `POST /api/ai/models` — provider model discovery.
- `GET /api/health` — health check.

The repository includes `Dockerfile` and `railway.json`. Deploy the repository's API service to Railway, then set:
- Railway service variable `CORS_ORIGINS=https://kodacodestudio.github.io`
- GitHub repository Actions variable `VITE_API_BASE_URL` to the deployed API's public HTTPS URL (without a trailing slash).

Re-run the Pages workflow after setting `VITE_API_BASE_URL`.

The application supports BYOK integrations for Google Gemini, OpenAI, Anthropic, DeepSeek, Groq, OpenRouter, Mistral, xAI, Together AI, Fireworks AI, Cohere, Perplexity and custom OpenAI-compatible endpoints. Users must supply their own provider API keys in the app; do not commit provider keys.

## Resource limits and source visibility

GitHub Pages is static hosting and has no configurable server RAM. The API host allocates RAM according to its service plan. Browser JavaScript can always be inspected; minification and disabled source maps only discourage casual inspection and do not make frontend code private.
