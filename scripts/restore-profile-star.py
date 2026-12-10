#!/usr/bin/env python3
from pathlib import Path

p = Path('src/pages/Profile.tsx')
t = p.read_text()

if 'aria-label="Edit profile and linked accounts"' in t:
    print('Star button already present')
else:
    anchor = '''              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100"
              >
                <Camera className="h-5 w-5 text-white" />
              </span>
            </motion.button>
          </div>'''
    star = '''              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100"
              >
                <Camera className="h-5 w-5 text-white" />
              </span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => {
                setEditName(displayUsername);
                setEditAvatar(profileAvatarUrl);
                setEditModalOpen(true);
              }}
              aria-label="Edit profile and linked accounts"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-white/18 bg-white/14 text-white shadow-lg backdrop-blur-xl transition-colors hover:bg-white/24 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
            >
              <Star className="h-5 w-5" aria-hidden="true" />
            </motion.button>
          </div>'''
    if anchor not in t:
        raise SystemExit('avatar anchor not found')
    t = t.replace(anchor, star, 1)
    t = t.replace(
        '{/* Profile actions: Stats + Avatar */}',
        '{/* Profile actions: Stats + Avatar + Edit */}',
        1,
    )
    p.write_text(t)
    print('Star button restored')
print('DONE')
