#!/usr/bin/env python3
from pathlib import Path
import re
p = Path('src/utils/catalog.ts')
t = p.read_text()
# Replace any filterHeroBannerItems implementation with the correct one
new_fn = '''export function filterHeroBannerItems<
  T extends {
    bannerImage?: string | null;
    heroUrl?: string | null;
    posterUrl?: string | null;
  }
>(items: T[], limit: number = 12): T[] {
  const hasArt = (value?: string | null) => Boolean(value && value.trim());
  const withArt = items.filter(
    (item) => hasArt(item.bannerImage) || hasArt(item.heroUrl) || hasArt(item.posterUrl)
  );
  return withArt.slice(0, Math.max(1, limit));
}'''
t2, n = re.subn(
    r'export function filterHeroBannerItems[\s\S]*?\n\}',
    new_fn,
    t,
    count=1,
)
if n != 1:
    raise SystemExit(f'replace count {n}')
p.write_text(t2)
print('filterHeroBannerItems fixed')
