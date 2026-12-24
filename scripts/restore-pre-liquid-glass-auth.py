#!/usr/bin/env python3
"""Restore the entire working tree to a36786d (just before Liquid Glass AniList/MAL auth polish)."""
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = "a36786d"

subprocess.check_call(["git", "fetch", "--depth", "200", "origin", "main"], cwd=ROOT)
# Resolve target
sha = subprocess.check_output(["git", "rev-parse", TARGET], cwd=ROOT, text=True).strip()
print("Restoring tree to", TARGET, sha)

# Replace all tracked files with versions from TARGET (keeps history, no force-push needed).
subprocess.check_call(["git", "checkout", TARGET, "--", "."], cwd=ROOT)

# Ensure the restore scripts themselves are not left deleted if they didn't exist at TARGET.
# (They will be restored from this commit's subsequent commit content if present on HEAD before checkout.
# After checkout ., files only in later commits are removed from index — that's intended for a full restore.)

print("DONE")
