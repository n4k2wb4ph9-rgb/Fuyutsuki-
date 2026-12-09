#!/usr/bin/env python3
from pathlib import Path
parts = [Path(f"scripts/surg_auth_{i}.txt").read_text() for i in range(5)]
Path("scripts/_apply_auth_surgical.py").write_text("".join(parts))
print("assembled", sum(len(p) for p in parts))
import runpy
runpy.run_path("scripts/_apply_auth_surgical.py", run_name="__main__")
