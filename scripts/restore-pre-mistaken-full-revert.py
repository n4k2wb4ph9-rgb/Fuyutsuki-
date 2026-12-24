#!/usr/bin/env python3
"""Undo the a36786d full-site restore by checking out the tree at d7f4255 (tip before that mistake)."""
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = "d7f4255"

subprocess.check_call(["git", "fetch", "--depth", "200", "origin", "main"], cwd=ROOT)
sha = subprocess.check_output(["git", "rev-parse", TARGET], cwd=ROOT, text=True).strip()
print("Restoring tree to", TARGET, sha)
subprocess.check_call(["git", "checkout", TARGET, "--", "."], cwd=ROOT)
print("DONE")
