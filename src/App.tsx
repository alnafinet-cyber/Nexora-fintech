import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Calculator,
  Compass,
  HelpCircle,
  Home,
  Info,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { getCountryByCode } from './data/countries';
import { apiRequest, setAuthToken } from './lib/api';
import {
  ActivityItem,
  AppPage,
  CalculatorRecord,
  SavedInvestment,
  SavedProduct,
  SettingsTab,
  UserProfile,
} from './types';
import { AuthModal } from './components/AuthModal';
import { CalculatePillar } from './components/CalculatePillar';
import { DiscountPillar } from './components/DiscountPillar';
import { InvestmentPillar } from './components/InvestmentPillar';
import { LandingPage } from './components/LandingPage';
import { NexoraWordmark } from './components/NexoraBrand';
import { OrbitalLoader } from './components/OrbitalLoader';
import { ProfilePanel } from './components/ProfilePanel';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { SettingsModal } from './components/SettingsModal';

const MAIN_NAV: Array<{
  id: AppPage;
  label: string;
  mobileLabel: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', mobileLabel: 'Home', title: 'Home', icon: Home },
  { id: 'calculate', label: 'Calculate', mobileLabel: 'Calculate', title: 'Calculate Money', icon: Calculator },
  { id: 'discount', label: 'Discount', mobileLabel: 'Discount', title: 'Find Discounts', icon: Search },
  { id: 'investment', label: 'Investment', mobileLabel: 'Invest', title: 'Investment Ideas', icon: Compass },
];

const DRAWER_SERVICES: Array<{
  id: Extract<AppPage, 'calculate' | 'discount' | 'investment'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'calculate', label: 'Calculate Money', icon: Calculator },
  { id: 'discount', label: 'Find Discounts', icon: Search },
  { id: 'investment', label: 'Investment Ideas', icon: Compass },
];

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('nexora-theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [user, setUser] = useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('register');
  const [booting, setBooting] = useState(true);
  const [activePage, setActivePage] = useState<AppPage>('calculate');

  const [calcHistory, setCalcHistory] = useState<CalculatorRecord[]>([]);
  const [savedProducts, setSavedProducts] = useState<SavedProduct[]>([]);
  const [savedInvestments, setSavedInvestments] = useState<SavedInvestment[]>([]);
  const [, setActivity] = useState<ActivityItem[]>([]);

  const [toolsDrawerOpen, setToolsDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const savedScrollYRef = useRef<number>(0);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('appearance');

  // Sync Tailwind dark class + meta theme-color
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('nexora-theme', theme);
    } catch {
      // ignore storage errors
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#080C0A' : '#F3F6F4');
    }
  }, [theme]);

  // Brief orbital boot transition
  useEffect(() => {
    const timer = window.setTimeout(() => setBooting(false), 700);
    return () => window.clearTimeout(timer);
  }, []);

  const loadUserWorkspaceData = async () => {
    try {
      const data = await apiRequest<{
        calculatorHistory: CalculatorRecord[];
        savedProducts: SavedProduct[];
        savedInvestments: SavedInvestment[];
        activity: ActivityItem[];
      }>('/api/user/data');
      setCalcHistory(data.calculatorHistory || []);
      setSavedProducts(data.savedProducts || []);
      setSavedInvestments(data.savedInvestments || []);
      setActivity(data.activity || []);
    } catch {
      // non-fatal during boot
    }
  };

  // Close Tools drawer with Escape
  useEffect(() => {
    if (!toolsDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setToolsDrawerOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [toolsDrawerOpen]);

  const navigateTo = useCallback((page: AppPage) => {
    setProfileOpen(false);
    if (page === 'tools') {
      setToolsDrawerOpen(true);
      return;
    }
    setToolsDrawerOpen(false);
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openProfile = useCallback(() => {
    savedScrollYRef.current = window.scrollY;
    setToolsDrawerOpen(false);
    setSettingsOpen(false);
    setProfileOpen(true);
  }, []);

  const closeProfile = useCallback(() => {
    setProfileOpen(false);
    const targetY = savedScrollYRef.current;
    requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: 'auto' });
    });
  }, []);

  const handleAuthenticated = async (token: string, nextUser: UserProfile) => {
    setAuthToken(token);
    setUser(nextUser);
    setTheme(nextUser.theme || theme);
    setAuthModalOpen(false);
    setActivePage('calculate');
    window.scrollTo({ top: 0, behavior: 'auto' });
    await loadUserWorkspaceData();
  };

  const handleLogout = async () => {
    setToolsDrawerOpen(false);
    setProfileOpen(false);
    setSettingsOpen(false);
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // clear client session regardless
    }
    setAuthToken(null);
    setUser(null);
    setCalcHistory([]);
    setSavedProducts([]);
    setSavedInvestments([]);
    setActivity([]);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleThemeChange = async (next: 'dark' | 'light') => {
    setTheme(next);
    if (user) {
      try {
        const res = await apiRequest<{ user: UserProfile }>('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({ theme: next }),
        });
        setUser(res.user);
      } catch {
        // keep local theme active
      }
    }
  };

  const openSettings = useCallback((tab: SettingsTab) => {
    setToolsDrawerOpen(false);
    setProfileOpen(false);
    setSettingsTab(tab);
    setSettingsOpen(true);
  }, []);

  if (booting) {
    return <OrbitalLoader fullScreen label="Initializing Nexora FinFlow…" />;
  }

  // Public landing experience before login/registration
  if (!user) {
    return (
      <>
        <LandingPage
          onOpenAuth={(mode) => {
            setAuthModalMode(mode);
            setAuthModalOpen(true);
          }}
          theme={theme}
          onToggleTheme={() => handleThemeChange(theme === 'dark' ? 'light' : 'dark')}
        />
        <AuthModal
          open={authModalOpen}
          initialMode={authModalMode}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={handleAuthenticated}
        />
        <OfflineIndicator />
      </>
    );
  }

  const countryInfo = getCountryByCode(user.countryCode);
  const currentNav = MAIN_NAV.find((p) => p.id === activePage) || MAIN_NAV[1];
  const initials = user.fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-h-screen bg-[var(--nx-bg)] text-[var(--nx-text)]">
      {/* Desktop Sidebar — Home, Tools, and the 3 core services */}
      <aside className="hidden md:flex md:w-[236px] md:shrink-0 md:flex-col md:border-r md:border-[var(--nx-border)] md:bg-[var(--nx-bg-secondary)]">
        <div className="flex h-16 items-center border-b border-[var(--nx-border)] px-5">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            aria-label="Go to Nexora Home"
            className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-emerald)]"
          >
            <NexoraWordmark compact />
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-1 p-3">
          {MAIN_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => navigateTo(item.id)}
                className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)] font-semibold'
                    : 'text-[var(--nx-text-secondary)] hover:bg-[var(--nx-card)] hover:text-[var(--nx-text)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-[var(--nx-border)] p-4">
          <PWAInstallButton variant="full" />
          <div className="text-xs text-[var(--nx-text-muted)]">
            <p className="truncate font-medium text-[var(--nx-text-secondary)]">
              {countryInfo.flag} {countryInfo.name}
            </p>
            <p className="mt-0.5 font-mono-num">Currency: {user.currencyCode}</p>
          </div>
        </div>
      </aside>

      {/* Main workspace column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-[var(--nx-border)] bg-[var(--nx-bg)]/95 pl-3 pr-2 backdrop-blur-sm sm:gap-4 sm:pl-6 sm:pr-4 lg:pl-8 lg:pr-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => navigateTo('home')}
              aria-label="Go to Nexora Home"
              className="min-w-0 shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-emerald)] md:hidden"
            >
              <NexoraWordmark compact />
            </button>
            <div className="hidden min-w-0 items-center gap-2 text-sm md:flex">
              <span className="text-[var(--nx-text-muted)]">Nexora</span>
              <span className="text-[var(--nx-text-muted)]" aria-hidden="true">/</span>
              <h1 className="truncate font-semibold text-[var(--nx-text)]">{currentNav.title}</h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => handleThemeChange(theme === 'dark' ? 'light' : 'dark')}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] text-[var(--nx-text-secondary)] transition-colors hover:border-[var(--nx-emerald)] hover:text-[var(--nx-text)]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Direct Profile Button — opens personal-information-only Profile Panel */}
            <button
              type="button"
              aria-label="Open Profile"
              onClick={openProfile}
              className="flex h-10 items-center gap-2 rounded-full border border-[var(--nx-border)] bg-[var(--nx-card)] p-0.5 sm:pr-3 text-left transition-colors hover:border-[var(--nx-emerald)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-emerald)]"
            >
              {user.avatarDataUrl ? (
                <img
                  src={user.avatarDataUrl}
                  alt={user.fullName}
                  className="h-8 w-8 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--nx-emerald-soft)] text-xs font-bold text-[var(--nx-emerald)]">
                  {initials}
                </span>
              )}
              <span className="hidden max-w-[110px] truncate text-xs font-semibold text-[var(--nx-text)] sm:block">
                Profile
              </span>
            </button>

            {/* Minimal three-line menu icon at the extreme right — NO text, NO logo */}
            <button
              type="button"
              aria-label="Open menu"
              aria-expanded={toolsDrawerOpen}
              aria-controls="nexora-tools-drawer"
              onClick={() => setToolsDrawerOpen(true)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--nx-text)] transition-colors hover:bg-[var(--nx-card)] hover:text-[var(--nx-emerald)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-emerald)]"
            >
              <Menu className="h-5 w-5" strokeWidth={2} />
            </button>
          </div>
        </header>

        {/* Active viewport — kept mounted behind ProfilePanel so scroll position is preserved */}
        <main className="min-w-0 flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {activePage === 'home' ? (
                <LandingPage
                  isAuthenticated
                  embedded
                  theme={theme}
                  onToggleTheme={() => handleThemeChange(theme === 'dark' ? 'light' : 'dark')}
                  onNavigate={navigateTo}
                />
              ) : (
                <div className="mx-auto w-full max-w-6xl px-4 py-6 pb-24 sm:px-6 md:pb-10 lg:px-8">
                  <div className="mb-5 md:hidden">
                    <h1 className="text-xl font-bold tracking-tight text-[var(--nx-text)]">
                      {currentNav.title}
                    </h1>
                  </div>

                  {activePage === 'calculate' && (
                    <CalculatePillar
                      defaultCurrency={user.currencyCode}
                      history={calcHistory}
                      onHistoryChange={setCalcHistory}
                      onOpenProfile={openProfile}
                    />
                  )}
                  {activePage === 'discount' && (
                    <DiscountPillar
                      countryCode={user.countryCode}
                      currencyCode={user.currencyCode}
                      savedProducts={savedProducts}
                      onSavedProductsChange={setSavedProducts}
                      onOpenProfile={openProfile}
                    />
                  )}
                  {activePage === 'investment' && (
                    <InvestmentPillar
                      countryCode={user.countryCode}
                      currencyCode={user.currencyCode}
                      savedInvestments={savedInvestments}
                      onSavedInvestmentsChange={setSavedInvestments}
                      onOpenProfile={openProfile}
                    />
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Bottom Navigation — 4 compact touch targets, zero horizontal overflow */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4 border-t border-[var(--nx-border)] bg-[var(--nx-card)]/95 px-1 pt-1.5 pb-safe backdrop-blur-sm md:hidden"
      >
        {MAIN_NAV.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => navigateTo(item.id)}
              className={`flex min-h-[46px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-semibold transition-colors ${
                isActive ? 'text-[var(--nx-emerald)]' : 'text-[var(--nx-text-secondary)]'
              }`}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span className="truncate">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Slide-over Navigation Drawer opened from the far-right three-line icon */}
      <AnimatePresence>
        {toolsDrawerOpen && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setToolsDrawerOpen(false)}
              className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
              aria-hidden="true"
            />
            <motion.aside
              id="nexora-tools-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex h-full w-full max-w-[320px] flex-col border-l border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] shadow-2xl"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--nx-border)] px-5">
                <span className="text-sm font-semibold text-[var(--nx-text)]">Menu</span>
                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setToolsDrawerOpen(false)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)] hover:text-[var(--nx-emerald)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-3 py-4 pb-safe">
                <p className="px-3 pb-2 text-xs font-medium text-[var(--nx-text-muted)]">
                  Services
                </p>
                <div className="space-y-1">
                  {DRAWER_SERVICES.map((item) => {
                    const Icon = item.icon;
                    const isActive = activePage === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateTo(item.id)}
                        className={`flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-left text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)] font-semibold'
                            : 'text-[var(--nx-text)] hover:bg-[var(--nx-card)]'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0 text-[var(--nx-emerald)]" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="my-4 border-t border-[var(--nx-border-subtle)]" />

                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => openSettings('help')}
                    className="flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-left text-sm font-medium text-[var(--nx-text)] transition-colors hover:bg-[var(--nx-card)]"
                  >
                    <HelpCircle className="h-4 w-4 shrink-0 text-[var(--nx-text-secondary)]" />
                    <span>Help</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openSettings('appearance')}
                    className="flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-left text-sm font-medium text-[var(--nx-text)] transition-colors hover:bg-[var(--nx-card)]"
                  >
                    <Settings className="h-4 w-4 shrink-0 text-[var(--nx-text-secondary)]" />
                    <span>Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openSettings('about')}
                    className="flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-left text-sm font-medium text-[var(--nx-text)] transition-colors hover:bg-[var(--nx-card)]"
                  >
                    <Info className="h-4 w-4 shrink-0 text-[var(--nx-text-secondary)]" />
                    <span>About Nexora</span>
                  </button>
                </div>
              </div>

              <div className="shrink-0 border-t border-[var(--nx-border)] p-3 pb-safe">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] text-sm font-semibold text-[var(--nx-error)] transition-colors hover:bg-[var(--nx-error-soft)]"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Log Out</span>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Personal-info-only Profile Panel */}
      <ProfilePanel
        open={profileOpen}
        user={user}
        onClose={closeProfile}
        onUserUpdated={(updated) => setUser(updated)}
      />

      {/* General Settings / Help / About / Legal */}
      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        user={user}
        theme={theme}
        onClose={() => setSettingsOpen(false)}
        onUserUpdated={(updated) => setUser(updated)}
        onThemeChange={handleThemeChange}
      />

      <OfflineIndicator />
    </div>
  );
}
