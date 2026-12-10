import { useEffect } from 'react';

const USERNAME_FONT_LINK_ATTR = 'data-anikura-username-font';

export function normalizeFontFamilyName(fontFamily?: string | null): string {
  return (fontFamily || '').replace(/["']/g, '').trim();
}

export function buildGoogleFontStylesheetUrl(fontFamily?: string | null): string {
  const clean = normalizeFontFamilyName(fontFamily);
  if (!clean) return '';
  const familyParam = encodeURIComponent(clean).replace(/%20/g, '+');
  return `https://fonts.googleapis.com/css2?family=${familyParam}:wght@400;500;600;700;800;900&display=swap`;
}

export function buildFontStack(fontFamily?: string | null): string | undefined {
  const clean = normalizeFontFamilyName(fontFamily);
  if (!clean) return undefined;
  return `"${clean}", -apple-system, BlinkMacSystemFont, system-ui, sans-serif`;
}

export function injectGoogleFontStylesheet(fontFamily?: string | null): void {
  if (typeof document === 'undefined') return;

  const clean = normalizeFontFamilyName(fontFamily);
  const root = document.documentElement;

  if (!clean) {
    root.style.removeProperty('--anikura-username-font');
    const existing = document.head.querySelector(`link[${USERNAME_FONT_LINK_ATTR}="true"]`);
    if (existing) existing.remove();
    return;
  }

  const stack = buildFontStack(clean);
  if (stack) {
    root.style.setProperty('--anikura-username-font', stack);
  }

  const href = buildGoogleFontStylesheetUrl(clean);
  if (!href) return;

  let linkEl = document.head.querySelector(
    `link[${USERNAME_FONT_LINK_ATTR}="true"]`
  ) as HTMLLinkElement | null;

  if (!linkEl) {
    linkEl = document.createElement('link');
    linkEl.rel = 'stylesheet';
    linkEl.setAttribute(USERNAME_FONT_LINK_ATTR, 'true');
    document.head.appendChild(linkEl);
  }

  if (linkEl.href !== href) {
    linkEl.href = href;
  }
}

export function useUsernameFont(fontFamily?: string | null): {
  fontName: string;
  fontStack: string | undefined;
} {
  const fontName = normalizeFontFamilyName(fontFamily);
  const fontStack = buildFontStack(fontName);

  useEffect(() => {
    injectGoogleFontStylesheet(fontName);
  }, [fontName]);

  return { fontName, fontStack };
}
