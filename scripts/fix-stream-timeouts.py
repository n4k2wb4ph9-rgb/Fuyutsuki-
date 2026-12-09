#!/usr/bin/env python3
from pathlib import Path
import re

# --- anikoto: tighter timeouts, single primary slug first ---
ap = Path('lib/stream-providers/anikoto.ts')
at = ap.read_text()

at = at.replace(
    'const timeoutMs = options.timeoutMs ?? 15_000;',
    'const timeoutMs = Math.min(options.timeoutMs ?? 8_000, 12_000);',
)
at = at.replace(
    'const timeoutMs = Math.min(params.timeoutMs ?? 18_000, 25_000);',
    'const timeoutMs = Math.min(params.timeoutMs ?? 10_000, 12_000);',
)

# Only try first 2 slug candidates max
if 'slugs.slice(0, 2)' not in at:
    at = at.replace(
        'for (const slug of slugs) {',
        'for (const slug of slugs.slice(0, 2)) {',
        1,
    )

ap.write_text(at)
print('anikoto timeouts tightened')

# --- index resolveStream: per-provider budget ---
ip = Path('lib/stream-providers/index.ts')
it = ip.read_text()

# Inject timeout clamp before provider.resolve if not present
if 'perProviderTimeout' not in it:
    old = '''  for (const provider of ordered) {
    attemptedProviders.push(provider.id);
    try {
      console.log('[resolveStream] trying', provider.id, provider.name);
      const result = await provider.resolve(params);'''
    new = '''  // Keep total wait reasonable across the chain (Render free-tier cold starts).
  const chainBudgetMs = Math.min(params.timeoutMs ?? 45_000, 55_000);
  const startedAt = Date.now();
  const providerCount = Math.max(ordered.length, 1);

  for (const provider of ordered) {
    const elapsed = Date.now() - startedAt;
    const remaining = chainBudgetMs - elapsed;
    if (remaining < 2_500) {
      details[provider.id] = 'Skipped — chain time budget exhausted';
      break;
    }
    const perProviderTimeout = Math.min(
      Math.max(4_000, Math.floor(remaining / Math.max(providerCount - attemptedProviders.length, 1))),
      provider.id === 'anikoto' ? 12_000 : 18_000
    );
    attemptedProviders.push(provider.id);
    try {
      console.log('[resolveStream] trying', provider.id, provider.name, 'timeout', perProviderTimeout);
      const result = await provider.resolve({ ...params, timeoutMs: perProviderTimeout });'''
    if old in it:
        it = it.replace(old, new, 1)
        print('resolveStream budget added')
    else:
        print('WARN: resolve loop not matched')
        print(repr(it[it.find('for (const provider'):it.find('for (const provider')+200] if 'for (const provider' in it else 'missing'))
else:
    print('resolveStream already has budget')

ip.write_text(it)
print('DONE')
