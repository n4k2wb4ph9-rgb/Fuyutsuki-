#!/usr/bin/env python3
"""Restore sidebar navigation in App.tsx (remove bottom tab bar)."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
app = ROOT / "src/App.tsx"
text = app.read_text(encoding="utf-8")

# If file was corrupted to placeholder, recover from git history
if "PLACEHOLDER" in text or "function AppShell" not in text or len(text) < 500:
    recovered = subprocess.check_output(
        ["git", "show", "35f6bb7:src/App.tsx"],
        cwd=ROOT,
        text=True,
    )
    # Prefer recovering from the commit right before tab bar, if available
    app.write_text(recovered, encoding="utf-8")
    text = recovered
    print("Recovered App.tsx from 35f6bb7")

# Normalize imports
if "AppleMusicTabBar" in text:
    text = text.replace(
        "import { AppleMusicTabBar, TabBarSpacer } from './components/AppleMusicTabBar';\n",
        "",
    )
if "ContinuePlayingMiniPlayer" in text:
    text = text.replace(
        "import { ContinuePlayingMiniPlayer } from './components/ContinuePlayingMiniPlayer';\n",
        "",
    )
if "from './components/AppSidebar'" not in text:
    text = text.replace(
        "import { AppStateProvider, useAppState } from './context/AppStateContext';",
        "import { AppStateProvider, useAppState } from './context/AppStateContext';\nimport { AppSidebar } from './components/AppSidebar';",
        1,
    )

# Replace shell body
import re

def replace_shell(src: str) -> str:
    # Strip bottom nav pieces if present
    src = src.replace("      <AppleMusicTabBar />\n", "")
    src = src.replace("      <ContinuePlayingMiniPlayer />\n", "")
    src = src.replace("        <TabBarSpacer />\n", "")
    if "<AppSidebar />" not in src:
        src = src.replace(
            '    <div className="app-shell-root min-h-screen bg-black text-white">\n',
            '    <div className="app-shell-root min-h-screen bg-black text-white">\n      <AppSidebar />\n',
            1,
        )
    return src

text = replace_shell(text)
app.write_text(text, encoding="utf-8")
print("Sidebar navigation restored")
print("DONE")
