#!/usr/bin/env python3
from pathlib import Path

p = Path('src/pages/Profile.tsx')
t = p.read_text()

old_imp = """import {
  extractPaletteFromImageUrl,
  resolveProfileBackgroundState,
  writeActiveProfilePalette,
  type ProfileColorPalette,
} from '../utils/profileColor';"""
new_imp = """import {
  BANNER_PRESETS,
  extractPaletteFromImageUrl,
  resolveProfileBackgroundState,
  writeActiveProfilePalette,
  type BannerPresetId,
  type ProfileColorPalette,
} from '../utils/profileColor';"""
if 'BANNER_PRESETS' not in t:
    if old_imp not in t:
        raise SystemExit('import block not found')
    t = t.replace(old_imp, new_imp, 1)

if 'Image as ImageIcon' not in t:
    t = t.replace('  Heart,\n', '  Heart,\n  Image as ImageIcon,\n', 1)

if 'isBannerModalOpen' not in t:
    t = t.replace(
        '  const [isEditModalOpen, setEditModalOpen] = useState(false);',
        "  const [isEditModalOpen, setEditModalOpen] = useState(false);\n  const [isBannerModalOpen, setBannerModalOpen] = useState(false);\n  const [editBannerUrl, setEditBannerUrl] = useState(userProfile.bannerUrl || 'meadow');",
        1,
    )

btn_marker = '{/* 1. HERO HEADER (Seamless dissolve into derived background palette) */}'
btn_insert = '''{/* 1. HERO HEADER (Seamless dissolve into derived background palette) */}
      {/* Change background control */}
      <div className="absolute right-4 top-[max(env(safe-area-inset-top),0.75rem)] z-20 sm:right-6">
        <button
          type="button"
          onClick={() => {
            setEditBannerUrl(userProfile.bannerUrl || 'meadow');
            setBannerModalOpen(true);
          }}
          aria-label="Change profile background"
          title="Change background"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-white/20 bg-black/45 px-3.5 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-xl transition hover:bg-black/60 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Background
        </button>
      </div>
'''
if 'Change profile background' not in t:
    if btn_marker not in t:
        raise SystemExit('hero marker missing')
    t = t.replace(btn_marker, btn_insert, 1)

modal_jsx = r'''
      {/* Change profile background modal */}
      <AnimatePresence>
        {isBannerModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => setBannerModalOpen(false)}
            role="presentation"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Change profile background"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-t-3xl border border-white/12 bg-[#121214] p-5 text-white shadow-2xl sm:rounded-3xl"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold">Profile background</h3>
                  <p className="mt-0.5 text-xs text-white/50">
                    Preset, upload, or paste a link — same as your profile picture.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setBannerModalOpen(false)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-4 h-28 w-full overflow-hidden rounded-2xl border border-white/10">
                {Object.prototype.hasOwnProperty.call(BANNER_PRESETS, editBannerUrl) ? (
                  <div
                    className="h-full w-full"
                    style={{
                      background: BANNER_PRESETS[editBannerUrl as BannerPresetId].cssGradient,
                    }}
                  />
                ) : editBannerUrl &&
                  (editBannerUrl.startsWith('http') ||
                    editBannerUrl.startsWith('data:') ||
                    editBannerUrl.startsWith('/')) ? (
                  <img
                    src={editBannerUrl}
                    alt="Background preview"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-zinc-800 text-xs text-white/40">
                    Preview
                  </div>
                )}
              </div>

              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                Presets
              </p>
              <div className="mb-4 grid grid-cols-2 gap-2.5">
                {Object.values(BANNER_PRESETS).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setEditBannerUrl(preset.id)}
                    className={`overflow-hidden rounded-xl border text-left transition ${
                      editBannerUrl === preset.id
                        ? 'border-white ring-2 ring-white/80'
                        : 'border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="h-14 w-full" style={{ background: preset.cssGradient }} />
                    <div className="bg-black/40 px-2 py-1.5 text-[11px] font-medium text-white/80">
                      {preset.label}
                    </div>
                  </button>
                ))}
              </div>

              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                Custom image
              </p>
              <div className="mb-3 flex flex-wrap gap-2">
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/8 px-3.5 text-xs font-semibold hover:bg-white/12">
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  Upload photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 4.5 * 1024 * 1024) {
                        showToast('Image must be under 4.5 MB');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          setEditBannerUrl(reader.result);
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                {editBannerUrl &&
                  (editBannerUrl.startsWith('data:') || editBannerUrl.startsWith('http')) && (
                    <button
                      type="button"
                      onClick={() => setEditBannerUrl('meadow')}
                      className="min-h-[40px] rounded-xl border border-white/15 px-3 text-xs font-semibold text-white/70 hover:bg-white/10"
                    >
                      Clear image
                    </button>
                  )}
              </div>
              <input
                type="url"
                value={
                  editBannerUrl.startsWith('data:')
                    ? ''
                    : Object.prototype.hasOwnProperty.call(BANNER_PRESETS, editBannerUrl)
                      ? ''
                      : editBannerUrl
                }
                onChange={(e) => setEditBannerUrl(e.target.value)}
                placeholder="Or paste image URL (https://...)"
                className="mb-4 h-11 w-full rounded-xl border border-white/15 bg-black/45 px-3 text-sm text-white placeholder-white/40 focus:border-[#0A84FF] focus:outline-none"
              />

              <div className="flex justify-end gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => setBannerModalOpen(false)}
                  className="min-h-[42px] rounded-xl border border-white/15 px-4 text-xs font-semibold hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = (editBannerUrl || 'meadow').trim();
                    updateUserProfile({ bannerUrl: next });
                    setBannerModalOpen(false);
                    showToast('Profile background updated');
                  }}
                  className="min-h-[42px] rounded-xl bg-white px-4 text-xs font-bold text-black hover:bg-zinc-200"
                >
                  Save background
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
'''

if 'Change profile background modal' not in t:
    needle = '\n    </div>\n  );\n}'
    pos = t.rfind(needle)
    if pos == -1:
        raise SystemExit('insert point not found')
    t = t[:pos] + '\n' + modal_jsx + t[pos:]

p.write_text(t)
print('Profile OK')

ac = Path('src/components/settings/AccountTab.tsx')
at = ac.read_text()
if 'Upload banner photo' not in at:
    idx = at.find('Or paste a custom banner')
    if idx == -1:
        idx = at.find('custom-banner-url')
    if idx == -1:
        raise SystemExit('AccountTab marker missing')
    start = at.rfind('<label', 0, idx)
    if start == -1:
        start = idx
    upload = '''              <div className="mb-3 flex flex-wrap gap-2">
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/8 px-3.5 text-xs font-semibold text-white hover:bg-white/12">
                  <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  Upload banner photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 4.5 * 1024 * 1024) {
                        showToast('Image must be under 4.5 MB');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          setDraftBannerUrl(reader.result);
                          updateUserProfile({ bannerUrl: reader.result });
                          showToast('Updated profile background');
                          setBannerModalOpen(false);
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
              </div>

'''
    at = at[:start] + upload + at[start:]

if "Image as ImageIcon" not in at:
    at = at.replace(
        "import { ExternalLink, Shield, X } from 'lucide-react';",
        "import { ExternalLink, Image as ImageIcon, Shield, X } from 'lucide-react';",
        1,
    )

ac.write_text(at)
print('AccountTab OK')
print('DONE')
