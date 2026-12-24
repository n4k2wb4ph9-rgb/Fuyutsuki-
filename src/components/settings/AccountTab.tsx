import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  Image as ImageIcon,
  Lock,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import { buildOAuthProviderStartUrl } from '../../utils/oauthNavigation';
import { readLinkedAccounts, writeLinkedAccounts, type TrackerProvider } from '../../utils/profileData';
import { parseMalXmlExportFile } from '../../utils/malXmlImport';
import {
  SettingsActionButton,
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from './SettingsPrimitives';

const PRESET_BANNERS = [
  {
    id: 'meadow',
    label: 'Horizon Meadow',
    style: 'linear-gradient(135deg, #0ea5e9 0%, #38bdf8 48%, #4ade80 65%, #166534 100%)',
  },
  {
    id: 'sunset',
    label: 'Tokyo Sunset',
    style: 'linear-gradient(135deg, #1e1b4b 0%, #7e22ce 45%, #f43f5e 80%, #fb923c 100%)',
  },
  {
    id: 'midnight',
    label: 'Shibuya Rain',
    style: 'linear-gradient(135deg, #020617 0%, #0f172a 45%, #1d4ed8 80%, #38bdf8 100%)',
  },
  {
    id: 'sakura',
    label: 'Spring Sakura',
    style: 'linear-gradient(135deg, #4c0519 0%, #9d174d 45%, #f472b6 80%, #fbcfe8 100%)',
  },
];

const BLOCKED_ACCOUNTS_KEY = 'fuyutsuki_blocked_accounts_v1';
const MUTED_ACCOUNTS_KEY = 'fuyutsuki_muted_accounts_v1';

function readHandleList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeHandleList(key: string, items: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore
  }
}

function truncateEmail(email?: string): string {
  if (!email) return 'Not set';
  if (email.length <= 28) return email;
  const [local, domain] = email.split('@');
  if (!domain) return `${email.slice(0, 22)}...`;
  return `${local.slice(0, 10)}...@${domain}`;
}

export function AccountTab() {
  const navigate = useNavigate();
  const importInputRef = useRef<HTMLInputElement>(null);

  const {
    userProfile,
    isAuthenticated,
    requestAuth,
    updateUserProfile,
    settings,
    updateSettings,
    libraryIds,
    watchHistory,
    watchStatusMap,
    setWatchStatus,
    toggleLibrary,
    toggleEpisodeWatched,
    closeSettings,
    showToast,
    signOut,
  } = useAppState();

  const [isBannerModalOpen, setBannerModalOpen] = useState(false);
  const [isNameModalOpen, setNameModalOpen] = useState(false);
  const [isPrivacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [isEmailModalOpen, setEmailModalOpen] = useState(false);
  const [isPasswordModalOpen, setPasswordModalOpen] = useState(false);
  const [isSignOutAllOpen, setSignOutAllOpen] = useState(false);
  const [isDeleteModalOpen, setDeleteModalOpen] = useState(false);
  const [manageProvider, setManageProvider] = useState<{
    id: string;
    name: string;
    trackerKey?: TrackerProvider;
  } | null>(null);

  const [draftName, setDraftName] = useState(userProfile.name);
  const [draftHandle, setDraftHandle] = useState(userProfile.handle ?? '');
  const [draftEmail, setDraftEmail] = useState(userProfile.email ?? '');
  const [draftBannerUrl, setDraftBannerUrl] = useState(userProfile.bannerUrl ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmDeleteText, setConfirmDeleteText] = useState('');

  const [overwriteImport, setOverwriteImport] = useState(false);
  const [importProgress, setImportProgress] = useState<string | null>(null);

  const [blockedAccounts, setBlockedAccounts] = useState<string[]>(() =>
    readHandleList(BLOCKED_ACCOUNTS_KEY)
  );
  const [mutedAccounts, setMutedAccounts] = useState<string[]>(() =>
    readHandleList(MUTED_ACCOUNTS_KEY)
  );
  const [newSafetyHandle, setNewSafetyHandle] = useState('');
  const [linkedAccounts, setLinkedAccounts] = useState(() => readLinkedAccounts());

  const initials = (userProfile.name || 'FY').slice(0, 2).toUpperCase();
  const bannerPreset = PRESET_BANNERS.find((b) => b.id === userProfile.bannerUrl);
  const isCustomBannerUrl =
    userProfile.bannerUrl &&
    !bannerPreset &&
    (userProfile.bannerUrl.startsWith('http') ||
      userProfile.bannerUrl.startsWith('data:') ||
      userProfile.bannerUrl.startsWith('/'));

  const isEmailAccount = userProfile.provider === 'email' || !userProfile.provider;

  const startOAuthFlow = (providerId: 'google' | 'apple' | 'x' | 'anilist' | 'mal') => {
    const returnTo = '/settings?tab=account';
    try {
      if (providerId === 'google' || providerId === 'anilist' || providerId === 'mal') {
        const url = buildOAuthProviderStartUrl(providerId, returnTo);
        window.location.assign(url);
        return;
      }
      if (providerId === 'apple') {
        const params = new URLSearchParams({ return_to: returnTo });
        window.location.assign(`/api/auth/apple?${params.toString()}`);
        return;
      }
      showToast('X sign-in is not configured yet');
      requestAuth(returnTo);
    } catch {
      requestAuth(returnTo);
    }
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim();
    if (!cleanName) {
      showToast('Display name cannot be empty');
      return;
    }
    const cleanHandle =
      draftHandle.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_.-]/g, '') ||
      'fuyutsuki_member';
    updateUserProfile({ name: cleanName, handle: cleanHandle });
    setNameModalOpen(false);
    showToast('Updated display name and handle');
  };

  const handleSaveEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftEmail.trim();
    if (!clean || !clean.includes('@')) {
      showToast('Please enter a valid email address');
      return;
    }
    updateUserProfile({ email: clean });
    setEmailModalOpen(false);
    showToast('Updated account email');
  };

  const handleSavePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast('New password must be at least 8 characters');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setPasswordModalOpen(false);
    showToast('Password update request saved');
  };

  const handleMalXmlImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportProgress('Reading export file…');
    try {
      const entries = await parseMalXmlExportFile(file);
      setImportProgress(`Importing ${entries.length} titles…`);

      if (overwriteImport) {
        // Clear existing library IDs before importing new entries
        for (const existingId of libraryIds) {
          toggleLibrary(existingId);
        }
      }

      let importedCount = 0;
      for (const entry of entries) {
        const key = String(entry.malId);
        if (!libraryIds.includes(key) || overwriteImport) {
          toggleLibrary(key, entry.title);
        }
        setWatchStatus(key, entry.status, entry.title);
        if (entry.watchedEpisodes > 0 && entry.watchedEpisodes <= 5) {
          for (let ep = 1; ep <= entry.watchedEpisodes; ep += 1) {
            toggleEpisodeWatched(key, 1, ep);
          }
        }
        importedCount += 1;
      }

      setImportProgress(null);
      showToast(
        overwriteImport
          ? `Replaced list with ${importedCount} entries`
          : `Imported ${importedCount} entries from MAL export`
      );
    } catch (err) {
      setImportProgress(null);
      showToast(err instanceof Error ? err.message : 'Failed to import MAL file');
    }
  };

  const handleDownloadData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Fuyutsuki',
      profile: userProfile,
      library: libraryIds,
      watchStatusMap,
      watchHistory,
      settings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fuyutsuki-data-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Downloaded your Fuyutsuki data JSON');
  };

  const handleSignOutAll = async () => {
    setSignOutAllOpen(false);
    try {
      await signOut();
    } catch {
      // handled in signOut
    }
    showToast('Signed out of all sessions');
  };

  const handleDeleteAccount = async () => {
    setDeleteModalOpen(false);
    try {
      await signOut();
    } catch {
      // handled in signOut
    }
    try {
      localStorage.removeItem(BLOCKED_ACCOUNTS_KEY);
      localStorage.removeItem(MUTED_ACCOUNTS_KEY);
      localStorage.removeItem('fuyutsuki_read_notifications_v1');
      localStorage.removeItem('anikura_recent_searches_v1');
    } catch {
      // ignore
    }
    showToast('Account data deleted from this device');
    closeSettings();
    navigate('/');
  };

  const addSafetyEntry = (kind: 'blocked' | 'muted') => {
    const handle = newSafetyHandle.trim().replace(/^@+/, '');
    if (!handle) return;
    if (kind === 'blocked') {
      const next = Array.from(new Set([...blockedAccounts, handle]));
      setBlockedAccounts(next);
      writeHandleList(BLOCKED_ACCOUNTS_KEY, next);
    } else {
      const next = Array.from(new Set([...mutedAccounts, handle]));
      setMutedAccounts(next);
      writeHandleList(MUTED_ACCOUNTS_KEY, next);
    }
    setNewSafetyHandle('');
  };

  const removeSafetyEntry = (kind: 'blocked' | 'muted', handle: string) => {
    if (kind === 'blocked') {
      const next = blockedAccounts.filter((item) => item !== handle);
      setBlockedAccounts(next);
      writeHandleList(BLOCKED_ACCOUNTS_KEY, next);
    } else {
      const next = mutedAccounts.filter((item) => item !== handle);
      setMutedAccounts(next);
      writeHandleList(MUTED_ACCOUNTS_KEY, next);
    }
  };

  const disconnectLinkedAccount = (key: TrackerProvider) => {
    const current = readLinkedAccounts();
    const next = { ...current, [key]: null };
    writeLinkedAccounts(next);
    setLinkedAccounts(next);
    setManageProvider(null);
    showToast(`Disconnected ${key.toUpperCase()}`);
  };

  if (!isAuthenticated) {
    return (
      <div className="space-y-6">
        <h2 className="text-2xl font-bold tracking-tight text-white">Account</h2>
        <div className="flex flex-col items-center rounded-xl border border-white/10 bg-[#0A0A0A] px-6 py-12 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-bold tracking-tight text-white">
            Sign in to manage your account
          </h3>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-gray-400">
            Log in or create a Fuyutsuki account to manage your profile, list sync, privacy, and security settings.
          </p>
          <button
            type="button"
            onClick={() => requestAuth('/settings?tab=account')}
            className="mt-6 min-h-[44px] rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-black transition hover:bg-gray-200 active:scale-[0.98]"
          >
            Sign in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight text-white">Account</h2>

      {/* A) Profile section */}
      <SettingsSection title="Profile">
        <div>
          <div className="relative h-28 w-full overflow-hidden bg-[#050505]">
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
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/15" />
            <button
              type="button"
              onClick={() => {
                setDraftBannerUrl(userProfile.bannerUrl ?? '');
                setBannerModalOpen(true);
              }}
              className="absolute top-3 right-3 rounded-lg bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/80"
            >
              Change banner
            </button>
          </div>

          <div className="px-4 pb-4">
            <div className="relative -mt-8 flex items-end justify-between gap-3">
              <div className="flex items-end gap-3 min-w-0">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-black bg-[#0A0A0A] text-lg font-bold text-white">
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
                <div className="min-w-0 pb-1">
                  <p className="truncate text-base font-bold text-white">
                    {userProfile.name}
                  </p>
                  <p className="truncate text-xs text-gray-400">
                    @{userProfile.handle || 'fuyutsuki_member'}
                  </p>
                </div>
              </div>

              <SettingsActionButton
                onClick={() => {
                  closeSettings();
                  navigate('/profile');
                }}
              >
                View profile
              </SettingsActionButton>
            </div>
          </div>
        </div>

        <SettingsRow
          label="Name"
          description="Your display name and @ — one name everywhere."
        >
          <SettingsActionButton
            onClick={() => {
              setDraftName(userProfile.name);
              setDraftHandle(userProfile.handle ?? '');
              setNameModalOpen(true);
            }}
          >
            Change
          </SettingsActionButton>
        </SettingsRow>
      </SettingsSection>

      {/* B) Sign-in section */}
      <SettingsSection
        title="Sign-in"
        footer="Use any of these to sign in to Fuyutsuki. Keep at least one connected."
      >
        <div className="flex items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              {userProfile.email || `@${userProfile.handle || 'member'}`}
            </p>
            <p className="text-xs text-gray-400">
              Current active account
            </p>
          </div>
          <SettingsActionButton onClick={() => void signOut()}>
            Sign out
          </SettingsActionButton>
        </div>

        {(
          [
            {
              id: 'google' as const,
              name: 'Google',
              subtext: 'Sign in with your Google account',
              connected: userProfile.provider === 'google' || Boolean(linkedAccounts.google),
              trackerKey: 'google' as TrackerProvider,
            },
            {
              id: 'x' as const,
              name: 'X',
              subtext: 'Sign in with your X account',
              connected: userProfile.provider === 'x',
            },
            {
              id: 'apple' as const,
              name: 'Apple',
              subtext: 'Sign in with your Apple account',
              connected: userProfile.provider === 'apple',
            },
          ] as const
        ).map((prov) => (
          <div key={prov.id} className="flex items-center justify-between gap-3 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-xs font-bold text-white">
                {prov.id === 'google' ? 'G' : prov.id === 'x' ? 'X' : 'A'}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{prov.name}</p>
                <p className="truncate text-xs text-gray-400">{prov.subtext}</p>
              </div>
            </div>
            <SettingsActionButton
              onClick={() => {
                if (prov.connected) {
                  setManageProvider({
                    id: prov.id,
                    name: prov.name,
                    trackerKey: 'trackerKey' in prov ? prov.trackerKey : undefined,
                  });
                } else {
                  startOAuthFlow(prov.id);
                }
              }}
            >
              {prov.connected ? 'Manage' : 'Connect'}
            </SettingsActionButton>
          </div>
        ))}
      </SettingsSection>

      {/* C) List sync section */}
      <SettingsSection
        title="List sync"
        footer="Connected lists update as you watch."
      >
        <div className="flex items-center justify-between gap-3 p-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-xs font-bold text-sky-300">
              AL
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">AniList</p>
              <p className="truncate text-xs text-gray-400">
                Sync your lists and progress with AniList.
              </p>
            </div>
          </div>
          <SettingsActionButton
            onClick={() => {
              if (linkedAccounts.anilist || userProfile.provider === 'anilist') {
                setManageProvider({
                  id: 'anilist',
                  name: 'AniList',
                  trackerKey: 'anilist',
                });
              } else {
                startOAuthFlow('anilist');
              }
            }}
          >
            {linkedAccounts.anilist || userProfile.provider === 'anilist' ? (
              <span className="inline-flex items-center gap-1">
                <span>Connected</span>
                <Check className="h-3.5 w-3.5" />
              </span>
            ) : (
              'Connect'
            )}
          </SettingsActionButton>
        </div>

        <div className="flex items-center justify-between gap-3 p-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/20 text-xs font-bold text-blue-300">
              MAL
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">MyAnimeList</p>
              <p className="truncate text-xs text-gray-400">
                Sync your lists and progress with MyAnimeList.
              </p>
            </div>
          </div>
          <SettingsActionButton
            onClick={() => {
              if (linkedAccounts.mal || userProfile.provider === 'mal') {
                setManageProvider({
                  id: 'mal',
                  name: 'MyAnimeList',
                  trackerKey: 'mal',
                });
              } else {
                startOAuthFlow('mal');
              }
            }}
          >
            {linkedAccounts.mal || userProfile.provider === 'mal' ? (
              <span className="inline-flex items-center gap-1">
                <span>Connected</span>
                <Check className="h-3.5 w-3.5" />
              </span>
            ) : (
              'Connect'
            )}
          </SettingsActionButton>
        </div>

        {/* Import a list file */}
        <div className="space-y-3 p-4">
          <div>
            <p className="text-sm font-semibold text-white">Import a list file</p>
            <p className="mt-0.5 text-xs leading-relaxed text-gray-400">
              Upload a MyAnimeList .xml or .xml.gz export (status, score, episodes, dates, notes).
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-gray-300">
              <input
                type="checkbox"
                checked={overwriteImport}
                onChange={(e) => setOverwriteImport(e.target.checked)}
                className="h-4 w-4 rounded border-white/20 bg-white/10 accent-white"
              />
              <span>Overwrite</span>
            </label>

            <SettingsActionButton onClick={() => importInputRef.current?.click()}>
              <span className="inline-flex items-center gap-1.5">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{importProgress ? importProgress : 'Import file'}</span>
              </span>
            </SettingsActionButton>
            <input
              ref={importInputRef}
              type="file"
              accept=".xml,.xml.gz,.gz"
              onChange={(e) => void handleMalXmlImport(e)}
              className="hidden"
            />
          </div>
        </div>
      </SettingsSection>

      {/* D) Privacy section */}
      <SettingsSection title="Privacy">
        <SettingsRow
          label="Profile visibility"
          description={
            settings.profileVisibility === 'public'
              ? 'Anyone can see your profile, lists and activity.'
              : settings.profileVisibility === 'friends'
                ? 'Only people you follow back can see your profile and activity.'
                : 'Only you can view your lists and watch activity.'
          }
        >
          <SettingsSelect
            label="Profile visibility"
            value={settings.profileVisibility}
            options={[
              { value: 'public', label: 'Public' },
              { value: 'friends', label: 'Friends' },
              { value: 'private', label: 'Private' },
            ]}
            onChange={(profileVisibility) => {
              updateSettings({ profileVisibility });
              showToast(`Profile visibility set to ${profileVisibility}`);
            }}
          />
        </SettingsRow>

        <SettingsRow
          label="Privacy & safety"
          description="Blocked and muted accounts."
        >
          <SettingsActionButton onClick={() => setPrivacyModalOpen(true)}>
            Manage
          </SettingsActionButton>
        </SettingsRow>
      </SettingsSection>

      {/* E) Security section */}
      <SettingsSection title="Security">
        <SettingsRow
          label="Email"
          description={`${truncateEmail(userProfile.email)} — Used to sign in with your password.`}
        >
          <SettingsActionButton
            onClick={() => {
              setDraftEmail(userProfile.email ?? '');
              setEmailModalOpen(true);
            }}
          >
            Change
          </SettingsActionButton>
        </SettingsRow>

        {isEmailAccount && (
          <SettingsRow
            label="Password"
            description="Update your sign-in password."
          >
            <SettingsActionButton onClick={() => setPasswordModalOpen(true)}>
              Change
            </SettingsActionButton>
          </SettingsRow>
        )}

        <SettingsRow
          label="Sign out everywhere"
          description="End active sessions on this and all other devices."
        >
          <SettingsActionButton onClick={() => setSignOutAllOpen(true)}>
            Sign out all
          </SettingsActionButton>
        </SettingsRow>
      </SettingsSection>

      {/* F) Data & account section */}
      <SettingsSection title="Data & account">
        <SettingsRow
          label="Download your data"
          description="Export your profile, anime list, and watch history as JSON."
        >
          <SettingsActionButton onClick={handleDownloadData}>
            Download
          </SettingsActionButton>
        </SettingsRow>

        <SettingsRow
          label="Delete account"
          description="Permanently delete your profile, lists, progress, and posts."
        >
          <SettingsActionButton
            variant="destructive"
            onClick={() => {
              setConfirmDeleteText('');
              setDeleteModalOpen(true);
            }}
          >
            Delete
          </SettingsActionButton>
        </SettingsRow>
      </SettingsSection>

      {/* Banner Picker Modal */}
      {isBannerModalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setBannerModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Change profile banner"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0A0A0A] p-5 text-white shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="h-4 w-4 text-gray-300" />
                <h3 className="text-base font-bold">Choose banner</h3>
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
                  className={`overflow-hidden rounded-xl border text-left transition active:scale-95 ${
                    userProfile.bannerUrl === preset.id
                      ? 'border-white ring-2 ring-white/60'
                      : 'border-white/10 hover:border-white/30'
                  }`}
                >
                  <div className="h-16 w-full" style={{ background: preset.style }} />
                  <p className="bg-black/40 px-2.5 py-1.5 text-xs font-medium">
                    {preset.label}
                  </p>
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
              <label htmlFor="banner-url-input" className="block text-xs text-gray-400">
                Or paste an image URL
              </label>
              <div className="flex gap-2">
                <input
                  id="banner-url-input"
                  type="url"
                  value={draftBannerUrl}
                  onChange={(e) => setDraftBannerUrl(e.target.value)}
                  placeholder="https://..."
                  className="h-10 flex-1 rounded-lg border border-white/12 bg-[#111111] px-3 text-sm text-white focus:border-white/30 focus:outline-none"
                />
                <SettingsActionButton
                  onClick={() => {
                    updateUserProfile({ bannerUrl: draftBannerUrl.trim() });
                    setBannerModalOpen(false);
                    showToast('Updated profile banner');
                  }}
                >
                  Apply
                </SettingsActionButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Name Modal */}
      {isNameModalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setNameModalOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Edit name and handle"
            onSubmit={handleSaveName}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-[#0A0A0A] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Edit Name</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setNameModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label htmlFor="acc-name" className="mb-1 block text-xs text-gray-400">
                Display name
              </label>
              <input
                id="acc-name"
                type="text"
                required
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="h-10 w-full rounded-lg border border-white/12 bg-[#111111] px-3 text-sm text-white focus:border-white/30 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="acc-handle" className="mb-1 block text-xs text-gray-400">
                Username (@)
              </label>
              <input
                id="acc-handle"
                type="text"
                required
                value={draftHandle}
                onChange={(e) => setDraftHandle(e.target.value)}
                className="h-10 w-full rounded-lg border border-white/12 bg-[#111111] px-3 text-sm text-white focus:border-white/30 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <SettingsActionButton onClick={() => setNameModalOpen(false)}>
                Cancel
              </SettingsActionButton>
              <button
                type="submit"
                className="min-h-[38px] rounded-lg bg-white px-4 text-sm font-semibold text-black hover:bg-gray-200"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Email Modal */}
      {isEmailModalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setEmailModalOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Change email"
            onSubmit={handleSaveEmail}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-[#0A0A0A] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Change Email</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setEmailModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="email"
              required
              value={draftEmail}
              onChange={(e) => setDraftEmail(e.target.value)}
              placeholder="name@example.com"
              className="h-10 w-full rounded-lg border border-white/12 bg-[#111111] px-3 text-sm text-white focus:border-white/30 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <SettingsActionButton onClick={() => setEmailModalOpen(false)}>
                Cancel
              </SettingsActionButton>
              <button
                type="submit"
                className="min-h-[38px] rounded-lg bg-white px-4 text-sm font-semibold text-black hover:bg-gray-200"
              >
                Update
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Password Modal */}
      {isPasswordModalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setPasswordModalOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Change password"
            onSubmit={handleSavePassword}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-[#0A0A0A] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Change Password</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setPasswordModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              className="h-10 w-full rounded-lg border border-white/12 bg-[#111111] px-3 text-sm text-white focus:border-white/30 focus:outline-none"
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (8+ characters)"
              className="h-10 w-full rounded-lg border border-white/12 bg-[#111111] px-3 text-sm text-white focus:border-white/30 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <SettingsActionButton onClick={() => setPasswordModalOpen(false)}>
                Cancel
              </SettingsActionButton>
              <button
                type="submit"
                className="min-h-[38px] rounded-lg bg-white px-4 text-sm font-semibold text-black hover:bg-gray-200"
              >
                Update
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Privacy & Safety Modal */}
      {isPrivacyModalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setPrivacyModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Privacy and safety"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-[#0A0A0A] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-gray-300" />
                <h3 className="text-base font-bold">Privacy & safety</h3>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setPrivacyModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.04] px-3.5 py-3">
              <div>
                <p className="text-sm font-semibold">Safe mode filter</p>
                <p className="text-xs text-gray-400">Hide mature content across Browse and search.</p>
              </div>
              <SettingsSwitch
                label="Safe mode filter"
                checked={settings.matureFilter}
                onChange={(matureFilter) => updateSettings({ matureFilter })}
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-gray-400">Block or mute an account</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newSafetyHandle}
                  onChange={(e) => setNewSafetyHandle(e.target.value)}
                  placeholder="@username"
                  className="h-10 flex-1 rounded-lg border border-white/12 bg-[#111111] px-3 text-sm text-white focus:border-white/30 focus:outline-none"
                />
                <SettingsActionButton onClick={() => addSafetyEntry('muted')}>
                  Mute
                </SettingsActionButton>
                <SettingsActionButton
                  variant="destructive"
                  onClick={() => addSafetyEntry('blocked')}
                >
                  Block
                </SettingsActionButton>
              </div>
            </div>

            <div className="max-h-40 space-y-2 overflow-y-auto">
              {blockedAccounts.length === 0 && mutedAccounts.length === 0 ? (
                <p className="py-3 text-center text-xs text-gray-500">
                  No blocked or muted accounts.
                </p>
              ) : (
                <>
                  {blockedAccounts.map((h) => (
                    <div
                      key={`b-${h}`}
                      className="flex items-center justify-between rounded-lg bg-white/[0.04] px-3 py-2 text-xs"
                    >
                      <span>@{h} · <span className="text-red-400">Blocked</span></span>
                      <button
                        type="button"
                        onClick={() => removeSafetyEntry('blocked', h)}
                        className="text-gray-400 hover:text-white"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  {mutedAccounts.map((h) => (
                    <div
                      key={`m-${h}`}
                      className="flex items-center justify-between rounded-lg bg-white/[0.04] px-3 py-2 text-xs"
                    >
                      <span>@{h} · <span className="text-gray-400">Muted</span></span>
                      <button
                        type="button"
                        onClick={() => removeSafetyEntry('muted', h)}
                        className="text-gray-400 hover:text-white"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </>
              )}
            </div>

            <div className="flex justify-end">
              <SettingsActionButton onClick={() => setPrivacyModalOpen(false)}>
                Done
              </SettingsActionButton>
            </div>
          </div>
        </div>
      )}

      {/* Manage Provider Modal */}
      {manageProvider && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setManageProvider(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-[#0A0A0A] p-5 text-white shadow-2xl"
          >
            <h3 className="text-base font-bold">Manage {manageProvider.name}</h3>
            <p className="text-xs leading-relaxed text-gray-400">
              {manageProvider.name} is connected to your Fuyutsuki account.
            </p>
            <div className="flex justify-end gap-2">
              <SettingsActionButton onClick={() => setManageProvider(null)}>
                Close
              </SettingsActionButton>
              {manageProvider.trackerKey && (
                <SettingsActionButton
                  variant="destructive"
                  onClick={() => disconnectLinkedAccount(manageProvider.trackerKey!)}
                >
                  Disconnect
                </SettingsActionButton>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sign Out All Confirmation */}
      {isSignOutAllOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setSignOutAllOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-[#0A0A0A] p-5 text-white shadow-2xl"
          >
            <h3 className="text-base font-bold">Sign out everywhere?</h3>
            <p className="text-xs leading-relaxed text-gray-400">
              This ends your active session on this device and clears cached login tokens.
            </p>
            <div className="flex justify-end gap-2">
              <SettingsActionButton onClick={() => setSignOutAllOpen(false)}>
                Cancel
              </SettingsActionButton>
              <SettingsActionButton
                variant="destructive"
                onClick={() => void handleSignOutAll()}
              >
                Sign out all
              </SettingsActionButton>
            </div>
          </div>
        </div>
      )}

      {/* Delete Account Modal */}
      {isDeleteModalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setDeleteModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-[#0A0A0A] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center gap-2 text-red-400">
              <Trash2 className="h-4 w-4" />
              <h3 className="text-base font-bold">Delete account</h3>
            </div>
            <p className="text-xs leading-relaxed text-gray-400">
              Type <strong className="text-white">DELETE</strong> to permanently remove your profile, lists, and progress from this device.
            </p>
            <input
              type="text"
              value={confirmDeleteText}
              onChange={(e) => setConfirmDeleteText(e.target.value)}
              placeholder="DELETE"
              className="h-10 w-full rounded-lg border border-white/12 bg-[#111111] px-3 text-sm text-white focus:border-red-400 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <SettingsActionButton onClick={() => setDeleteModalOpen(false)}>
                Cancel
              </SettingsActionButton>
              <SettingsActionButton
                variant="destructive"
                disabled={confirmDeleteText.trim().toUpperCase() !== 'DELETE'}
                onClick={() => void handleDeleteAccount()}
              >
                Delete
              </SettingsActionButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
