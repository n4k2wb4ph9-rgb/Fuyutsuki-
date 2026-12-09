#!/usr/bin/env python3
"""Surgical patch: remove sakura, wire real email signup/login end-to-end."""
from pathlib import Path

def patch_auth_modal():
    p = Path("src/components/AuthModal.tsx")
    t = p.read_text()
    # Remove SakuraMark function and usage
    if "function SakuraMark" in t:
        start = t.index("function SakuraMark")
        end = t.index("export function AuthModal")
        t = t[:start] + t[end:]
    t = t.replace("            <SakuraMark />\n\n", "")
    t = t.replace("<SakuraMark />\n", "")

    # Expand context usage
    t = t.replace(
        "  const { isAuthOpen, setAuthOpen, signInWithProvider, userProfile } = useAppState();",
        "  const {\n    isAuthOpen,\n    setAuthOpen,\n    signInWithProvider,\n    signUpWithEmail,\n    signInWithEmail,\n    userProfile,\n  } = useAppState();",
    )

    # Mode + password state
    if "password" not in t or "signUpWithEmail" not in t:
        t = t.replace(
            "  const [mode, setMode] = useState<'signin' | 'signup' | 'email'>('signin');\n  const [email, setEmail] = useState('');\n  const [displayName, setDisplayName] = useState('');\n  const [busy, setBusy] = useState(false);",
            "  const [mode, setMode] = useState<'signin' | 'signup' | 'email-signin' | 'email-signup'>('signin');\n  const [email, setEmail] = useState('');\n  const [password, setPassword] = useState('');\n  const [displayName, setDisplayName] = useState('');\n  const [busy, setBusy] = useState(false);\n  const [error, setError] = useState<string | null>(null);",
        )

    # Reset on open
    t = t.replace(
        "    setMode('signin');\n    setEmail('');\n    setDisplayName(userProfile.name === 'Profile' ? '' : userProfile.name);",
        "    setMode('signin');\n    setEmail('');\n    setPassword('');\n    setDisplayName(userProfile.name === 'Profile' ? '' : userProfile.name);\n    setError(null);",
    )

    # Replace email submit handler entirely if still mock
    old_submit = """  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) return;
    setBusy(true);
    try {
      await signInWithProvider('email', {
        email: cleanEmail,
        name: displayName.trim() || cleanEmail.split('@')[0],
      });
      setAuthOpen(false);
    } finally {
      setBusy(false);
    }
  };"""
    new_submit = """  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mode === 'email-signup') {
        await signUpWithEmail({
          email: cleanEmail,
          password,
          name: displayName.trim() || cleanEmail.split('@')[0],
        });
      } else {
        await signInWithEmail({ email: cleanEmail, password });
      }
      setAuthOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };"""
    if old_submit in t:
        t = t.replace(old_submit, new_submit)

    # Title/subtitle
    t = t.replace(
        """  const title =
    mode === 'signup' ? 'Create account' : mode === 'email' ? 'Continue with email' : 'Welcome back';
  const subtitle =
    mode === 'signup'
      ? 'Save your lists, progress, and favorites across devices.'
      : mode === 'email'
        ? 'We will keep your session on this device.'
        : 'Sign in to pick up where you left off.';""",
        """  const isEmailMode = mode === 'email-signin' || mode === 'email-signup';
  const isSignup = mode === 'signup' || mode === 'email-signup';
  const title = isSignup ? 'Create account' : isEmailMode ? 'Sign in with email' : 'Welcome back';
  const subtitle = isSignup
    ? 'Save your lists, progress, and favorites across devices.'
    : isEmailMode
      ? 'Enter your email and password to continue.'
      : 'Sign in to pick up where you left off.';""",
    )

    # Replace email form branch: mode === 'email' -> isEmailMode with password field
    if "type=\"password\"" not in t:
        old_form_start = "{mode === 'email' ? ("
        if old_form_start in t:
            t = t.replace(old_form_start, "{isEmailMode ? (", 1)
        # Insert password field after email input closing label
        email_label_end = """                    className="w-full rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-sm text-white outline-none ring-[#0A84FF] placeholder:text-white/35 focus:ring-2"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#0A84FF] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
                >
                  {busy ? 'Signing in…' : 'Continue'}
                </button>"""
        password_block = """                    className="w-full rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-sm text-white outline-none ring-[#0A84FF] placeholder:text-white/35 focus:ring-2"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-white/50">Password</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    autoComplete={mode === 'email-signup' ? 'new-password' : 'current-password'}
                    className="w-full rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-sm text-white outline-none ring-[#0A84FF] placeholder:text-white/35 focus:ring-2"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#0A84FF] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
                >
                  {busy
                    ? mode === 'email-signup'
                      ? 'Creating account…'
                      : 'Signing in…'
                    : mode === 'email-signup'
                      ? 'Create account'
                      : 'Sign in'}
                </button>"""
        if email_label_end in t:
            t = t.replace(email_label_end, password_block, 1)

        # display name only on signup
        t = t.replace(
            """              <form onSubmit={handleEmailSubmit} className="mt-6 space-y-3">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-white/50">Display name</span>""",
            """              <form onSubmit={handleEmailSubmit} className="mt-6 space-y-3">
                {mode === 'email-signup' && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-white/50">Display name</span>""",
        )
        # close the conditional after display name label - find the email label start
        # simpler: after display name input's label close, add )}
        marker = """                    placeholder="Your name"
                    autoComplete="nickname"
                    className="w-full rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-sm text-white outline-none ring-[#0A84FF] placeholder:text-white/35 focus:ring-2"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-white/50">Email</span>"""
        repl = """                    placeholder="Your name"
                    autoComplete="nickname"
                    className="w-full rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-sm text-white outline-none ring-[#0A84FF] placeholder:text-white/35 focus:ring-2"
                  />
                </label>
                )}
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-white/50">Email</span>"""
        if marker in t:
            t = t.replace(marker, repl, 1)

        # email button onClick
        t = t.replace(
            "onClick={() => setMode('email')}",
            "onClick={() => { setMode(isSignup ? 'email-signup' : 'email-signin'); setError(null); }}",
        )
        t = t.replace(
            "Continue with email",
            "{isSignup ? 'Sign up with email' : 'Continue with email'}",
        )
        # fix string that became broken
        t = t.replace(
            ">{isSignup ? 'Sign up with email' : 'Continue with email'}</button>",
            ">{isSignup ? 'Sign up with email' : 'Continue with email'}\n                </button>",
        )

        # mode !== 'email' footer
        t = t.replace("{mode !== 'email' && (", "{!isEmailMode && (")
        t = t.replace("mode === 'signup'", "isSignup")
        t = t.replace("setMode('signin')", "() => { setMode('signin'); setError(null); }")
        t = t.replace("setMode('signup')", "() => { setMode('signup'); setError(null); }")
        # pink colors -> blue
        t = t.replace("text-[#F9A8D4]", "text-[#0A84FF]")
        t = t.replace("hover:text-[#FBCFE8]", "hover:text-[#5AC8FA]")

        # error banner before form
        if 'role="alert"' not in t:
            t = t.replace(
                "            {isEmailMode ? (",
                """            {error && (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-center text-sm text-red-300"
              >
                {error}
              </p>
            )}

            {isEmailMode ? (""",
            )

    # footer text
    t = t.replace(
        "Sign-in is saved on this device",
        "Email accounts are stored on this server",
    )

    p.write_text(t)
    assert "Sakura" not in t
    print("AuthModal patched", p.stat().st_size)


def patch_app_state():
    p = Path("src/context/AppStateContext.tsx")
    t = p.read_text()
    if "from '../api/authClient'" not in t and 'from "../api/authClient"' not in t:
        t = t.replace(
            "} from '../utils/catalog';\n",
            "} from '../utils/catalog';\nimport {\n  signupWithEmail as apiSignup,\n  loginWithEmail as apiLogin,\n  fetchAuthMe,\n  logoutRemote,\n  getStoredAuthToken,\n  setStoredAuthToken,\n} from '../api/authClient';\n",
        )

    if "signUpWithEmail:" not in t:
        t = t.replace(
            """  signInWithProvider: (
    provider: AuthProviderId,
    details?: { name?: string; email?: string }
  ) => Promise<void>;
  signOut: () => void;
""",
            """  signInWithProvider: (
    provider: AuthProviderId,
    details?: { name?: string; email?: string }
  ) => Promise<void>;
  signUpWithEmail: (input: {
    email: string;
    password: string;
    name?: string;
  }) => Promise<void>;
  signInWithEmail: (input: { email: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
""",
        )

    if "restoreSession" not in t:
        t = t.replace(
            """  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);
""",
            """  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    let cancelled = false;
    async function restoreSession() {
      const token = getStoredAuthToken();
      if (!token) return;
      const user = await fetchAuthMe(token);
      if (cancelled) return;
      if (!user) {
        setStoredAuthToken(null);
        return;
      }
      const next: UserProfileState = {
        name: user.name || user.email.split('@')[0] || 'User',
        email: user.email,
        provider: 'email',
        signedIn: true,
        signedInAt: Date.now(),
      };
      setUserProfile(next);
      writeStorage(STORAGE_KEYS.profile, next);
    }
    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);
""",
        )

    if "applyEmailSession" not in t:
        old = """  const signOut = useCallback(() => {
    const next: UserProfileState = { name: 'Profile', signedIn: false };
    setUserProfile(next);
    writeStorage(STORAGE_KEYS.profile, next);
    showToast('Signed out');
  }, [showToast]);
"""
        new = """  const applyEmailSession = useCallback(
    (user: { name: string; email: string }, token: string) => {
      setStoredAuthToken(token);
      const next: UserProfileState = {
        name: user.name || user.email.split('@')[0] || 'User',
        email: user.email,
        provider: 'email',
        signedIn: true,
        signedInAt: Date.now(),
      };
      setUserProfile(next);
      writeStorage(STORAGE_KEYS.profile, next);
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (input: { email: string; password: string; name?: string }) => {
      const result = await apiSignup(input);
      if (!result.ok) {
        throw new Error(result.error);
      }
      applyEmailSession(result.user, result.token);
      showToast('Account created — signed in');
    },
    [applyEmailSession, showToast]
  );

  const signInWithEmail = useCallback(
    async (input: { email: string; password: string }) => {
      const result = await apiLogin(input);
      if (!result.ok) {
        throw new Error(result.error);
      }
      applyEmailSession(result.user, result.token);
      showToast('Signed in');
    },
    [applyEmailSession, showToast]
  );

  const signOut = useCallback(async () => {
    const token = getStoredAuthToken();
    await logoutRemote(token);
    setStoredAuthToken(null);
    const next: UserProfileState = { name: 'Profile', signedIn: false };
    setUserProfile(next);
    writeStorage(STORAGE_KEYS.profile, next);
    showToast('Signed out');
  }, [showToast]);
"""
        if old not in t:
            raise SystemExit("signOut block not found for AppState patch")
        t = t.replace(old, new)

    if "signUpWithEmail," not in t.split("signInWithProvider,")[1][:200]:
        t = t.replace(
            """        signInWithProvider,
        signOut,
        toastMessage,
        showToast,
""",
            """        signInWithProvider,
        signUpWithEmail,
        signInWithEmail,
        signOut,
        toastMessage,
        showToast,
""",
        )

    p.write_text(t)
    assert "signUpWithEmail" in t
    print("AppState patched", p.stat().st_size)


def patch_server():
    p = Path("server.ts")
    t = p.read_text()
    if "signupUser" not in t:
        t = t.replace(
            """import {
  CORS_HEADERS,
""",
            """import {
  signupUser,
  loginUser,
  getUserFromToken,
  logoutToken,
} from './lib/auth.ts';
import {
  CORS_HEADERS,
""",
        )
    if "express.json" not in t:
        t = t.replace(
            "  app.disable('x-powered-by');\n",
            "  app.disable('x-powered-by');\n  app.use(express.json({ limit: '32kb' }));\n",
        )
    if "/api/auth/signup" not in t:
        routes = """
  app.post('/api/auth/signup', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const name = typeof req.body?.name === 'string' ? req.body.name : undefined;
    const result = signupUser({ email, password, name });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.status(201).json(result);
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = loginUser({ email, password });
    if (!result.ok) {
      res.status(401).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const user = getUserFromToken(token);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Not signed in.' });
      return;
    }
    res.json({ ok: true, user });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    logoutToken(token);
    res.json({ ok: true });
  });

"""
        t = t.replace(
            """  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });



  app.get('/api/meta/:id',""",
            """  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });
""" + routes + """
  app.get('/api/meta/:id',""",
        )
    p.write_text(t)
    assert "/api/auth/signup" in t
    print("server patched", p.stat().st_size)


def patch_gitignore():
    p = Path(".gitignore")
    g = p.read_text() if p.exists() else ""
    if "data/" not in g:
        p.write_text(g.rstrip() + "\n\n# Auth user store\ndata/\n")
        print("gitignore updated")
    else:
        print("gitignore already has data/")


if __name__ == "__main__":
    patch_auth_modal()
    patch_app_state()
    patch_server()
    patch_gitignore()
    print("SURGICAL AUTH APPLY COMPLETE")
