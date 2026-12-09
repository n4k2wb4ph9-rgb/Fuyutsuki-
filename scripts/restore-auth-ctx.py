#!/usr/bin/env python3
import base64
from pathlib import Path
parts = [Path(f"scripts/auth_ctx_{i}.txt").read_text().strip() for i in range(4)]
Path("src/context/AppStateContext.tsx").write_bytes(base64.b64decode("".join(parts)))
text = Path("src/context/AppStateContext.tsx").read_text()
assert "signInWithProvider" in text
assert "isAuthOpen" in text
print("AppStateContext auth restored", len(text))
