#!/usr/bin/env python3
from pathlib import Path
p = Path('src/pages/Profile.tsx')
t = p.read_text()
old = '''                  <span>Edit Profile & Sync Accounts</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    handlePlayRandomEpisode();
                  }}'''
new = '''                  <span>Edit Profile & Sync Accounts</span>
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
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    handlePlayRandomEpisode();
                  }}'''
if 'Change Background' not in t:
    if old not in t:
        raise SystemExit('anchor missing')
    t = t.replace(old, new, 1)
    print('inserted')
else:
    print('already present')
t = t.replace('        >\n{/* Large Bold Uppercase Username */}', '        >\n          {/* Username */}')
p.write_text(t)
print('DONE')
