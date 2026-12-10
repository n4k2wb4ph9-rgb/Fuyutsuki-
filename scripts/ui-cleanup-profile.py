#!/usr/bin/env python3
"""Clean duplicate Profile UI while keeping all features."""
from pathlib import Path
import re

p = Path('src/pages/Profile.tsx')
t = p.read_text()

# 1) Remove floating Background button (feature moved to more menu)
btn_pat = re.compile(
    r"\s*/\* Change background control \*/\s*"
    r"<div className=\"absolute right-4 top-\[max\(env\(safe-area-inset-top\),0\.75rem\)\] z-20 sm:right-6\">[\s\S]*?</div>\s*",
    re.M,
)
t2, n = btn_pat.subn('\n', t, count=1)
if n:
    t = t2
    print('removed floating Background button')
else:
    # try simpler
    if 'Change profile background' in t and 'title="Change background"' in t:
        t2, n = re.subn(
            r"\n\s*\{/\* Change background control \*/\}[\s\S]*?Background\s*</button>\s*</div>\s*",
            '\n',
            t,
            count=1,
        )
        if n:
            t = t2
            print('removed floating Background (alt)')
        else:
            print('WARN: floating background not removed')
    else:
        print('floating background already gone')

# 2) Remove "My Anime Stats" badge (Info button + more menu keep the feature)
badge = re.compile(
    r"\s*\{/\* 'My Anime Stats' Badge \*/\}\s*"
    r"<button[\s\S]*?</button>\s*",
    re.M,
)
t2, n = badge.subn('\n', t, count=1)
if n:
    t = t2
    print('removed My Anime Stats badge')
else:
    print('WARN: stats badge not found')

# 3) Remove Star circular edit button (duplicate of more-menu Edit)
star = re.compile(
    r"\s*<motion\.button\s+"
    r"type=\"button\"\s+"
    r"whileHover=\{\{ scale: 1\.08 \}\}\s+"
    r"whileTap=\{\{ scale: 0\.92 \}\}\s+"
    r"onClick=\{\(\) => \{[\s\S]*?setEditModalOpen\(true\);[\s\S]*?\}\}\s+"
    r"aria-label=\"Edit profile and linked accounts\"[\s\S]*?"
    r"<Star className=\"h-5 w-5\"[\s\S]*?</motion\.button>",
    re.M,
)
t2, n = star.subn('', t, count=1)
if n:
    t = t2
    print('removed Star edit circle')
else:
    # fallback: between PFP block and end of three slots
    print('WARN: star button pattern not matched')

# 4) Add Change background to more menu if missing
if 'Change Background' not in t and 'setBannerModalOpen(true)' in t:
    insert_after = '''                  <span>Edit Profile & Sync Accounts</span>
                </button>'''
    bg_item = '''                  <span>Edit Profile & Sync Accounts</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setEditBannerUrl(userProfile.bannerUrl || 'meadow');
                    setBannerModalOpen(true);
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                >
                  <ImageIcon className="h-4 w-4 text-pink-300" aria-hidden="true" />
                  <span>Change Background</span>
                </button>'''
    if insert_after in t:
        t = t.replace(insert_after, bg_item, 1)
        print('added Change Background to more menu')
    else:
        print('WARN: could not insert background menu item')

# 5) Tighten three-slot comment
t = t.replace(
    '{/* Three Circular Slots: Info (i), Center Profile Picture (PFP), Star (★) */}',
    '{/* Profile actions: Stats + Avatar */}',
    1,
)

# 6) Soften username heading size slightly for cleaner hierarchy (optional visual)
# leave as-is

p.write_text(t)
print('Profile cleaned')

# ProfileSheet: minor denser spacing only
ps = Path('src/components/ProfileSheet.tsx')
pt = ps.read_text()
if 'max-w-md rounded-3xl p-6' in pt:
    pt = pt.replace('max-w-md rounded-3xl p-6 shadow-2xl', 'max-w-sm rounded-3xl p-5 shadow-2xl', 1)
    ps.write_text(pt)
    print('ProfileSheet slightly tighter')

print('DONE')
