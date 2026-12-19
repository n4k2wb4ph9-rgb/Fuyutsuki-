#!/usr/bin/env python3
"""Harden AniList catalog load: server GraphQL proxy + client retry."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

server = ROOT / "server.ts"
t = server.read_text(encoding="utf-8")
if "/api/anilist/graphql" not in t:
    insert_at = t.find("  app.post('/api/auth/signup'")
    if insert_at < 0:
        raise SystemExit("signup route not found")
    proxy = """
  // Public AniList GraphQL proxy — avoids client CORS/rate-limit flakes on mobile.
  app.post('/api/anilist/graphql', async (req: Request, res: Response) => {
    try {
      const body = req.body as { query?: unknown; variables?: unknown };
      const query = typeof body?.query === 'string' ? body.query.trim() : '';
      if (!query || query.length > 12000) {
        res.status(400).json({ errors: [{ message: 'Invalid GraphQL query' }] });
        return;
      }
      const variables =
        body?.variables && typeof body.variables === 'object' ? body.variables : {};
      const upstream = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'Fuyu/1.0 (AniList catalog proxy)',
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(20000),
      });
      const text = await upstream.text();
      res.status(upstream.status);
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.send(text);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AniList proxy failed';
      res.status(502).json({ errors: [{ message }] });
    }
  });

"""
    t = t[:insert_at] + proxy + t[insert_at:]
    server.write_text(t, encoding="utf-8")
    print("server proxy added")
else:
    print("server proxy exists")

anilist = ROOT / "src/api/anilist.ts"
at = anilist.read_text(encoding="utf-8")
old = """async function runAniListQuery<T>(
  query: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal
): Promise<T> {
  const response = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ query, variables }),
    signal,
  });
  if (!response.ok) {
    throw new Error(`AniList HTTP ${response.status}`);
  }
  const json = (await response.json()) as { data?: T; errors?: Array<{ message?: string }> };
  if (json.errors?.length) {
    throw new Error(json.errors[0]?.message || 'AniList GraphQL error');
  }
  if (!json.data) {
    throw new Error('AniList returned empty data');
  }
  return json.data;
}"""
new = """async function runAniListQueryOnce<T>(
  endpoint: string,
  query: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal
): Promise<T> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ query, variables }),
    signal,
  });
  if (!response.ok) {
    throw new Error(`AniList HTTP ${response.status}`);
  }
  const json = (await response.json()) as { data?: T; errors?: Array<{ message?: string }> };
  if (json.errors?.length) {
    throw new Error(json.errors[0]?.message || 'AniList GraphQL error');
  }
  if (!json.data) {
    throw new Error('AniList returned empty data');
  }
  return json.data;
}

async function runAniListQuery<T>(
  query: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal
): Promise<T> {
  const endpoints = ['/api/anilist/graphql', ANILIST_ENDPOINT];
  let lastError: unknown;
  for (const endpoint of endpoints) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        return await runAniListQueryOnce<T>(endpoint, query, variables, signal);
      } catch (err) {
        lastError = err;
        if (signal?.aborted) throw err;
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('AniList request failed');
}"""
if "runAniListQueryOnce" not in at:
    if old not in at:
        raise SystemExit("runAniListQuery not found")
    at = at.replace(old, new, 1)
    anilist.write_text(at, encoding="utf-8")
    print("anilist client hardened")
else:
    print("anilist already hardened")

ctx = ROOT / "src/context/AppStateContext.tsx"
ct = ctx.read_text(encoding="utf-8")
old_load = """    async function loadTrending() {
      setIsLoadingTrending(true);
      try {
        const [trending, seasonal] = await Promise.all([
          fetchTrendingAnime(30, controller.signal),
          fetchSimulcasts(20, controller.signal).catch(() => [] as AnimeEntry[]),
        ]);
        if (!mounted) return;
        const byId = new Map<string, AnimeEntry>();
        for (const entry of [...trending, ...seasonal]) {
          if (!byId.has(entry.id)) byId.set(entry.id, entry);
        }
        const liveEntries = Array.from(byId.values());
        if (liveEntries.length === 0) return;
        setTrendingAnime(liveEntries);
        setIsLiveAniList(true);
        registerEntries(liveEntries);
      } catch {
        // Retain fallback catalog if offline or aborted
      } finally {
        if (mounted) {
          setIsLoadingTrending(false);
        }
      }
    }

    loadTrending();"""
new_load = """    async function loadTrending() {
      setIsLoadingTrending(true);
      try {
        let liveEntries: AnimeEntry[] = [];
        for (let attempt = 0; attempt < 3 && mounted && !controller.signal.aborted; attempt++) {
          try {
            const [trending, seasonal] = await Promise.all([
              fetchTrendingAnime(30, controller.signal),
              fetchSimulcasts(20, controller.signal).catch(() => [] as AnimeEntry[]),
            ]);
            if (!mounted) return;
            const byId = new Map<string, AnimeEntry>();
            for (const entry of [...trending, ...seasonal]) {
              if (!byId.has(entry.id)) byId.set(entry.id, entry);
            }
            liveEntries = Array.from(byId.values());
            if (liveEntries.length > 0) break;
          } catch {
            // retry
          }
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
        if (!mounted) return;
        if (liveEntries.length === 0) return;
        setTrendingAnime(liveEntries);
        setIsLiveAniList(true);
        registerEntries(liveEntries);
      } catch {
        // Retain prior catalog if offline or aborted
      } finally {
        if (mounted) {
          setIsLoadingTrending(false);
        }
      }
    }

    loadTrending();"""
if old_load in ct:
    ct = ct.replace(old_load, new_load, 1)
    ctx.write_text(ct, encoding="utf-8")
    print("AppStateContext retry OK")
elif "attempt < 3 && mounted" in ct:
    print("AppStateContext already retried")
else:
    print("WARN AppStateContext")
print("DONE")
