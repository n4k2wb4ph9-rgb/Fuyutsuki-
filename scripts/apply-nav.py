#!/usr/bin/env python3
"""Anime-focused HBO menu + staggered framer-motion transitions."""
from pathlib import Path
import re
import sys

p = Path("src/components/AppSidebar.tsx")
t = p.read_text()

t2, n = re.subn(
    r"const MENU_PRIMARY_CATEGORIES = \[[\s\S]*?\] as const;",
    """const MENU_PRIMARY_CATEGORIES = [
  { to: '/', label: 'Home' },
  { to: '/tv', label: 'Series' },
  { to: '/movies', label: 'Movies' },
  { to: '/my', label: 'My Library' },
  { to: '/random', label: 'Random', isRandom: true },
] as const;""",
    t,
    count=1,
)
if n != 1:
    print("WARN primary", n, file=sys.stderr)
else:
    t = t2
    print("primary categories updated")

t2, n = re.subn(
    r"const MENU_GENRE_LINKS = \[[\s\S]*?\] as const;",
    """const MENU_GENRE_LINKS = [
  { to: '/browse?genre=Action', label: 'Action' },
  { to: '/browse?genre=Romance', label: 'Romance' },
  { to: '/browse?genre=Isekai', label: 'Isekai' },
  { to: '/browse?genre=Shounen', label: 'Shonen' },
  { to: '/browse?genre=Fantasy', label: 'Fantasy' },
] as const;""",
    t,
    count=1,
)
if n != 1:
    print("WARN genres", n, file=sys.stderr)
else:
    t = t2
    print("genre links updated")

t2, n = re.subn(
    r"const SHELF_GENRES = \[[^\]]+\] as const;",
    "const SHELF_GENRES = ['Action', 'Romance', 'Isekai', 'Shounen', 'Fantasy'] as const;",
    t,
    count=1,
)
if n != 1:
    print("WARN shelves", n, file=sys.stderr)
else:
    t = t2
    print("shelf genres updated")

t = t.replace(
    """transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className=\"fixed inset-0 z-50 overflow-y-auto bg-black/90 text-white backdrop-blur-lg\"""",
    """transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className=\"fixed inset-0 z-50 overflow-y-auto bg-black/92 text-white backdrop-blur-xl\"""",
)

t = t.replace(
    'className="flex min-h-[44px] items-center gap-2 rounded-full bg-white/10 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/20"',
    'className="flex min-h-[44px] items-center gap-2 rounded-full bg-white/10 px-4 text-xs font-semibold text-white transition-transform hover:bg-white/20 active:scale-95"',
)

t = t.replace(
    'className="flex min-h-[44px] w-full items-center gap-2.5 text-left text-[26px] font-extrabold tracking-tight text-white/95 transition-colors hover:text-[#0A84FF] focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:text-[30px]"',
    'className="flex min-h-[44px] w-full items-center gap-2.5 text-left text-[26px] font-extrabold tracking-tight text-white/95 transition-transform hover:text-[#0A84FF] active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:text-[30px]"',
)

t = re.sub(
    r"(className=\{`flex min-h-\[44px\] items-center text-\[26px\] font-extrabold tracking-tight transition-colors focus-visible:outline-2 focus-visible:outline-\[#0A84FF\] sm:text-\[30px\])",
    r"className={`flex min-h-[44px] items-center text-[26px] font-extrabold tracking-tight transition-transform focus-visible:outline-2 focus-visible:outline-[#0A84FF] active:scale-95 sm:text-[30px]",
    t,
    count=1,
)

t = t.replace(
    'className="flex min-h-[44px] items-center text-[18px] font-medium tracking-tight text-white/85 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-[#0A84FF]"',
    'className="flex min-h-[44px] items-center text-[18px] font-medium tracking-tight text-white/85 transition-transform hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"',
)

p.write_text(t)
assert "Channels" not in t
assert "Isekai" in t
print("AppSidebar cleaned")

css = Path("src/index.css")
c = css.read_text()
if "Premium press feedback" not in c:
    c += """

/* Premium press feedback for interactive surfaces */
button:not(:disabled),
a,
[role="button"] {
  -webkit-tap-highlight-color: transparent;
}
"""
    css.write_text(c)
    print("css updated")
else:
    print("css already has press feedback")

print("NAV APPLY DONE")
