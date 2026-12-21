#!/usr/bin/env python3
"""Restore home carousel + artwork files to the commit just before bottom-nav work."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
PRE = "35f6bb7"

FILES = [
    "src/components/ArtworkDisplay.tsx",
    "src/components/HomeHeroSection.tsx",
    "src/components/HomePosterCarousel.tsx",
    "src/components/HomeSpotlightCarousel.tsx",
    "src/hooks/useAnimeTitleLogo.ts",
    "src/pages/HomePage.tsx",
    "src/services/artworkResolver.ts",
    "src/services/artworkResolver.test.ts",
]

# Ensure PRE is available
subprocess.check_call(["git", "fetch", "--depth", "80", "origin", "main"], cwd=ROOT)

for rel in FILES:
    try:
        data = subprocess.check_output(["git", "show", f"{PRE}:{rel}"], cwd=ROOT)
    except subprocess.CalledProcessError:
        print(f"skip missing {rel}")
        continue
    path = ROOT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    print(f"restored {rel} ({len(data)} bytes)")

print("DONE")
