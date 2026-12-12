#!/usr/bin/env python3
from pathlib import Path
import re

app = Path('src/App.tsx')
at = app.read_text()
if 'path="/u/:username"' not in at:
    at = at.replace(
        '<Route\n          path="/profile"',
        '<Route\n          path="/u/:username"\n          element={\n            <PageTransition>\n              <Profile />\n            </PageTransition>\n          }\n        />\n        <Route\n          path="/profile"',
        1,
    )
    app.write_text(at)
    print('added /u/:username route')
else:
    print('route ok')

p = Path('src/pages/Profile.tsx')
t = p.read_text()

if 'useParams' not in t:
    t = re.sub(
        r"import \{([^}]+)\} from 'react-router-dom';",
        lambda m: m.group(0)
        if 'useParams' in m.group(1)
        else f"import {{{m.group(1)}, useParams}} from 'react-router-dom';",
        t,
        count=1,
    )

if 'isPublicProfile' not in t:
    t = t.replace(
        'export function Profile() {\n  const navigate = useNavigate();',
        'export function Profile() {\n  const navigate = useNavigate();\n  const { username: routeUsername } = useParams<{ username?: string }>();\n  const isPublicProfile = Boolean(routeUsername?.trim());',
        1,
    )

if 'routeUsername' in t and 'fetchAniListPublicProfile(\n        routeUsername' not in t and 'fetchAniListPublicProfile(routeUsername' not in t:
    needle = 'const [externalProfile, setExternalProfile] = useState<ExternalUserProfile | null>(null);'
    if needle in t:
        t = t.replace(
            needle,
            needle
            + '''
  useEffect(() => {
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
  }, [routeUsername]);''',
            1,
        )

# Guard edits only once
if 'if (!isPublicProfile) setIsEditProfileOpen(true)' not in t:
    t = t.replace('setIsEditProfileOpen(true)', 'if (!isPublicProfile) setIsEditProfileOpen(true)')
if 'if (!isPublicProfile) setIsBannerModalOpen(true)' not in t:
    t = t.replace('setIsBannerModalOpen(true)', 'if (!isPublicProfile) setIsBannerModalOpen(true)')

# Force account chips to in-app routes
t = t.replace(
    "target={item.profileUrl ? '_blank' : undefined}",
    '/* in-app profile */',
)
t = t.replace(
    "rel={item.profileUrl ? 'noopener noreferrer' : undefined}",
    '',
)

# Convert external <a href={item.profileUrl to Link to in-app path if still present
if 'href={item.profileUrl' in t and "to={item.profileUrl?.startsWith('/')" not in t:
    t = t.replace(
        '''                <a
                  href={item.profileUrl || (item.animeId ? `/anime/${item.animeId}` : '#')}
                  /* in-app profile */
                  
                  className="group block"
                >''',
        '''                <Link
                  to={item.profileUrl?.startsWith('/') ? item.profileUrl : `/u/${encodeURIComponent(item.name)}`}
                  className="group block"
                >''',
        1,
    )
    t = t.replace(
        '''                  <p className="truncate text-[11px] text-white/60">{item.subtitle}</p>
                </a>''',
        '''                  <p className="truncate text-[11px] text-white/60">{item.subtitle}</p>
                </Link>''',
        1,
    )

elif "to={item.profileUrl?.startsWith('/')" not in t and '<a\n                  href={item.profileUrl' in t:
    t = re.sub(
        r"<a\s+href=\{item\.profileUrl[^>]+className=\"group block\"\s*>",
        '''<Link
                  to={item.profileUrl?.startsWith('/') ? item.profileUrl : `/u/${encodeURIComponent(item.name)}`}
                  className="group block"
                >''',
        t,
        count=1,
    )

p.write_text(t)
print('Profile updated')
print('DONE')
