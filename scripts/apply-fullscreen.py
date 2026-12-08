#!/usr/bin/env python3
from pathlib import Path
import re
TOGGLE = "  const toggleFullscreen = useCallback(async () => {\n    const el = containerRef.current;\n    const video = videoRef.current as HTMLVideoElement & {\n      webkitEnterFullscreen?: () => void;\n      webkitExitFullscreen?: () => void;\n      webkitDisplayingFullscreen?: boolean;\n    };\n    if (!el) return;\n\n    const doc = document as Document & {\n      webkitFullscreenElement?: Element | null;\n      webkitExitFullscreen?: () => Promise<void> | void;\n      mozCancelFullScreen?: () => Promise<void> | void;\n      msExitFullscreen?: () => Promise<void> | void;\n    };\n    const isApiFullscreen = Boolean(\n      document.fullscreenElement ||\n        doc.webkitFullscreenElement ||\n        (video && video.webkitDisplayingFullscreen)\n    );\n    const isCssFullscreen = el.classList.contains('player-css-fullscreen');\n\n    // Exit path\n    if (isApiFullscreen || isCssFullscreen) {\n      try {\n        if (document.fullscreenElement && document.exitFullscreen) {\n          await document.exitFullscreen();\n        } else if (doc.webkitExitFullscreen) {\n          await doc.webkitExitFullscreen();\n        } else if (doc.mozCancelFullScreen) {\n          await doc.mozCancelFullScreen();\n        } else if (doc.msExitFullscreen) {\n          await doc.msExitFullscreen();\n        } else if (video?.webkitDisplayingFullscreen && video.webkitExitFullscreen) {\n          video.webkitExitFullscreen();\n        }\n      } catch {\n        /* fall through to CSS exit */\n      }\n      el.classList.remove('player-css-fullscreen');\n      document.body.classList.remove('player-fs-lock');\n      setIsFullscreen(false);\n      showControlsTemporarily();\n      return;\n    }\n\n    // Enter path — try standard API, then webkit container, then iOS video, then CSS fallback\n    let entered = false;\n    try {\n      if (el.requestFullscreen) {\n        await el.requestFullscreen();\n        entered = true;\n      }\n    } catch {\n      /* try next */\n    }\n    if (!entered) {\n      const anyEl = el as HTMLElement & {\n        webkitRequestFullscreen?: () => void;\n        webkitRequestFullScreen?: () => void;\n        mozRequestFullScreen?: () => void;\n        msRequestFullscreen?: () => void;\n      };\n      try {\n        if (anyEl.webkitRequestFullscreen) {\n          anyEl.webkitRequestFullscreen();\n          entered = true;\n        } else if (anyEl.webkitRequestFullScreen) {\n          anyEl.webkitRequestFullScreen();\n          entered = true;\n        } else if (anyEl.mozRequestFullScreen) {\n          anyEl.mozRequestFullScreen();\n          entered = true;\n        } else if (anyEl.msRequestFullscreen) {\n          anyEl.msRequestFullscreen();\n          entered = true;\n        }\n      } catch {\n        /* try next */\n      }\n    }\n    // iOS Safari: only the video element can go fullscreen\n    if (!entered && video?.webkitEnterFullscreen) {\n      try {\n        video.webkitEnterFullscreen();\n        entered = true;\n      } catch {\n        /* CSS fallback */\n      }\n    }\n    if (!entered) {\n      el.classList.add('player-css-fullscreen');\n      document.body.classList.add('player-fs-lock');\n      setIsFullscreen(true);\n    }\n    showControlsTemporarily();\n  }, [onNotify, showControlsTemporarily]);"
EFFECT = "  useEffect(() => {\n    const syncFs = () => {\n      const doc = document as Document & {\n        webkitFullscreenElement?: Element | null;\n        mozFullScreenElement?: Element | null;\n        msFullscreenElement?: Element | null;\n      };\n      const apiFs = Boolean(\n        document.fullscreenElement ||\n          doc.webkitFullscreenElement ||\n          doc.mozFullScreenElement ||\n          doc.msFullscreenElement\n      );\n      const cssFs = containerRef.current?.classList.contains('player-css-fullscreen') ?? false;\n      setIsFullscreen(apiFs || cssFs);\n    };\n    const onWebkitBegin = () => setIsFullscreen(true);\n    const onWebkitEnd = () => {\n      // Keep CSS fullscreen if active\n      const cssFs = containerRef.current?.classList.contains('player-css-fullscreen') ?? false;\n      setIsFullscreen(cssFs);\n    };\n    document.addEventListener('fullscreenchange', syncFs);\n    document.addEventListener('webkitfullscreenchange', syncFs as EventListener);\n    const video = videoRef.current;\n    video?.addEventListener('webkitbeginfullscreen', onWebkitBegin);\n    video?.addEventListener('webkitendfullscreen', onWebkitEnd);\n    return () => {\n      document.removeEventListener('fullscreenchange', syncFs);\n      document.removeEventListener('webkitfullscreenchange', syncFs as EventListener);\n      video?.removeEventListener('webkitbeginfullscreen', onWebkitBegin);\n      video?.removeEventListener('webkitendfullscreen', onWebkitEnd);\n    };\n  }, [stream]);"

p = Path("src/components/AppleTVPlayer.tsx")
t = p.read_text()
pat_toggle = re.compile(
    r"  const toggleFullscreen = useCallback\(async \(\) => \{[\s\S]*?\}, \[onNotify[^\]]*\]\);",
    re.M,
)
pat_effect = re.compile(
    r"  useEffect\(\(\) => \{\n    const onFsChange = \(\) => \{[\s\S]*?document\.removeEventListener\('fullscreenchange', onFsChange\);\n  \}, \[\]\);",
    re.M,
)
if pat_toggle.search(t):
    t = pat_toggle.sub(TOGGLE, t, count=1)
    print("toggle replaced")
elif "webkitEnterFullscreen" in t:
    print("toggle already ok")
else:
    print("toggle pattern miss")
if pat_effect.search(t):
    t = pat_effect.sub(EFFECT, t, count=1)
    print("effect replaced")
elif "webkitbeginfullscreen" in t:
    print("effect already ok")
else:
    print("effect pattern miss")
old_esc = '''      } else if (e.key === 'Escape') {
        if (openMenu) {
          setOpenMenu(null);
        } else if (variant === 'fullscreen' && onBack && !document.fullscreenElement) {
          onBack();
        }
      }'''
new_esc = '''      } else if (e.key === 'Escape') {
        if (openMenu) {
          setOpenMenu(null);
        } else if (
          containerRef.current?.classList.contains('player-css-fullscreen') ||
          document.fullscreenElement
        ) {
          e.preventDefault();
          void toggleFullscreen();
        } else if (variant === 'fullscreen' && onBack) {
          onBack();
        }
      }'''
if old_esc in t:
    t = t.replace(old_esc, new_esc, 1)
    print("escape replaced")
old_cls = '''      className={`group relative overflow-hidden bg-black text-white select-none ${
        variant === 'fullscreen'
          ? 'h-full w-full'
          : 'aspect-video w-full rounded-3xl border border-white/10 shadow-2xl'
      } ${className}`}'''
new_cls = '''      className={`group relative overflow-hidden bg-black text-white select-none ${
        variant === 'fullscreen'
          ? 'h-full w-full'
          : 'aspect-video w-full rounded-3xl border border-white/10 shadow-2xl'
      } ${isFullscreen ? 'is-fullscreen' : ''} ${className}`}'''
if old_cls in t:
    t = t.replace(old_cls, new_cls, 1)
    print("className replaced")
p.write_text(t)
css = Path("src/index.css")
c = css.read_text()
if "player-css-fullscreen" not in c:
    c += '''

/* True fullscreen (Fullscreen API) */
.group:fullscreen,
.group:-webkit-full-screen {
  width: 100vw !important;
  height: 100vh !important;
  max-width: none !important;
  max-height: none !important;
  border-radius: 0 !important;
  border: none !important;
  aspect-ratio: auto !important;
}

/* CSS fallback fullscreen (iOS / blocked Fullscreen API) */
.player-css-fullscreen {
  position: fixed !important;
  inset: 0 !important;
  z-index: 9999 !important;
  width: 100vw !important;
  height: 100dvh !important;
  max-width: none !important;
  max-height: none !important;
  border-radius: 0 !important;
  border: none !important;
  aspect-ratio: auto !important;
  background: #000 !important;
}
.player-css-fullscreen video {
  width: 100% !important;
  height: 100% !important;
  object-fit: contain !important;
}
body.player-fs-lock {
  overflow: hidden !important;
  touch-action: none;
}
'''
    css.write_text(c)
    print("css patched")
print("DONE")
