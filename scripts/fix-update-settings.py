#!/usr/bin/env python3
from pathlib import Path

p = Path('src/context/AppStateContext.tsx')
t = p.read_text()
if 'const updateSettings = useCallback' in t:
    print('already fixed')
else:
    old = """  const toggleTheme = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);
"""
    new = """  const updateSettings = useCallback((partial: Partial<AppSettingsState>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const toggleTheme = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);
"""
    if old not in t:
        raise SystemExit('anchor not found')
    p.write_text(t.replace(old, new, 1))
    print('updateSettings added')
assert 'const updateSettings = useCallback' in p.read_text()
print('OK')
