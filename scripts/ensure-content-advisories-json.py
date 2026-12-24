#!/usr/bin/env python3
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
path = ROOT / "src/data/contentAdvisories.json"
path.parent.mkdir(parents=True, exist_ok=True)
if not path.exists() or not path.read_text(encoding="utf-8").strip():
    path.write_text("{}\n", encoding="utf-8")
    print("created", path)
else:
    print("exists", path)
