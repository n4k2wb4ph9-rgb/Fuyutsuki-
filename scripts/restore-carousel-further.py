#!/usr/bin/env python3
"""Restore home carousel files further back to 8798337 (before TMDB home title logos)."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
PRE = "8798337"

FILES = [
    "src/pages/HomePage.tsx",
    "src/components/HomeHeroSection.tsx",
    "src/components/HomePosterCarousel.tsx",
    "src/components/HomeSpotlightCarousel.tsx",
    "src/components/ArtworkDisplay.tsx",
]

subprocess.check_call(["git", "fetch", "--depth", "120", "origin", "main"], cwd=ROOT)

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
