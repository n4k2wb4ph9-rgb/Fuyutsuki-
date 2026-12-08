#!/usr/bin/env python3
import base64
from pathlib import Path
parts = [Path(f"scripts/side_b64_{i}.txt").read_text().strip() for i in range(5)]
Path("src/components/AppSidebar.tsx").write_bytes(base64.b64decode("".join(parts)))
css_b64 = Path("scripts/css_b64.txt").read_text().strip()
Path("src/index.css").write_bytes(base64.b64decode(css_b64))
text = Path("src/components/AppSidebar.tsx").read_text()
assert "Channels" not in text
assert "Isekai" in text
assert "staggerChildren" in text
print("NAV UI RESTORED", len(text))
