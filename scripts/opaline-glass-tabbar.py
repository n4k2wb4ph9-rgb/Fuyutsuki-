#!/usr/bin/env python3
"""Port Opaline GlassTabBar from deepraj21/opaline into Fuyu."""
from pathlib import Path
import subprocess
import tempfile
import shutil
import re

ROOT = Path(__file__).resolve().parents[1]

def cn_util():
    (ROOT / "src/lib").mkdir(parents=True, exist_ok=True)
    (ROOT / "src/lib/utils.ts").write_text(
        "export function cn(...inputs: unknown[]) {\n"
        "  return inputs\n"
        "    .flatMap((v) => {\n"
        "      if (!v) return [];\n"
        "      if (typeof v === 'string') return [v];\n"
        "      if (Array.isArray(v)) return v.filter(Boolean);\n"
        "      if (typeof v === 'object') {\n"
        "        return Object.entries(v as Record<string, unknown>)\n"
        "          .filter(([, on]) => Boolean(on))\n"
        "          .map(([k]) => k);\n"
        "      }\n"
        "      return [];\n"
        "    })\n"
        "    .join(' ');\n"
        "}\n",
        encoding="utf-8",
    )
    print("src/lib/utils.ts")

def main():
    cn_util()
    dest = ROOT / "src/components/opaline"
    dest.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        td_path = Path(td)
        subprocess.check_call(
            [
                "git",
                "clone",
                "--depth",
                "1",
                "https://github.com/deepraj21/opaline.git",
                str(td_path / "opaline"),
            ]
        )
        base = td_path / "opaline"
        mapping = {
            "registry/opaline/hooks/use-active-indicator.ts": dest / "use-active-indicator.ts",
            "registry/opaline/lib/glass-refraction.ts": dest / "glass-refraction.ts",
            "registry/opaline/ui/opaline/liquid-glass.tsx": dest / "liquid-glass.tsx",
            "registry/opaline/ui/opaline/glass-tab-bar.tsx": dest / "glass-tab-bar.tsx",
        }
        for src_rel, out in mapping.items():
            text = (base / src_rel).read_text(encoding="utf-8")
            text = text.replace('"use client"\n\n', "")
            text = text.replace('import { Slot } from "radix-ui"\n\n', "")
            text = text.replace(
                'import { cn } from "@/lib/utils"',
                "import { cn } from '../../lib/utils'",
            )
            text = text.replace(
                'from "@/registry/opaline/lib/glass-refraction"',
                "from './glass-refraction'",
            )
            text = text.replace(
                'from "@/registry/opaline/hooks/use-active-indicator"',
                "from './use-active-indicator'",
            )
            text = text.replace(
                'from "@/registry/opaline/ui/opaline/liquid-glass"',
                "from './liquid-glass'",
            )
            text = text.replace(
                "  const Comp = asChild ? Slot.Root : \"div\"",
                '  const Comp = "div"',
            )
            text = text.replace(
                "      <Slot.Slottable>{children}</Slot.Slottable>",
                "      {children}",
            )
            out.write_text(text, encoding="utf-8")
            print("wrote", out.relative_to(ROOT))

    # App-facing tab bar: Home Series Movies Library Profile
    (ROOT / "src/components/AppleMusicTabBar.tsx").write_text(
        r'''import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { Home, Tv, Clapperboard, Library, User } from 'lucide-react';
import { GlassTabBar, GlassTabBarItem } from './opaline/glass-tab-bar';
import { useAppState } from '../context/AppStateContext';

const TABS = [
  {
    value: 'home',
    to: '/',
    label: 'Home',
    icon: <Home />,
    match: (p: string) => p === '/' || p.startsWith('/anime'),
  },
  {
    value: 'series',
    to: '/tv',
    label: 'Series',
    icon: <Tv />,
    match: (p: string) =>
      p.startsWith('/tv') || p.startsWith('/schedule') || p.startsWith('/discover'),
  },
  {
    value: 'movies',
    to: '/movies',
    label: 'Movies',
    icon: <Clapperboard />,
    match: (p: string) => p.startsWith('/movies'),
  },
  {
    value: 'library',
    to: '/my',
    label: 'Library',
    icon: <Library />,
    match: (p: string) =>
      p.startsWith('/my') || p.startsWith('/library') || p.startsWith('/continue-watching'),
  },
  {
    value: 'profile',
    to: '/profile',
    label: 'Profile',
    icon: <User />,
    match: (p: string) => p.startsWith('/profile') || p.startsWith('/settings') || p.startsWith('/u/'),
  },
] as const;

export function AppleMusicTabBar() {
  const location = useLocation();
  const { activePlayer } = useAppState();
  const path = location.pathname;

  const activeValue = useMemo(() => {
    const hit = TABS.find((t) => t.match(path));
    return hit?.value ?? 'home';
  }, [path]);

  if (activePlayer || path.startsWith('/watch/')) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pb-[max(0.55rem,env(safe-area-inset-bottom))] pt-2">
      <div className="pointer-events-auto w-full max-w-[420px]">
        <GlassTabBar value={activeValue} className="w-full shadow-2xl">
          {TABS.map((tab) => (
            <GlassTabBarItem
              key={tab.value}
              value={tab.value}
              to={tab.to}
              label={tab.label}
              icon={tab.icon}
            />
          ))}
        </GlassTabBar>
      </div>
    </div>
  );
}

export function TabBarSpacer() {
  const location = useLocation();
  const { activePlayer } = useAppState();
  if (activePlayer || location.pathname.startsWith('/watch/')) {
    return null;
  }
  return (
    <div
      aria-hidden
      className="w-full shrink-0"
      style={{ height: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
    />
  );
}
''',
        encoding="utf-8",
    )
    print("AppleMusicTabBar.tsx")

    # Patch glass-tab-bar to support `to` navigation
    gtb = dest / "glass-tab-bar.tsx"
    text = gtb.read_text(encoding="utf-8")
    if "useNavigate" not in text:
        text = text.replace(
            'import * as React from "react"\n',
            'import * as React from "react"\nimport { useNavigate } from "react-router-dom"\n',
            1,
        )
        text = text.replace(
            "  icon: React.ReactNode\n  label: string\n}) {",
            "  icon: React.ReactNode\n  label: string\n  to?: string\n}) {",
            1,
        )
        text = text.replace(
            "  const ctx = React.useContext(TabBarContext)\n  const active = ctx?.value === value",
            "  const ctx = React.useContext(TabBarContext)\n  const navigate = useNavigate()\n  const active = ctx?.value === value",
            1,
        )
        text = text.replace(
            "          ctx?.setValue(value)\n          onClick?.(e)",
            "          ctx?.setValue(value)\n          onClick?.(e)\n          if (to) navigate(to)",
            1,
        )
        # flex items for 5 equal tabs
        text = text.replace(
            '"relative z-10 flex h-14 min-w-18 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full px-3',
            '"relative z-10 flex h-14 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full px-2',
            1,
        )
        text = text.replace(
            'className="relative flex items-center"',
            'className="relative flex w-full items-center"',
            1,
        )
        # drop asChild requirement on outer glass
        text = text.replace(
            '<LiquidGlass asChild className={cn("rounded-full p-1", className)}>',
            '<LiquidGlass className={cn("rounded-full p-1", className)} variant="frosted" bezel={14}>',
            1,
        )
        gtb.write_text(text, encoding="utf-8")
        print("glass-tab-bar patched for routing")

    # CSS tokens
    css_path = ROOT / "src/index.css"
    ct = css_path.read_text(encoding="utf-8")
    if "--glass-tint:" not in ct:
        ct += '''
/* Opaline liquid glass tokens (deepraj21/opaline) */
:root {
  --glass-tint: oklch(1 0 0 / 14%);
  --glass-tint-frosted: oklch(1 0 0 / 42%);
  --glass-rim: inset 1px 1px 0 -0.5px oklch(1 0 0 / 85%), inset -1px -1px 0 -0.5px oklch(1 0 0 / 55%), inset 0 0 0 0.5px oklch(1 0 0 / 40%), inset 0 0 12px -4px oklch(1 0 0 / 60%);
  --glass-shadow: 0 1px 2px oklch(0 0 0 / 6%), 0 10px 32px -8px oklch(0 0 0 / 22%);
  --glass-foreground: oklch(0.97 0.002 286);
  --glass-highlight: oklch(1 0 0 / 62%);
}
html.dark, html:not(.theme-light) {
  --glass-tint: oklch(0.2 0.004 286 / 22%);
  --glass-tint-frosted: oklch(0.2 0.004 286 / 50%);
  --glass-rim: inset 1px 1px 0 -0.5px oklch(1 0 0 / 45%), inset -1px -1px 0 -0.5px oklch(1 0 0 / 22%), inset 0 0 0 0.5px oklch(1 0 0 / 16%), inset 0 0 12px -4px oklch(1 0 0 / 22%);
  --glass-shadow: 0 1px 2px oklch(0 0 0 / 35%), 0 16px 40px -10px oklch(0 0 0 / 55%);
  --glass-foreground: oklch(0.97 0.002 286);
  --glass-highlight: oklch(1 0 0 / 28%);
}
'''
        css_path.write_text(ct, encoding="utf-8")
        print("glass CSS")

    # Ensure App shell uses AppleMusicTabBar
    app = ROOT / "src/App.tsx"
    at = app.read_text(encoding="utf-8")
    if "AppleMusicTabBar" not in at:
        if "AppSidebar" in at:
            at = at.replace(
                "import { AppSidebar } from './components/AppSidebar';",
                "import { AppleMusicTabBar, TabBarSpacer } from './components/AppleMusicTabBar';",
                1,
            )
            at = at.replace("<AppSidebar />", "<AppleMusicTabBar />", 1)
            at = at.replace(
                "<AnimatedRoutes />",
                "<AnimatedRoutes />\n        <TabBarSpacer />",
                1,
            )
            app.write_text(at, encoding="utf-8")
            print("App.tsx wired")
    print("DONE")

if __name__ == "__main__":
    main()
