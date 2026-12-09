#!/usr/bin/env python3
from pathlib import Path

p = Path('src/components/AuthModal.tsx')
t = p.read_text()

# Remove Apple button block
old_btn = '''                <button type="button" disabled={busy} onClick={() => handleProvider('apple')} className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-white text-[15px] font-semibold text-black transition-transform active:scale-[0.98] disabled:opacity-60">
                  <Apple className="h-[18px] w-[18px]" strokeWidth={2.25} />
                  Continue with Apple
                </button>
'''
if old_btn in t:
    t = t.replace(old_btn, '', 1)
    print('removed Apple button')
else:
    # try flexible
    import re
    t2, n = re.subn(
        r"\s*<button type=\"button\" disabled=\{busy\} onClick=\{\(\) => handleProvider\('apple'\)\}[^>]*>[\s\S]*?Continue with Apple\s*</button>\s*",
        '\n',
        t,
        count=1,
    )
    if n:
        t = t2
        print('removed Apple button via regex')
    else:
        print('Apple button not found')

# Remove apple redirect branch
old_branch = '''    if (provider === 'apple') {
      setBusy(true);
      setError(null);
      window.location.assign(`${window.location.origin}/api/auth/apple`);
      return;
    }
'''
if old_branch in t:
    t = t.replace(old_branch, '', 1)
    print('removed apple handler')

# Drop unused Apple import if no longer referenced
if 'Apple' not in t.replace("import { Apple, Mail, X } from 'lucide-react';", ''):
    t = t.replace("import { Apple, Mail, X } from 'lucide-react';", "import { Mail, X } from 'lucide-react';", 1)
    print('removed Apple import')
elif "from 'lucide-react'" in t and 'Apple className' not in t and "handleProvider('apple')" not in t:
    t = t.replace('Apple, ', '').replace(', Apple', '')
    print('cleaned Apple from import')

p.write_text(t)
print('DONE')
