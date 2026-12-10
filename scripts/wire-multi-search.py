#!/usr/bin/env python3
from pathlib import Path

# Wire SearchPage + QuickSearch to multi-source search
for rel, old, new in [
    (
        'src/pages/SearchPage.tsx',
        "import { fetchAnimePostersByIds, searchAnime } from '../api/anilist';",
        "import { fetchAnimePostersByIds } from '../api/anilist';\nimport { searchAnimeEverywhere as searchAnime } from '../api/searchCatalog';",
    ),
    (
        'src/components/QuickSearchModal.tsx',
        "import { searchAnime } from '../api/anilist';",
        "import { searchAnimeEverywhere as searchAnime } from '../api/searchCatalog';",
    ),
]:
    p = Path(rel)
    if not p.exists():
        print('missing', rel)
        continue
    t = p.read_text()
    if 'searchCatalog' in t:
        print(rel, 'already wired')
        continue
    if old not in t:
        print(rel, 'import not found')
        continue
    p.write_text(t.replace(old, new, 1))
    print(rel, 'wired')

# Also re-export convenience from anilist for any other callers - patch searchAnime to delegate
# when results thin? Better: leave anilist searchAnime as pure AL; UI uses everywhere.

print('DONE')
