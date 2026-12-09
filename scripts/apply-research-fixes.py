#!/usr/bin/env python3
from pathlib import Path
import re
import json

# AniSkip episodeLength
p = Path("src/api/aniskip.ts")
t = p.read_text()
t2 = re.sub(
    r"const qs = new URLSearchParams\(\);\n  for \(const t of SKIP_TYPES\) qs\.append\('types', t\);\n  qs\.set\('episodeLength', String\(options\?\.episodeLength \?\? 0\)\);",
    """const qs = new URLSearchParams();
  for (const t of SKIP_TYPES) qs.append('types', t);
  // AniSkip rejects NaN/0; default to a typical 24-min episode (1440s)
  const episodeLength =
    typeof options?.episodeLength === 'number' &&
    Number.isFinite(options.episodeLength) &&
    options.episodeLength > 30
      ? Math.round(options.episodeLength)
      : 1440;
  qs.set('episodeLength', String(episodeLength));""",
    t,
    count=1,
)
if t2 == t:
    print("WARN aniskip pattern")
else:
    p.write_text(t2)
    print("aniskip fixed")

# torrentio magnetUri -> magnetUrl and dedupe
tor = Path("lib/stream-providers/torrentio.ts")
tt = tor.read_text()
tt = tt.replace("magnetUri:", "magnetUrl:")
while "magnetUrl: magnet,\n          magnetUrl: magnet," in tt:
    tt = tt.replace("magnetUrl: magnet,\n          magnetUrl: magnet,", "magnetUrl: magnet,")
while "magnetUrl: magnet,\n        magnetUrl: magnet," in tt:
    tt = tt.replace("magnetUrl: magnet,\n        magnetUrl: magnet,", "magnetUrl: magnet,")
tor.write_text(tt)
print("torrentio magnetUrl cleaned")

# Menu Isekai
side = Path("src/components/AppSidebar.tsx")
s = side.read_text()
s2 = s.replace("{ to: '/genre/comedy', label: 'Comedy' },", "{ to: '/genre/isekai', label: 'Isekai' },")
side.write_text(s2)
print("menu isekai" if s2 != s else "menu unchanged")

# vite dirname
vc = Path("vite.config.ts")
v = vc.read_text()
if "__dirname" in v:
    vc.write_text(v.replace("__dirname", "import.meta.dirname"))
    print("vite dirname")

# tsconfig exclude
tc = Path("tsconfig.json")
data = json.loads(tc.read_text())
data["exclude"] = ["dist", "scripts", "**/*.test.ts", "**/*.test.tsx"]
tc.write_text(json.dumps(data, indent=2) + "\n")
print("tsconfig")

# Player skip effect with duration
pl = Path("src/components/AppleTVPlayer.tsx")
pt = pl.read_text()
old = """  // Load AniSkip intro / outro / recap timestamps (MAL ID via prop or AniList lookup)
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    setSkipIntervals([]);
    skippedSegmentsRef.current = new Set();

    loadSkipTimesForEpisode({
      malId,
      anilistId,
      episode: episodeNumber,
      signal: controller.signal,
    })
      .then((intervals) => {
        if (cancelled) return;
        setSkipIntervals(intervals);
      })
      .catch(() => {
        // Non-fatal — player still works without skip data
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [malId, anilistId, episodeNumber]);
"""
new = """  // Load AniSkip intro / outro / recap timestamps (MAL ID via prop or AniList lookup).
  // Re-fetch once media duration is known so episodeLength is accurate.
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    if (duration <= 0) {
      setSkipIntervals([]);
      skippedSegmentsRef.current = new Set();
    }

    loadSkipTimesForEpisode({
      malId,
      anilistId,
      episode: episodeNumber,
      episodeLength: duration > 30 ? duration : undefined,
      signal: controller.signal,
    })
      .then((intervals) => {
        if (cancelled) return;
        setSkipIntervals(intervals);
      })
      .catch(() => {
        // Non-fatal — player still works without skip data
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [malId, anilistId, episodeNumber, duration]);
"""
if old in pt:
    pl.write_text(pt.replace(old, new, 1))
    print("player aniskip duration")
else:
    print("WARN player effect not found - may already be patched")

print("RESEARCH FIXES DONE")
