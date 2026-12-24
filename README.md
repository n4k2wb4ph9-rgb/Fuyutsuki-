# Anikura

Apple TV-inspired anime discovery and playback UI, with an Express API for catalog metadata, stream providers, OAuth, and account-list imports.

## Requirements and local development

- Node.js **20.19+** (Vite 8 requirement)
- npm (the repository also keeps a Bun lockfile)

```sh
npm install
cp .env.example .env.local
npm run dev
```

The app is served at `http://localhost:3000`. The Express server serves Vite middleware in development and the built `dist/` app in production.

## Checks

```sh
npm test       # node:test suites, run through tsx
npm run lint   # TypeScript check
npm run build  # production client build
```

Tests should not need OAuth credentials or live streaming accounts. Provider integration diagnostics do contact their configured upstreams and are exposed separately at `/api/stream/diagnostics`.

## Configuration

Copy `.env.example` and configure only the services you use. Key settings:

- `STREMIO_MANIFEST_URL`: Stremio-compatible stream addon manifest.
- `USE_LOCAL_PROXY`: set to `false` to disable the local HLS proxy. The proxy rejects private-address targets, validates DNS answers and redirect destinations, and applies per-IP request limits; deploy with network egress controls as an additional SSRF safeguard.
- `TORRENTIO_ENABLED`, `BITPLAY_URL`, `ANIKOTO_API_BASE`: optional stream integrations.
- `ANILIST_CLIENT_ID` / `ANILIST_CLIENT_SECRET`, `MAL_CLIENT_ID` / `MAL_CLIENT_SECRET`, `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, and Apple Sign In variables: OAuth provider credentials. Register each callback URL to match its corresponding `*_REDIRECT_URI`. The frontend and API must share the same site origin for the browser-bound OAuth state cookie.
- `PUBLIC_APP_URL`: canonical frontend URL used after OAuth callbacks.
- `AUTH_ENCRYPTION_KEY`: optional explicit key of at least 32 characters; generate a strong value with `openssl rand -hex 32`. When unset, the server creates a private 32-byte key file inside `AUTH_DATA_DIR`. Keep the configured key stable, or keep `AUTH_DATA_DIR` persistent, so stored OAuth provider tokens remain decryptable across restarts and deploys.
- `TMDB_ACCESS_TOKEN` (recommended) or `TMDB_API_KEY`: optional server-only TMDB credentials for Anime Detail posters. The v4 read token is sent in the backend Authorization header; neither credential is exposed to Vite. `TMDB_READ_ACCESS_TOKEN` remains accepted as a legacy server variable. `/api/tmdb/health` reports configuration status without revealing secrets.
- `VITE_FANART_API_KEY` and `VITE_TVDB_API_KEY`: optional catalog/artwork integrations. Values prefixed with `VITE_` are bundled into browser code; do not put private secrets in them.

Never commit `.env` or `.env.local` files.

## Authentication data and deployment limits

The current account implementation is file-backed (`data/users.json`). Set `AUTH_DATA_DIR` to a **persistent, private disk path** in production; the directory and files are created with restrictive permissions and account-store writes use an atomic rename. If `AUTH_ENCRYPTION_KEY` is unset, the server generates `.oauth-encryption-key` in this directory with owner-only permissions. Persist the whole directory to retain OAuth access after redeploys. This backend is suitable only for a **single application instance** with persistent storage. Do not run multiple replicas against separate local disks: accounts, sessions, encryption keys, and short-lived OAuth exchange codes would not be shared. Multi-instance deployment requires moving the auth store to a shared transactional database before enabling replicas. OAuth provider tokens, encryption keys, and session records are sensitive data; restrict access to the mounted volume and host.

The server trusts one reverse proxy hop for client IP detection. If deploying behind a different proxy topology, review the Express `trust proxy` setting before relying on rate-limit client identity.

## GitHub automation

Manual maintenance workflows validate generated changes and open reviewable pull requests rather than pushing directly to their base branch. Repository settings must allow GitHub Actions to create pull requests for these workflows to complete. Automated CI runs tests, typechecking, and the production build on pushes and pull requests.

## Content advisory overrides

Per-title severity levels are stored in `src/data/contentAdvisories.override.json` keyed by the anime's canonical Kitsu ID (`"kitsu:<id>"`):

```json
{
  "kitsu:11614": {
    "violence": "mild",
    "profanity": "moderate",
    "alcohol": "mild",
    "frightening": "mild"
  }
}
```

Supported descriptor keys (`violence`, `profanity`, `alcohol`, `frightening`, `nudity`, `gore`) accept explicit severity strings (`"mild"`, `"moderate"`, `"severe"`). When no override entry exists, the player falls back to whitelisted AniList content tags (displayed without invented severity levels), then the age rating, and finally `"Not yet rated"`.

