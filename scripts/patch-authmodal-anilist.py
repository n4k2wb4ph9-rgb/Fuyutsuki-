#!/usr/bin/env python3
from pathlib import Path
p = Path('src/components/AuthModal.tsx')
t = p.read_text()
needle = "await signInWithProvider(provider);\n      setAuthOpen(false);"
if "window.location.href = '/api/auth/anilist'" in t:
    print('already done')
elif needle not in t:
    raise SystemExit('needle missing')
else:
    replacement = """if (provider === 'anilist') {
      setBusy(true);
      setError(null);
      window.location.href = '/api/auth/anilist';
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signInWithProvider(provider);
      setAuthOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
    return; // keep structure"""
    # Replace the whole handleProvider more carefully
    import re
    t2, n = re.subn(
        r"const handleProvider = async \(provider: AuthProviderId\) => \{[\s\S]*?\n  \};",
        """const handleProvider = async (provider: AuthProviderId) => {
    if (busy) return;
    if (provider === 'anilist') {
      setBusy(true);
      setError(null);
      window.location.href = '/api/auth/anilist';
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signInWithProvider(provider);
      setAuthOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };""",
        t,
        count=1,
    )
    if n != 1:
        raise SystemExit(f'replace count {n}')
    p.write_text(t2)
    print('AuthModal OAuth redirect applied')
