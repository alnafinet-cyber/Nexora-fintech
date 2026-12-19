import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'full' }> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-xs font-medium text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)] hover:text-[var(--nx-emerald)] whitespace-nowrap shrink-0 ${
          variant === 'full' ? 'w-full px-4 py-2.5' : 'px-3 py-2'
        }`}
      >
        <Download className="h-3.5 w-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-xs font-medium text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)] whitespace-nowrap shrink-0 ${
            variant === 'full' ? 'w-full px-4 py-2.5' : 'px-3 py-2'
          }`}
        >
          <Download className="h-3.5 w-3.5" />
          Install on iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-sm rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-semibold text-[var(--nx-text)]">Install Nexora on iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation instructions"
                  className="rounded-lg p-1.5 text-[var(--nx-text-secondary)] hover:bg-[var(--nx-bg-secondary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm text-[var(--nx-text-secondary)]">
                <li>1. Tap the <strong className="text-[var(--nx-text)]">Share</strong> icon in Safari’s toolbar.</li>
                <li>2. Scroll down and tap <strong className="text-[var(--nx-text)]">Add to Home Screen</strong>.</li>
                <li>3. Tap <strong className="text-[var(--nx-text)]">Add</strong> to launch Nexora like an app.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[var(--nx-emerald)] py-2.5 text-sm font-semibold text-[#080C0A] transition-colors hover:bg-[var(--nx-emerald-hover)]"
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

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 z-50 inline-flex items-center gap-2 rounded-lg border border-[var(--nx-warning)] bg-[var(--nx-card)] px-3.5 py-2 text-xs font-medium text-[var(--nx-warning)] shadow-lg md:bottom-4"
    >
      <WifiOff className="h-3.5 w-3.5" />
      Offline mode — cached workspace available
    </div>
  );
};
