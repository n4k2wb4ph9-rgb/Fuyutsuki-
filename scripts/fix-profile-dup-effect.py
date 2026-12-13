#!/usr/bin/env python3
"""Remove duplicate public-profile fetch effect that races the full loader."""
from pathlib import Path
import re

p = Path('src/pages/Profile.tsx')
t = p.read_text()

# Remove the short routeUsername-only effect if the full isPublicProfile effect exists
dup = '''  useEffect(() => {
    if (!routeUsername?.trim()) return;
    const controller = new AbortController();
    let cancelled = false;
    (async () => {
      const al = await fetchAniListPublicProfile(
        routeUsername.trim(),
        undefined,
        controller.signal
      );
      if (!cancelled && al) setExternalProfile(al);
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [routeUsername]);
'''

if dup in t and 'setPublicProfileLoading(true)' in t:
    t = t.replace(dup, '', 1)
    print('removed duplicate routeUsername effect')
elif '}, [routeUsername]);' in t and 'setPublicProfileLoading(true)' in t:
    # regex remove first small effect that only depends on routeUsername
    t2, n = re.subn(
        r"\n  useEffect\(\(\) => \{\n    if \(!routeUsername\?\.trim\(\)\) return;[\s\S]*?\}, \[routeUsername\]\);\n",
        '\n',
        t,
        count=1,
    )
    if n:
        t = t2
        print('removed duplicate via regex')
    else:
        print('no dup pattern matched')
else:
    print('no duplicate or already clean')

p.write_text(t)
print('Profile.tsx updated')
