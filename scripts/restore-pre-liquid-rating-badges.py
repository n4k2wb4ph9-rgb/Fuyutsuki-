#!/usr/bin/env python3
"""Restore RatingMetricsRow to pre-Liquid-Glass version (a305af6 / before 35f6bb7)."""
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = "a305af6"

subprocess.check_call(["git", "fetch", "--depth", "200", "origin", "main"], cwd=ROOT)
data = subprocess.check_output(["git", "show", f"{TARGET}:src/components/RatingMetricsRow.tsx"], cwd=ROOT)
path = ROOT / "src/components/RatingMetricsRow.tsx"
path.write_bytes(data)
print(f"restored RatingMetricsRow.tsx ({len(data)} bytes)")

hero = ROOT / "src/components/DetailHeroSection.tsx"
t = hero.read_text(encoding="utf-8")
old = """        <RatingMetricsRow
          metrics={externalMetrics}
          malId={effectiveMalId}
          anilistId={effectiveAnilistId}
          className="mt-2.5"
        />"""
new = """        <RatingMetricsRow
          metrics={externalMetrics}
          className="mt-2.5"
        />"""
if old in t:
    hero.write_text(t.replace(old, new, 1), encoding="utf-8")
    print("DetailHeroSection call site cleaned")
elif "malId={effectiveMalId}" not in t:
    print("DetailHeroSection already clean")
else:
    print("WARN: call site pattern not found")
print("DONE")
