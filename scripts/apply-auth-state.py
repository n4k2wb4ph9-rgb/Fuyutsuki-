#!/usr/bin/env python3
"""Patch AppStateContext for local auth modal (no OAuth backend required)."""
from pathlib import Path
import re
import sys

p = Path("src/context/AppStateContext.tsx")
t = p.read_text()

if "signInWithProvider" in t and "isAuthOpen" in t:
    print("already has auth")
    sys.exit(0)

t2, n = re.subn(
    r"export interface UserProfileState \{\n  name: string;\n\}",
    """export type AuthProviderId =
  | 'telegram'
  | 'x'
  | 'apple'
  | 'anilist'
  | 'mal'
  | 'email'
  | 'guest';

export interface UserProfileState {
  name: string;
  email?: string;
  provider?: AuthProviderId;
  signedIn?: boolean;
  signedInAt?: number;
}""",
    t,
    count=1,
)
if n != 1:
    print("WARN UserProfileState", n, file=sys.stderr)
else:
    t = t2
    print("UserProfileState extended")

if "isAuthOpen" not in t:
    t2, n = re.subn(
        r"  isProfileOpen: boolean;\n  setProfileOpen: \(open: boolean\) => void;\n  toastMessage: string \| null;\n  showToast: \(message: string\) => void;\n\}",
        """  isProfileOpen: boolean;
  setProfileOpen: (open: boolean) => void;
  isAuthOpen: boolean;
  setAuthOpen: (open: boolean) => void;
  signInWithProvider: (
    provider: AuthProviderId,
    details?: { name?: string; email?: string }
  ) => Promise<void>;
  signOut: () => void;
  toastMessage: string | null;
  showToast: (message: string) => void;
}""",
        t,
        count=1,
    )
    if n != 1:
        print("WARN interface", n, file=sys.stderr)
    else:
        t = t2
        print("context interface updated")

t = t.replace(
    "const DEFAULT_PROFILE: UserProfileState = {\n  name: 'Profile',\n};",
    "const DEFAULT_PROFILE: UserProfileState = {\n  name: 'Profile',\n  signedIn: false,\n};",
)

old_init = """  const [userProfile, setUserProfile] = useState<UserProfileState>(() => {
    const saved = readStorage<{ name?: string }>(STORAGE_KEYS.profile, DEFAULT_PROFILE);
    return {
      name:
        typeof saved?.name === 'string' && saved.name.trim()
          ? saved.name.trim()
          : DEFAULT_PROFILE.name,
    };
  });"""
new_init = """  const [userProfile, setUserProfile] = useState<UserProfileState>(() => {
    const saved = readStorage<Partial<UserProfileState>>(STORAGE_KEYS.profile, DEFAULT_PROFILE);
    return {
      name:
        typeof saved?.name === 'string' && saved.name.trim()
          ? saved.name.trim()
          : DEFAULT_PROFILE.name,
      email: typeof saved?.email === 'string' ? saved.email : undefined,
      provider: saved?.provider,
      signedIn: Boolean(saved?.signedIn),
      signedInAt: typeof saved?.signedInAt === 'number' ? saved.signedInAt : undefined,
    };
  });"""
if old_init in t:
    t = t.replace(old_init, new_init, 1)
    print("profile init updated")
else:
    print("WARN profile init", file=sys.stderr)

if "const [isAuthOpen" not in t:
    t = t.replace(
        "  const [isProfileOpen, setProfileOpen] = useState<boolean>(false);\n",
        "  const [isProfileOpen, setProfileOpen] = useState<boolean>(false);\n  const [isAuthOpen, setAuthOpen] = useState<boolean>(false);\n",
        1,
    )
    print("isAuthOpen state")

m = re.search(
    r"const updateDisplayName = useCallback\(\s*\(name: string\) => \{[\s\S]*?\},\s*\[\]\s*\);",
    t,
)
if not m:
    print("WARN updateDisplayName not found", file=sys.stderr)
else:
    replacement = """const updateDisplayName = useCallback(
    (name: string) => {
      const clean = name.trim() || DEFAULT_PROFILE.name;
      setUserProfile((prev) => {
        const next = { ...prev, name: clean };
        writeStorage(STORAGE_KEYS.profile, next);
        return next;
      });
    },
    []
  );

  const signInWithProvider = useCallback(
    async (
      provider: AuthProviderId,
      details?: { name?: string; email?: string }
    ) => {
      const providerNames: Record<AuthProviderId, string> = {
        telegram: 'Telegram',
        x: 'X',
        apple: 'Apple',
        anilist: 'AniList',
        mal: 'MyAnimeList',
        email: 'Email',
        guest: 'Guest',
      };
      const baseName =
        details?.name?.trim() ||
        (provider === 'email' && details?.email
          ? details.email.split('@')[0]
          : '') ||
        userProfile.name;
      const next: UserProfileState = {
        name:
          baseName && baseName !== 'Profile'
            ? baseName
            : providerNames[provider] + ' User',
        email: details?.email?.trim() || userProfile.email,
        provider,
        signedIn: true,
        signedInAt: Date.now(),
      };
      setUserProfile(next);
      writeStorage(STORAGE_KEYS.profile, next);
      showToast(`Signed in with ${providerNames[provider]}`);
    },
    [showToast, userProfile.email, userProfile.name]
  );

  const signOut = useCallback(() => {
    const next: UserProfileState = { name: 'Profile', signedIn: false };
    setUserProfile(next);
    writeStorage(STORAGE_KEYS.profile, next);
    showToast('Signed out');
  }, [showToast]);"""
    t = t[: m.start()] + replacement + t[m.end() :]
    print("signIn helpers")

if "signInWithProvider," not in t:
    t = t.replace(
        """        isProfileOpen,
        setProfileOpen,
        toastMessage,
        showToast,""",
        """        isProfileOpen,
        setProfileOpen,
        isAuthOpen,
        setAuthOpen,
        signInWithProvider,
        signOut,
        toastMessage,
        showToast,""",
    )
    print("provider value")

p.write_text(t)
assert "signInWithProvider" in t
assert "isAuthOpen" in t
print("AUTH STATE PATCH DONE")
