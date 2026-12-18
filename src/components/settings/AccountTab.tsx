import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, Image as ImageIcon, Lock, Shield, X } from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import { readLinkedAccounts } from '../../utils/profileData';
import {
  readTrackerSyncPrefs,
  writeTrackerSyncPrefs,
  type TrackerSyncPrefs,
} from '../../services/tracking';
import { readReauthFlags } from '../../services/tracking/syncQueue';
import { SettingsRow, SettingsSection, SettingsSelect, SettingsSwitch } from './SettingsPrimitives';

const PRESET_BANNERS = [
  {
    id: 'meadow',
    label: 'Horizon Meadow',
    style:
      'linear-gradient(135deg, #0ea5e9 0%, #38bdf8 48%, #4ade80 65%, #166534 100%)',
  },
  {
    id: 'sunset',
    label: 'Tokyo Sunset',
    style:
      'linear-gradient(135deg, #1e1b4b 0%, #7e22ce 45%, #f43f5e 80%, #fb923c 100%)',
  },
  {
    id: 'midnight',
    label: 'Shibuya Rain',
    style:
      'linear-gradient(135deg, #020617 0%, #0f172a 45%, #1d4ed8 80%, #38bdf8 100%)',
  },
  {
    id: 'sakura',
    label: 'Spring Sakura',
    style:
      'linear-gradient(135deg, #4c0519 0%, #9d174d 45%, #f472b6 80%, #fbcfe8 100%)',
  },
];

export function AccountTab() {
  const navigate = useNavigate();
  const {
    userProfile,
    isAuthenticated,
    requestAuth,
    updateUserProfile,
    settings,
    updateSettings,
    closeSettings,
    showToast,
    signOut,
  } = useAppState();

  const [isBannerModalOpen, setBannerModalOpen] = useState(false);
  const [isNameModalOpen, setNameModalOpen] = useState(false);
  const [isPrivacyModalOpen, setPrivacyModalOpen] = useState(false);

  const [draftName, setDraftName] = useState(userProfile.name);
  const [draftHandle, setDraftHandle] = useState(userProfile.handle ?? '');
  const [draftEmail, setDraftEmail] = useState(userProfile.email ?? '');
  const [draftAvatar, setDraftAvatar] = useState(userProfile.avatarUrl ?? '');
  const [draftBannerUrl, setDraftBannerUrl] = useState(userProfile.bannerUrl ?? '');

  const initials = (userProfile.name || 'AN').slice(0, 2).toUpperCase();

  const bannerPreset = PRESET_BANNERS.find((b) => b.id === userProfile.bannerUrl);
  const isCustomBannerUrl =
    userProfile.bannerUrl && !bannerPreset && (userProfile.bannerUrl.startsWith('http') || userProfile.bannerUrl.startsWith('data:') || userProfile.bannerUrl.startsWith('/'));

  const openNameEditor = () => {
    setDraftName(userProfile.name);
    setDraftHandle(userProfile.handle ?? '');
    setDraftEmail(userProfile.email ?? '');
    setDraftAvatar(userProfile.avatarUrl ?? '');
    setNameModalOpen(true);
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim() || 'Profile';
    const cleanHandle =
      draftHandle.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_.-]/g, '') ||
      'fuyu_member';
    const cleanEmail = draftEmail.trim() || 'member@fuyu.club';
    updateUserProfile({
      name: cleanName,
      handle: cleanHandle,
      email: cleanEmail,
      avatarUrl: draftAvatar.trim(),
    });
    setNameModalOpen(false);
    showToast('Updated account details');
  };

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch {
      // signOut already resets local state and storage
    }
  };

  const linkedCount = Object.values(readLinkedAccounts()).filter(Boolean).length;
  const [syncPrefs, setSyncPrefs] = useState<TrackerSyncPrefs>(() => readTrackerSyncPrefs());
  const reauth = readReauthFlags();

  const updateSyncPref = (key: keyof TrackerSyncPrefs, value: boolean) => {
    const next = { ...syncPrefs, [key]: value };
    setSyncPrefs(next);
    writeTrackerSyncPrefs(next);
    showToast(
      value
        ? `Progress sync enabled for ${key === 'mal' ? 'MAL' : key === 'anilist' ? 'AniList' : 'Kitsu'}`
        : `Progress sync disabled for ${key === 'mal' ? 'MAL' : key === 'anilist' ? 'AniList' : 'Kitsu'}`
    );
  };

  if (!isAuthenticated) {
    return (
      <div className="space-y-6">
        <h2 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
          Account
        </h2>
        <div className="flex flex-col items-center rounded-2xl border border-black/10 bg-white px-6 py-12 text-center shadow-sm dark:border-white/10 dark:bg-white/[0.04]">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-black/5 text-gray-900 dark:bg-white/10 dark:text-white">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-bold tracking-tight text-gray-900 dark:text-white">
            Sign in to manage your account
          </h3>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-gray-600 dark:text-zinc-400">
            Log in or create a Fuyu account to manage your profile, visibility, and privacy settings.
          </p>
          <button
            type="button"
            onClick={() => requestAuth('/settings?tab=account')}
            className="mt-6 min-h-[44px] rounded-full bg-gray-900 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-black active:scale-[0.98] dark:bg-white dark:text-black dark:hover:bg-neutral-200"
          >
            Log In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
        Account
      </h2>

      {/* Profile Section */}
      
      <SettingsSection title="Tracker sync">
        <SettingsRow
          label="Sync progress to AniList"
          description={reauth.anilist ? 'Token needs re-auth — reconnect AniList.' : 'Push episode progress and list status to AniList.'}
        >
          <SettingsSwitch
            label="Sync progress to AniList"
            checked={syncPrefs.anilist}
            onChange={(v) => updateSyncPref('anilist', v)}
          />
        </SettingsRow>
        <SettingsRow
          label="Sync progress to MAL"
          description={reauth.mal ? 'Token needs re-auth — reconnect MyAnimeList.' : 'Push progress to MyAnimeList (form-urlencoded API).'}
        >
          <SettingsSwitch
            label="Sync progress to MAL"
            checked={syncPrefs.mal}
            onChange={(v) => updateSyncPref('mal', v)}
          />
        </SettingsRow>
        <SettingsRow
          label="Sync progress to Kitsu"
          description={reauth.kitsu ? 'Token needs re-auth — reconnect Kitsu.' : 'Push progress to Kitsu library entries.'}
        >
          <SettingsSwitch
            label="Sync progress to Kitsu"
            checked={syncPrefs.kitsu}
            onChange={(v) => updateSyncPref('kitsu', v)}
          />
        </SettingsRow>
      </SettingsSection>
<SettingsSection title="Profile">
        <div>
          {/* Banner Area */}
          <div className="relative h-28 w-full overflow-hidden bg-zinc-800 sm:h-36">
            {isCustomBannerUrl ? (
              <img
                src={userProfile.bannerUrl}
                alt="Profile banner"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                className="h-full w-full"
                style={{
                  background: bannerPreset?.style ?? PRESET_BANNERS[0].style,
                }}
              />
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />
            <button
              type="button"
              onClick={() => {
                setDraftBannerUrl(userProfile.bannerUrl ?? '');
                setBannerModalOpen(true);
              }}
              className="absolute top-3 right-3 min-h-[36px] rounded-full bg-black/65 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/80"
            >
              Change banner
            </button>
          </div>

          {/* Avatar + Identity + View profile */}
          <div className="px-4 pb-4">
            <div className="relative -mt-10 mb-3 flex items-end justify-between gap-3">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] text-xl font-bold text-white ring-4 ring-white dark:ring-[#121214]">
                {userProfile.avatarUrl ? (
                  <img
                    src={userProfile.avatarUrl}
                    alt={userProfile.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{initials}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  closeSettings();
                  navigate('/profile');
                }}
                className="min-h-[40px] rounded-xl border border-black/15 bg-black/5 px-3.5 py-2 text-xs font-semibold text-gray-900 transition-colors hover:bg-black/10 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
              >
                View profile
              </button>
            </div>
            <div>
              <p className="text-base font-bold text-gray-900 dark:text-white">
                {userProfile.name}
              </p>
              <p className="text-xs text-gray-600 dark:text-zinc-400">
                @{userProfile.handle}
              </p>
            </div>
          </div>
        </div>

        {/* Name Row */}
        <div className="flex items-center justify-between gap-4 px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">
              <span>Name</span>
              <span className="ml-2 font-normal text-gray-500 dark:text-zinc-400">
                {userProfile.name}
              </span>
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-gray-600 dark:text-zinc-400">
              Your display name and @ — one name everywhere.
            </p>
          </div>
          <button
            type="button"
            onClick={openNameEditor}
            className="min-h-[40px] shrink-0 rounded-xl border border-black/15 bg-black/5 px-3.5 py-2 text-xs font-semibold text-gray-900 transition-colors hover:bg-black/10 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          >
            Change
          </button>
        </div>
      </SettingsSection>

      {/* Account Section */}
      <SettingsSection title="Account">
        <div className="space-y-3.5 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] text-xs font-bold text-white">
              {userProfile.avatarUrl ? (
                <img
                  src={userProfile.avatarUrl}
                  alt={userProfile.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                {userProfile.email}
              </p>
              <p className="truncate text-xs text-gray-600 dark:text-zinc-400">
                @{userProfile.handle}
                {linkedCount > 0 ? ` · ${linkedCount} linked tracker${linkedCount > 1 ? 's' : ''}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                closeSettings();
                navigate('/profile');
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-black/15 bg-black/5 px-3.5 py-2 text-xs font-semibold text-gray-900 transition-colors hover:bg-black/10 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
            >
              <span>Manage account</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[40px] rounded-xl border border-black/15 bg-black/5 px-3.5 py-2 text-xs font-semibold text-gray-900 transition-colors hover:bg-red-500/15 hover:text-red-500 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:text-red-400"
            >
              Sign out
            </button>
          </div>
        </div>
      </SettingsSection>

      {/* Profile & safety Section */}
      <SettingsSection title="Profile & safety">
        <SettingsRow
          label="Profile visibility"
          description={
            settings.profileVisibility === 'public'
              ? 'Anyone can see your profile, lists and activity.'
              : 'Only you can view your lists and watch activity.'
          }
        >
          <SettingsSelect
            label="Profile visibility"
            value={settings.profileVisibility}
            options={[
              { value: 'public', label: 'Public' },
              { value: 'private', label: 'Private' },
            ]}
            onChange={(profileVisibility) => {
              updateSettings({ profileVisibility });
              showToast(`Profile set to ${profileVisibility}`);
            }}
          />
        </SettingsRow>

        <SettingsRow
          label="Privacy & safety"
          description="Manage muted or blocked accounts and content preferences."
        >
          <button
            type="button"
            onClick={() => setPrivacyModalOpen(true)}
            className="min-h-[40px] rounded-xl border border-black/15 bg-black/5 px-3.5 py-2 text-xs font-semibold text-gray-900 transition-colors hover:bg-black/10 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          >
            Manage
          </button>
        </SettingsRow>
      </SettingsSection>

      {/* Banner Picker Modal */}
      {isBannerModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setBannerModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Change profile banner"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#121214] p-5 text-white shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="h-4 w-4 text-pink-400" />
                <h3 className="text-base font-bold">Choose Profile Banner</h3>
              </div>
              <button
                type="button"
                aria-label="Close banner picker"
                onClick={() => setBannerModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {PRESET_BANNERS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    updateUserProfile({ bannerUrl: preset.id });
                    setBannerModalOpen(false);
                    showToast(`Updated banner to ${preset.label}`);
                  }}
                  className={`overflow-hidden rounded-xl border text-left transition-transform active:scale-95 ${
                    userProfile.bannerUrl === preset.id
                      ? 'border-white ring-2 ring-white/70'
                      : 'border-white/15 hover:border-white/40'
                  }`}
                >
                  <div className="h-16 w-full" style={{ background: preset.style }} />
                  <p className="bg-zinc-900 px-2.5 py-1.5 text-xs font-medium">
                    {preset.label}
                  </p>
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
                            <div className="mb-3 flex flex-wrap gap-2">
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

<label
                htmlFor="custom-banner-url"
                className="block text-xs font-medium text-zinc-400"
              >
                Or paste a custom banner image URL
              </label>
              <div className="flex gap-2">
                <input
                  id="custom-banner-url"
                  type="url"
                  value={draftBannerUrl}
                  onChange={(e) => setDraftBannerUrl(e.target.value)}
                  placeholder="https://..."
                  className="h-10 flex-1 rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-white focus:border-[#0A84FF] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    updateUserProfile({ bannerUrl: draftBannerUrl.trim() });
                    setBannerModalOpen(false);
                    showToast('Updated profile banner');
                  }}
                  className="rounded-xl bg-white px-4 text-xs font-bold text-black hover:bg-zinc-200"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Name & Account Identity Modal */}
      {isNameModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setNameModalOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-name-dialog-title"
            onSubmit={handleSaveName}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3.5 rounded-2xl border border-white/15 bg-[#121214] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 id="edit-name-dialog-title" className="text-base font-bold">
                Edit Name & Handle
              </h3>
              <button
                type="button"
                aria-label="Close name editor"
                onClick={() => setNameModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label htmlFor="edit-display-name" className="mb-1 block text-xs font-medium text-zinc-400">
                Display Name
              </label>
              <input
                id="edit-display-name"
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                required
                className="h-10 w-full rounded-xl border border-white/15 bg-black/50 px-3 text-sm text-white focus:border-[#0A84FF] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="edit-handle" className="mb-1 block text-xs font-medium text-zinc-400">
                Handle (@)
              </label>
              <input
                id="edit-handle"
                type="text"
                value={draftHandle}
                onChange={(e) => setDraftHandle(e.target.value)}
                required
                className="h-10 w-full rounded-xl border border-white/15 bg-black/50 px-3 text-sm text-white focus:border-[#0A84FF] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="edit-email" className="mb-1 block text-xs font-medium text-zinc-400">
                Account Email
              </label>
              <input
                id="edit-email"
                type="email"
                value={draftEmail}
                onChange={(e) => setDraftEmail(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/15 bg-black/50 px-3 text-sm text-white focus:border-[#0A84FF] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="edit-avatar" className="mb-1 block text-xs font-medium text-zinc-400">
                Avatar Image URL (optional)
              </label>
              <input
                id="edit-avatar"
                type="url"
                value={draftAvatar}
                onChange={(e) => setDraftAvatar(e.target.value)}
                placeholder="https://..."
                className="h-10 w-full rounded-xl border border-white/15 bg-black/50 px-3 text-sm text-white focus:border-[#0A84FF] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNameModalOpen(false)}
                className="min-h-[40px] rounded-xl border border-white/15 px-4 text-xs font-semibold hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-white px-4 text-xs font-bold text-black hover:bg-zinc-200"
              >
                Save changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Privacy & Safety Modal */}
      {isPrivacyModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setPrivacyModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Privacy and safety settings"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[#121214] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-emerald-400" />
                <h3 className="text-base font-bold">Privacy & safety</h3>
              </div>
              <button
                type="button"
                aria-label="Close privacy settings"
                onClick={() => setPrivacyModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-black/30">
              <div className="flex items-center justify-between gap-4 px-3.5 py-3">
                <div>
                  <p className="text-sm font-semibold">Safe mode filter</p>
                  <p className="text-xs text-zinc-400">
                    Hide mature-rated Ecchi series across Browse and search.
                  </p>
                </div>
                <SettingsSwitch
                  label="Safe mode filter"
                  checked={settings.matureFilter}
                  onChange={(matureFilter) => updateSettings({ matureFilter })}
                />
              </div>
              <div className="flex items-center justify-between gap-4 px-3.5 py-3">
                <div>
                  <p className="text-sm font-semibold">Auto-track activity</p>
                  <p className="text-xs text-zinc-400">
                    Share completed episodes to your profile timeline.
                  </p>
                </div>
                <SettingsSwitch
                  label="Auto-track activity"
                  checked={settings.autoTrackWatched}
                  onChange={(autoTrackWatched) => updateSettings({ autoTrackWatched })}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPrivacyModalOpen(false)}
                className="min-h-[40px] rounded-xl bg-white px-4 text-xs font-bold text-black hover:bg-zinc-200"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
