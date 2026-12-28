import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';
import { useLanguage } from '../i18n';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'full' }> = ({ variant = 'compact' }) => {
  const { t } = useLanguage();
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
        {t('ui.pwa.installApp')}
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
          {t('ui.pwa.installIOS')}
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-sm rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-semibold text-[var(--nx-text)]">
                  {t('ui.pwa.iosTitle')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={t('ui.pwa.closeGuide')}
                  className="rounded-lg p-1.5 text-[var(--nx-text-secondary)] hover:bg-[var(--nx-bg-secondary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm text-[var(--nx-text-secondary)]">
                <li>{t('ui.pwa.iosStep1')}</li>
                <li>{t('ui.pwa.iosStep2')}</li>
                <li>{t('ui.pwa.iosStep3')}</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[var(--nx-emerald)] py-2.5 text-sm font-semibold text-[#080C0A] transition-colors hover:bg-[var(--nx-emerald-hover)]"
              >
                {t('ui.pwa.gotIt')}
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
  const { t } = useLanguage();
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 start-4 z-50 inline-flex items-center gap-2 rounded-lg border border-[var(--nx-warning)] bg-[var(--nx-card)] px-3.5 py-2 text-xs font-medium text-[var(--nx-warning)] shadow-lg md:bottom-4"
    >
      <WifiOff className="h-3.5 w-3.5" />
      {t('ui.pwa.offlineMode')}
    </div>
  );
};
