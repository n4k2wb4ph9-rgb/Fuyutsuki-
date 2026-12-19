#!/usr/bin/env python3
"""Fix ReferenceError: anikuraHeroUrl is not defined on DetailPage."""
from pathlib import Path
import re

p = Path(__file__).resolve().parents[1] / "src/pages/DetailPage.tsx"
t = p.read_text(encoding="utf-8")
if "anikuraHeroUrl" not in t:
    print("already clean")
else:
    t = t.replace("heroImageUrl={anikuraHeroUrl}", "heroImageUrl={activeSeasonMedia.heroImageUrl}")
    if "const anikuraHeroUrl" in t:
        t2, n = re.subn(
            r"\n  const anikuraHeroUrl = \[[\s\S]*?\]\.find\([^;]+;\n",
            "\n",
            t,
            count=1,
        )
        if n:
            t = t2
            print("removed anikuraHeroUrl definition")
    t = t.replace("anikuraHeroUrl", "activeSeasonMedia.heroImageUrl")
    p.write_text(t, encoding="utf-8")
    print("fixed anikuraHeroUrl references")
print("DONE")
