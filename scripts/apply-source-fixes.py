#!/usr/bin/env python3
"""Fix all player sources: BitPlay URL validation, AcuAnime timeout, chain logging."""
from pathlib import Path
import sys

ROOT = Path('.')

p = ROOT / 'src/api/stream.ts'
t = p.read_text()
old = """export function hasValidStreamUrl(rawUrl?: string | null): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || /no-streams/i.test(trimmed)) return false;
  if (trimmed.startsWith('magnet:?')) return true;
  if (trimmed.startsWith('/api/proxy') || trimmed.startsWith('/api/stream/')) {
    return true;
  }
  const lower = trimmed.toLowerCase();
  const cleanPath = lower.split('?')[0];
  return (
    lower.includes('.m3u8') ||
    lower.includes('/play/') ||
    lower.includes('/hls/') ||
    cleanPath.endsWith('.mp4')
  );
}"""
new = """export function hasValidStreamUrl(rawUrl?: string | null): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || /no-streams/i.test(trimmed)) return false;
  if (trimmed.startsWith('magnet:?')) return true;
  if (trimmed.startsWith('/api/proxy') || trimmed.startsWith('/api/stream/')) {
    return true;
  }
  if (!/^https?:\\/\\//i.test(trimmed)) return false;
  const lower = trimmed.toLowerCase();
  const cleanPath = lower.split('?')[0];
  return (
    lower.includes('.m3u8') ||
    lower.includes('/play/') ||
    lower.includes('/hls/') ||
    (lower.includes('/torrent/') && lower.includes('/stream/')) ||
    cleanPath.endsWith('.mp4') ||
    cleanPath.endsWith('.webm') ||
    cleanPath.endsWith('.m4v')
  );
}"""
if old in t:
    t = t.replace(old, new, 1)
    print('hasValidStreamUrl patched')
else:
    print('hasValidStreamUrl already patched or missing', file=sys.stderr)

old_hls = """export function isHlsStream(
  stream: Pick<ClientStreamResult, 'm3u8Url' | 'videoUrl' | 'isHls'>
): boolean {
  if (typeof stream.isHls === 'boolean') return stream.isHls;
  const raw = stream.m3u8Url || stream.videoUrl || '';
  if (raw.startsWith('/api/proxy') || raw.startsWith('/api/stream/playlist')) {
    return true;
  }
  const target = raw.toLowerCase();
  const cleanTarget = target.split('?')[0];
  if (cleanTarget.endsWith('.mp4') || cleanTarget.endsWith('.webm')) {
    return false;
  }
  return (
    target.includes('.m3u8') ||
    target.includes('/hls/') ||
    isPenguPlayUrl(target)
  );
}"""
new_hls = """export function isHlsStream(
  stream: Pick<ClientStreamResult, 'm3u8Url' | 'videoUrl' | 'isHls'>
): boolean {
  if (typeof stream.isHls === 'boolean') return stream.isHls;
  const raw = stream.m3u8Url || stream.videoUrl || '';
  if (raw.startsWith('/api/proxy') || raw.startsWith('/api/stream/playlist')) {
    return true;
  }
  const target = raw.toLowerCase();
  const cleanTarget = target.split('?')[0];
  if (
    cleanTarget.endsWith('.mp4') ||
    cleanTarget.endsWith('.webm') ||
    cleanTarget.endsWith('.m4v') ||
    (target.includes('/torrent/') && target.includes('/stream/'))
  ) {
    return false;
  }
  return (
    target.includes('.m3u8') ||
    target.includes('/hls/') ||
    isPenguPlayUrl(target)
  );
}"""
if old_hls in t:
    t = t.replace(old_hls, new_hls, 1)
    print('isHlsStream patched')
p.write_text(t)

p = ROOT / 'lib/stream-providers/acuanime.ts'
t = p.read_text()
t2 = t.replace(
    'const timeoutMs = Math.min(params.timeoutMs ?? 12_000, 12_000);',
    'const timeoutMs = Math.min(params.timeoutMs ?? 20_000, 25_000);',
)
if t2 != t:
    print('acuanime timeout patched')
t = t2
if 'AcuAnime returned no playable video streams' not in t:
    t = t.replace(
        """  if (validEntries.length === 0) {
    throw new StreamResolutionError({
      message:
        'Stream providers are currently down. Please try again later or select a different episode.',
      code: 'NO_HLS_STREAM',
      attemptedProviders: ['AcuAnime'],
      canRetrySkipFirst: false,
    });
  }""",
        """  if (validEntries.length === 0) {
    console.warn('[AcuAnime] no playable streams', {
      total: streams.length,
      kitsuId: options?.kitsuId,
      episode: options?.episode,
    });
    throw new StreamResolutionError({
      message: 'AcuAnime returned no playable video streams for this episode.',
      code: 'NO_HLS_STREAM',
      attemptedProviders: ['AcuAnime'],
      canRetrySkipFirst: true,
    });
  }""",
    )
    print('acuanime empty-stream msg patched')
if "console.log('[AcuAnime] ok'" not in t:
    t = t.replace(
        'const json = (await response.json()) as AcuAnimeStreamsResponse;\n      return parseAcuAnimeStreamsResponse',
        "const json = (await response.json()) as AcuAnimeStreamsResponse;\n      console.log('[AcuAnime] ok', endpoint, 'streams', Array.isArray(json.streams) ? json.streams.length : 0);\n      return parseAcuAnimeStreamsResponse",
    )
p.write_text(t)

p = ROOT / 'lib/stream-providers/index.ts'
t = p.read_text()
old_loop = """  for (const provider of candidates) {
    attemptedProviders.push(provider.id);
    try {
      return await provider.resolve(params);
    } catch (error) {
      if (error instanceof StreamResolutionError) {
        lastError = error;
        details[provider.id] = error.message;
      } else {
        details[provider.id] =
          error instanceof Error ? error.message : 'Provider resolution failed';
      }
    }
  }"""
new_loop = """  const ordered =
    params.skipFirst && candidates.length > 1 ? candidates.slice(1) : candidates;

  for (const provider of ordered) {
    attemptedProviders.push(provider.id);
    try {
      console.log('[resolveStream] trying', provider.id, provider.name);
      const result = await provider.resolve(params);
      console.log('[resolveStream] success', provider.id, result.providerName);
      return result;
    } catch (error) {
      if (error instanceof StreamResolutionError) {
        lastError = error;
        details[provider.id] = error.message;
        console.warn('[resolveStream] failed', provider.id, error.code, error.message);
      } else {
        details[provider.id] =
          error instanceof Error ? error.message : 'Provider resolution failed';
        console.warn('[resolveStream] failed', provider.id, details[provider.id]);
      }
    }
  }"""
if old_loop in t:
    t = t.replace(old_loop, new_loop, 1)
    print('index loop patched')
if 'const tried =' not in t:
    t = t.replace(
        """  throw new StreamResolutionError({
    message: allFailedNoStream
      ? 'Stream providers are currently down. Please try again later or select a different episode.'
      : lastError?.message ||
        'Stream providers are currently down. Please try again later or select a different episode.',
    code: lastError?.code ?? 'ALL_FAILED',
    attemptedProviders,
    canRetrySkipFirst: lastError?.canRetrySkipFirst ?? false,
    details,
  });
}""",
        """  const tried = attemptedProviders.join(' → ') || 'none';
  const detailBits = Object.entries(details)
    .map(([id, msg]) => `${id}: ${msg}`)
    .join(' | ');
  throw new StreamResolutionError({
    message: allFailedNoStream
      ? `Stream providers are currently down (tried ${tried}). Try another episode or source.`
      : lastError?.message ||
        `Stream providers are currently down (tried ${tried}).`,
    code: lastError?.code ?? 'ALL_FAILED',
    attemptedProviders,
    canRetrySkipFirst:
      lastError?.canRetrySkipFirst ??
      (attemptedProviders.length > 0 && !params.skipFirst),
    details: {
      ...details,
      chain: tried,
      summary: detailBits.slice(0, 500),
    },
  });
}""",
    )
    print('index error msg patched')
p.write_text(t)

p = ROOT / 'lib/stream-providers/stremio.ts'
t = p.read_text()
old_s = """        throw new StreamResolutionError({
          message:
            'Stream providers are currently down. Please try again later or select a different episode.',
          code: 'NO_HLS_STREAM',
          attemptedProviders: [this.name],
          canRetrySkipFirst: !params.skipFirst && candidates.length > 1,
        });"""
new_s = """        throw new StreamResolutionError({
          message:
            'PenguPlay returned no playable streams for this episode.',
          code: 'NO_HLS_STREAM',
          attemptedProviders: [this.name],
          canRetrySkipFirst: true,
        });"""
if old_s in t:
    t = t.replace(old_s, new_s, 1)
    print('stremio msg patched')
p.write_text(t)

print('ALL SOURCE FIXES APPLIED')
