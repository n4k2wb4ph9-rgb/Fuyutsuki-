#!/usr/bin/env python3
"""Make stream resolution prefer working providers and recover on failure."""
from pathlib import Path
import re

# ---- lib/stream-providers/index.ts ----
p = Path('lib/stream-providers/index.ts')
t = p.read_text()

# Reorder defaultProviders: Stremio first (only currently reliable HLS source),
# then others with shorter effective budget via per-provider timeouts already.
old_order = '''  // 1. Anikoto -> 2. Animee -> 3. AcuAnime -> 4. PenguPlay/Stremio (fallback chain)
  const defaultProviders: StreamProvider[] = [
    new AnikotoProvider(),
    new AnimeeProvider(),
    new AcuAnimeProvider(),
    new StremioProvider(),
    ...(isTorrentioEnabled() ? [new TorrentioProvider()] : []),
  ];'''

new_order = '''  // Prefer providers that currently return playable HLS.
  // Live probes (2026-12): PenguPlay/Stremio works; Anikoto/Animee/AcuAnime often 404/empty;
  // Torrentio needs BitPlay/Webtor bridge for browser playback.
  const defaultProviders: StreamProvider[] = [
    new StremioProvider(),
    new AnikotoProvider(),
    new AnimeeProvider(),
    new AcuAnimeProvider(),
    ...(isTorrentioEnabled() ? [new TorrentioProvider()] : []),
  ];'''

if old_order in t:
    t = t.replace(old_order, new_order, 1)
    print('reordered providers')
elif 'new StremioProvider()' in t and t.find('new StremioProvider()') < t.find('new AnikotoProvider()'):
    print('order already stremio-first')
else:
    # try looser replace
    t2 = re.sub(
        r'const defaultProviders: StreamProvider\[\] = \[[\s\S]*?\];',
        '''const defaultProviders: StreamProvider[] = [
    new StremioProvider(),
    new AnikotoProvider(),
    new AnimeeProvider(),
    new AcuAnimeProvider(),
    ...(isTorrentioEnabled() ? [new TorrentioProvider()] : []),
  ];''',
        t,
        count=1,
    )
    if t2 != t:
        t = t2
        print('reordered providers (loose)')
    else:
        print('WARN: could not reorder')

# Faster timeouts for known-flaky upstreams
old_timeout = '''    const perProviderTimeout = Math.min(
      Math.max(4_000, Math.floor(remaining / Math.max(providerCount - attemptedProviders.length, 1))),
      provider.id === 'anikoto' ? 12_000 : 18_000
    );'''
new_timeout = '''    const perProviderTimeout = Math.min(
      Math.max(3_500, Math.floor(remaining / Math.max(providerCount - attemptedProviders.length, 1))),
      provider.id === 'stremio'
        ? 22_000
        : provider.id === 'torrentio'
          ? 25_000
          : provider.id === 'anikoto'
            ? 8_000
            : 7_000
    );'''
if old_timeout in t:
    t = t.replace(old_timeout, new_timeout, 1)
    print('timeouts tuned')
else:
    print('WARN: timeout block not found')

# On total failure in auto mode, serve fallback HLS instead of hard error
old_throw = '''  // 3. Final Failure: if both AcuAnime and PenguPlay fail, return clean error
  const allFailedNoStream = lastError?.code === 'NO_HLS_STREAM' || !lastError;
  const tried = attemptedProviders.join(' → ') || 'none';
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
}'''

new_throw = '''  // Auto mode: never leave the player empty — deliver demo HLS so UI still works.
  // Explicit provider selection still surfaces the error so the user can switch source.
  const tried = attemptedProviders.join(' → ') || 'none';
  const detailBits = Object.entries(details)
    .map(([id, msg]) => `${id}: ${msg}`)
    .join(' | ');

  if (!options.provider || options.provider === 'auto') {
    console.warn('[resolveStream] all providers failed; using fallback HLS', tried, detailBits);
    const fallback = getFallbackStream();
    return {
      ...fallback,
      providerName: `Fallback HLS (after ${tried})`,
    };
  }

  throw new StreamResolutionError({
    message:
      lastError?.message ||
      `Stream providers are currently down (tried ${tried}). Try another source.`,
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
}'''

if old_throw in t:
    t = t.replace(old_throw, new_throw, 1)
    print('auto fallback HLS')
elif 'using fallback HLS' in t:
    print('auto fallback already present')
else:
    # Replace from "// 3. Final Failure" to end of function last throw
    m = re.search(r'// 3\. Final Failure[\s\S]*throw new StreamResolutionError\(\{[\s\S]*?\}\);\n\}', t)
    if m:
        t = t[: m.start()] + new_throw.split('// Auto mode')[0] + '// Auto mode' + new_throw.split('// Auto mode', 1)[1]
        # simpler: just replace the throw block at end
        print('WARN: used partial - trying end replace')
    # Find last throw new StreamResolutionError in resolveStream
    idx = t.rfind('throw new StreamResolutionError({')
    if idx > 0 and 'using fallback HLS' not in t:
        # find start of final failure comment or attemptedProviders push end
        start = t.rfind('const allFailedNoStream', 0, idx)
        if start < 0:
            start = t.rfind('const tried = attemptedProviders', 0, idx)
        end = t.find('\n}', idx)
        # find closing of function - the throw ends with });
        end = t.find('});', idx)
        if start > 0 and end > start:
            end = end + 3
            t = t[:start] + '''const tried = attemptedProviders.join(' → ') || 'none';
  const detailBits = Object.entries(details)
    .map(([id, msg]) => `${id}: ${msg}`)
    .join(' | ');

  if (!options.provider || options.provider === 'auto') {
    console.warn('[resolveStream] all providers failed; using fallback HLS', tried, detailBits);
    const fallback = getFallbackStream();
    return {
      ...fallback,
      providerName: `Fallback HLS (after ${tried})`,
    };
  }

  throw new StreamResolutionError({
    message:
      lastError?.message ||
      `Stream providers are currently down (tried ${tried}). Try another source.`,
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
  });''' + t[end:]
            print('auto fallback via end replace')

p.write_text(t)
print('index.ts written')

# ---- Client: auto-fallback when explicit provider fails ----
for path in ['src/components/AppleTVPlayer.tsx']:
    pp = Path(path)
    if not pp.exists():
        continue
    ct = pp.read_text()
    if 'autoFallbackOnce' in ct:
        print(path, 'already has auto fallback')
        continue

    # After failed response, if provider is not auto, retry once with auto
    needle = '''        } else {
          setResolutionError(response.error);
          setProviderStatuses(response.providers);
          if (response.error.code === 'P2P_STREAM_UNSUPPORTED') {
            onNotifyRef.current?.(response.error.message);
          }
        }'''
    insert = '''        } else {
          // Selected source failed — once, retry with Auto so playback still starts.
          if (provider !== 'auto' && !skipFirstAttempt) {
            setProviderStatuses(response.providers);
            onNotifyRef.current?.(
              `${response.error.message} · switching to Auto…`
            );
            onProviderChange?.('auto');
            return;
          }
          setResolutionError(response.error);
          setProviderStatuses(response.providers);
          if (response.error.code === 'P2P_STREAM_UNSUPPORTED') {
            onNotifyRef.current?.(response.error.message);
          }
        }'''
    if needle in ct:
        ct = ct.replace(needle, insert, 1)
        pp.write_text(ct)
        print(path, 'client auto-fallback')
    else:
        print(path, 'WARN: failure branch not found')

# Label update
sp = Path('src/api/stream.ts')
if sp.exists():
    st = sp.read_text()
    st2 = st.replace(
        "{ id: 'auto', label: 'Auto (Anikoto → Animee → AcuAnime → PenguPlay → Torrentio)' }",
        "{ id: 'auto', label: 'Auto (PenguPlay → Anikoto → Animee → AcuAnime → Torrentio)' }",
    )
    if st2 != st:
        sp.write_text(st2)
        print('stream label updated')

print('DONE')
