#!/usr/bin/env python3
"""Restore entire working tree to a305af6 (parent of 35f6bb7 Liquid Glass ratings/detail UI)."""
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = "a305af6"

subprocess.check_call(["git", "fetch", "--depth", "300", "origin", "main"], cwd=ROOT)
sha = subprocess.check_output(["git", "rev-parse", TARGET], cwd=ROOT, text=True).strip()
print("Restoring entire tree to", TARGET, sha)
subprocess.check_call(["git", "checkout", TARGET, "--", "."], cwd=ROOT)
print("DONE")
