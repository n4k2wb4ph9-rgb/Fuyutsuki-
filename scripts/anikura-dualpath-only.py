#!/usr/bin/env python3
"""Minimal dual-path Anikura fetch — browser falls back when Render proxy is blocked."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
cat = ROOT / "src/services/anikuraCatalog.ts"
t = cat.read_text(encoding="utf-8")

if "directUrl = `https://anikura.club/api/v1/" in t:
    print("already dual-path")
else:
    old = """async function fetchAnikuraData(path: string, params: URLSearchParams, signal?: AbortSignal): Promise<unknown> {
  const query = params.toString();
  const url = `${API_PREFIX}/${path}${query ? `?${query}` : ''}`;
  const timeout = withRequestTimeout(signal);
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: timeout.signal,
    });
    const payload = await response.json() as unknown;
    const envelope = asRecord(payload);
    if (!response.ok || envelope?.ok !== true) {
      const message = nonEmptyString(envelope?.error) || `Anikura ${path} request failed.`;
      throw new Error(message);
    }
    return envelope.data;
  } finally {
    timeout.dispose();
  }
}"""
    new = """async function parseAnikuraEnvelope(response: Response, path: string): Promise<unknown> {
  const payload = await response.json() as unknown;
  const envelope = asRecord(payload);
  if (!response.ok || envelope?.ok !== true) {
    const message = nonEmptyString(envelope?.error) || `Anikura ${path} request failed.`;
    throw new Error(message);
  }
  return envelope.data;
}

async function fetchAnikuraData(path: string, params: URLSearchParams, signal?: AbortSignal): Promise<unknown> {
  const query = params.toString();
  const proxyUrl = `${API_PREFIX}/${path}${query ? `?${query}` : ''}`;
  const directUrl = `https://anikura.club/api/v1/${path}${query ? `?${query}` : ''}`;
  const timeout = withRequestTimeout(signal);
  try {
    try {
      const response = await fetch(proxyUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: timeout.signal,
      });
      return await parseAnikuraEnvelope(response, path);
    } catch (proxyError) {
      if (typeof console !== 'undefined') {
        console.warn('[Anikura] proxy failed, trying direct API', proxyError);
      }
      const response = await fetch(directUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: timeout.signal,
        mode: 'cors',
      });
      const data = await parseAnikuraEnvelope(response, path);
      if (typeof console !== 'undefined') {
        console.log('[Anikura] direct API ok', path, query);
      }
      return data;
    }
  } finally {
    timeout.dispose();
  }
}"""
    if old not in t:
        raise SystemExit("fetchAnikuraData pattern not found — repo may have diverged")
    t = t.replace(old, new, 1)
    print("installed dual-path")

t = t.replace("const REQUEST_TIMEOUT_MS = 6_000;", "const REQUEST_TIMEOUT_MS = 12_000;")
for v in ("v1", "v2", "v3", "v4"):
    t = t.replace(
        f"const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.{v}:'",
        "const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.v5:'",
    )
cat.write_text(t, encoding="utf-8")

# Harden server proxy
srv = ROOT / "server.ts"
st = srv.read_text(encoding="utf-8")
old = """      const upstreamUrl = new URL(`https://anikura.club/api/v1${endpoint.path}`);
      upstreamUrl.search = params.toString();
      const upstream = await fetch(upstreamUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });"""
new = """      const upstreamUrl = new URL(`https://anikura.club/api/v1${endpoint.path}`);
      upstreamUrl.search = params.toString();
      const upstreamHeaders: Record<string, string> = {
        Accept: 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Referer: 'https://anikura.club/',
        'Accept-Language': 'en-US,en;q=0.9',
      };
      let upstream = await fetch(upstreamUrl, {
        method: 'GET',
        headers: upstreamHeaders,
        signal: controller.signal,
      });
      if (!upstream.ok && [403, 429, 500, 502, 503].includes(upstream.status)) {
        await new Promise((r) => setTimeout(r, 400));
        upstream = await fetch(upstreamUrl, {
          method: 'GET',
          headers: upstreamHeaders,
          signal: controller.signal,
        });
      }"""
if old in st:
    st = st.replace(old, new, 1)
    print("server hardened")
else:
    print("server already patched or missing")
st = st.replace(
    "const timeout = setTimeout(() => controller.abort(), 6_000);",
    "const timeout = setTimeout(() => controller.abort(), 12_000);",
    1,
)
srv.write_text(st, encoding="utf-8")

pt = ROOT / "src/services/anikuraCatalog.test.ts"
if pt.exists():
    tt = pt.read_text(encoding="utf-8")
    for v in ("v1", "v2", "v3", "v4"):
        tt = tt.replace(f"anikura.response-cache.{v}:", "anikura.response-cache.v5:")
    pt.write_text(tt, encoding="utf-8")
print("DONE")
