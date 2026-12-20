# Koda Studio deployment

## Frontend (GitHub Pages)

The repository is a project site, so its URL is:

https://rafyvoidex-alt.github.io/Koda-Studio/

The workflow in `.github/workflows/deploy-pages.yml` builds the Vite app and publishes `dist/` on every push to `main`.

In GitHub, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions** if it is not already selected. The Pages workflow then deploys the site.

## AI API (required for AI features)

GitHub Pages cannot run the Express/Node API in `server.ts`. The editor UI can be hosted on Pages, but AI requests and live model discovery require the API service to be running separately.

This repository includes a Render Blueprint (`render.yaml`) and Dockerfile for that API:

1. Connect this GitHub repository to Render and deploy the `koda-studio-api` web service from the Blueprint.
2. Copy the deployed service's HTTPS URL.
3. In GitHub, open **Settings → Secrets and variables → Actions → Variables** and create a repository variable named `VITE_API_BASE_URL` with that HTTPS URL (no trailing slash).
4. Push a commit or run the Pages workflow again so the frontend is rebuilt with that API URL.

The API allows browser requests only from the GitHub Pages origin configured by `CORS_ORIGINS`. Update that server environment variable if the frontend origin changes. API keys remain BYOK: users enter their own provider keys in Koda Studio; do not commit real keys to the repository.

## GitHub Pages URL limitation

A repository named `Koda-Studio` owned by `rafyvoidex-alt` is published below the owner's domain at `rafyvoidex-alt.github.io/Koda-Studio/`. The separate hostname `kodastudio.github.io` belongs to a GitHub account or organization named `kodastudio`; the repository name alone cannot create that hostname.
