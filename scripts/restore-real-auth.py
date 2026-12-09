#!/usr/bin/env python3
import base64
from pathlib import Path

def restore(name: str, dest: str, count: int):
    parts = [Path(f"scripts/{name}_{i}.txt").read_text().strip() for i in range(count)]
    Path(dest).parent.mkdir(parents=True, exist_ok=True)
    Path(dest).write_bytes(base64.b64decode("".join(parts)))
    print("restored", dest, Path(dest).stat().st_size)

restore("authmodal", "src/components/AuthModal.tsx", 4)
restore("appstate", "src/context/AppStateContext.tsx", 6)
restore("server", "server.ts", 6)

text = Path("src/components/AuthModal.tsx").read_text()
assert "Sakura" not in text
assert "signUpWithEmail" in text
assert "signUpWithEmail" in Path("src/context/AppStateContext.tsx").read_text()
assert "/api/auth/signup" in Path("server.ts").read_text()

gi = Path(".gitignore")
g = gi.read_text() if gi.exists() else ""
if "data/" not in g:
    gi.write_text(g.rstrip() + "\n\n# Auth user store\ndata/\n")

print("REAL AUTH RESTORE COMPLETE")
