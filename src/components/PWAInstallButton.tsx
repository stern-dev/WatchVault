import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'full' }> = ({
  variant = 'full',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'compact'
            ? 'min-h-[40px] flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:brightness-105 transition-all whitespace-nowrap shrink-0'
            : 'w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:brightness-105 shadow-md shadow-amber-500/15 transition-all'
        }
      >
        <Download className="w-4 h-4" />
        Install WatchVault App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'compact'
              ? 'min-h-[40px] flex items-center gap-1.5 rounded-xl glass-input px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0'
              : 'w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl glass-input px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/[0.08] transition-colors'
          }
        >
          <Share className="w-4 h-4 text-amber-400" />
          Install on iPhone / iPad
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4">
            <div className="w-full max-w-sm rounded-2xl glass-panel-elevated p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold font-display text-zinc-100">
                  Add WatchVault to Home Screen
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-zinc-400 hover:text-zinc-100"
                  aria-label="Close install instructions"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-zinc-300 leading-relaxed list-decimal list-inside">
                <li>
                  Tap the <strong className="text-zinc-100">Share</strong> button in Safari.
                </li>
                <li>
                  Scroll down and tap <strong className="text-zinc-100">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-zinc-100">Add</strong> to install WatchVault.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl glass-subtle text-sm font-medium text-zinc-100 hover:bg-white/[0.09] transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
