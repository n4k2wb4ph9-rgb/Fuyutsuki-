#!/usr/bin/env python3
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
p = ROOT / "server.ts"
t = p.read_text(encoding="utf-8")
if "[server] failed to start" not in t:
    if "void createServer();" not in t:
        raise SystemExit("createServer call missing")
    t = t.replace(
        "void createServer();",
        """void createServer().catch((err: unknown) => {
  console.error('[server] failed to start:', err);
  process.exit(1);
});

process.on('SIGTERM', () => {
  console.warn('[server] received SIGTERM — shutting down');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.warn('[server] received SIGINT — shutting down');
  process.exit(0);
});""",
        1,
    )
    p.write_text(t, encoding="utf-8")
    print("server.ts patched")
else:
    print("already patched")

# Keep advisory JSON present so git + prebuild stay aligned
data = ROOT / "src/data"
data.mkdir(parents=True, exist_ok=True)
for name in ("contentAdvisories.override.json", "contentAdvisories.json"):
    f = data / name
    if not f.exists():
        f.write_text("{}\n", encoding="utf-8")
        print("created", name)
print("DONE")
