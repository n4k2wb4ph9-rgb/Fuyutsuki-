import React, { useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        aria-label="Install Anikura app"
        className={`inline-flex items-center gap-2 rounded-xl bg-white text-black font-bold transition-transform hover:scale-105 ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-xs'
        }`}
      >
        <Download className="h-4 w-4" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install Anikura on iOS"
          className={`inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 text-white font-semibold transition-colors hover:bg-white/20 ${
            compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-xs'
          }`}
        >
          <Share2 className="h-4 w-4 text-[#0A84FF]" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="liquid-glass-surface w-full max-w-sm rounded-3xl p-6 text-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold">Install on iPhone &amp; iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install guide"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-gray-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-gray-300">
                1. Tap the <strong className="text-white">Share</strong> button in Safari toolbar.<br />
                2. Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-white py-2.5 text-xs font-bold text-black hover:bg-gray-200"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
