import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart2,
  Globe,
  GraduationCap,
  HelpCircle,
  Home,
  Info,
  LogOut,
  Menu,
  MessageSquareHeart,
  Moon,
  Power,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { getCountryByCode } from './data/countries';
import { FullAppTranslator, LanguageProvider, useLanguage } from './i18n';
import { apiRequest, setAuthToken, setUserLocaleHeaders } from './lib/api';
import { auth, isFirestoreOfflineError, testFirestoreConnection } from './lib/firebase';
import {
  getFirestoreUserProfile,
  loadFirestoreWorkspace,
  updateFirestoreUserProfile,
} from './lib/firestore';
import {
  AppInfoModalType,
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
import { LanguageSelectorModal, LanguageToast } from './components/LanguageSelector';
import { LearnView } from './components/LearnView';
import { NexoraLogoMark, NexoraWordmark } from './components/NexoraBrand';
import { NexoraMobileHome } from './components/NexoraMobileHome';
import { OrbitalLoader } from './components/OrbitalLoader';
import { ProfilePanel } from './components/ProfilePanel';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { AppInfoModals } from './components/AppInfoModals';
import { SettingsModal } from './components/SettingsModal';
import { ToolsHub } from './components/ToolsHub';
import { NexoraAIPage } from './components/ai/NexoraAIPage';
import { FloatingNexoraAI } from './components/ai/FloatingNexoraAI';
import {
  InvestmentCalculatorEmblem,
  MoneyCalculatedEmblem,
  ShoppingCalculatorEmblem,
} from './components/icons/OptionEmblems';

const DESKTOP_NAV: Array<{
  id: AppPage;
  labelKey: string;
  titleKey: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', labelKey: 'nav.home', titleKey: 'nav.home', icon: Home },
  { id: 'tools', labelKey: 'nav.tools', titleKey: 'nav.tools', icon: BarChart2 },
  { id: 'calculate', labelKey: 'nav.calculate', titleKey: 'nav.calculateFull', icon: MoneyCalculatedEmblem },
  { id: 'discount', labelKey: 'nav.deals', titleKey: 'nav.dealsFull', icon: ShoppingCalculatorEmblem },
  { id: 'investment', labelKey: 'nav.investment', titleKey: 'nav.investmentFull', icon: InvestmentCalculatorEmblem },
  { id: 'ai', labelKey: 'nav.ai', titleKey: 'nav.ai', icon: Sparkles },
  { id: 'learn', labelKey: 'nav.learn', titleKey: 'nav.learnFull', icon: GraduationCap },
];

const DRAWER_SERVICES: Array<{
  id: Extract<AppPage, 'calculate' | 'discount' | 'investment' | 'learn' | 'ai'>;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'ai', labelKey: 'nav.aiFull', icon: Sparkles },
  { id: 'calculate', labelKey: 'nav.calculateFull', icon: MoneyCalculatedEmblem },
  { id: 'discount', labelKey: 'nav.dealsFull', icon: ShoppingCalculatorEmblem },
  { id: 'investment', labelKey: 'nav.investmentFull', icon: InvestmentCalculatorEmblem },
  { id: 'learn', labelKey: 'nav.learnFull', icon: GraduationCap },
];

function pageFromPathname(pathname: string): AppPage {
  if (pathname === '/calculate') return 'calculate';
  if (pathname === '/deals' || pathname === '/discounts') return 'discount';
  if (pathname === '/invest') return 'investment';
  if (pathname === '/ai') return 'ai';
  if (pathname === '/tools') return 'tools';
  if (pathname === '/learn') return 'learn';
  return 'home';
}

function pathnameForPage(page: AppPage): string {
  if (page === 'home') return '/';
  if (page === 'tools') return '/tools';
  if (page === 'learn') return '/learn';
  if (page === 'ai') return '/ai';
  if (page === 'discount') return window.location.pathname === '/deals' ? '/deals' : '/discounts';
  if (page === 'investment') return '/invest';
  return '/calculate';
}

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authProvider, setAuthProvider] = useState<'firebase' | 'legacy'>('legacy');
  return (
    <LanguageProvider user={user} isFirebaseUser={authProvider === 'firebase'}>
      <AppShell
        user={user}
        setUser={setUser}
        authProvider={authProvider}
        setAuthProvider={setAuthProvider}
      />
    </LanguageProvider>
  );
}

function AppShell({
  user,
  setUser,
  authProvider,
  setAuthProvider,
}: {
  user: UserProfile | null;
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  authProvider: 'firebase' | 'legacy';
  setAuthProvider: React.Dispatch<React.SetStateAction<'firebase' | 'legacy'>>;
}) {
  const { t, languageInfo, isRtl, openLanguageSelector } = useLanguage();
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('nexora-theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('register');
  const [booting, setBooting] = useState(true);
  const [activePage, setActivePage] = useState<AppPage>(() =>
    typeof window !== 'undefined' ? pageFromPathname(window.location.pathname) : 'calculate'
  );

  const [calcHistory, setCalcHistory] = useState<CalculatorRecord[]>([]);
  const [savedProducts, setSavedProducts] = useState<SavedProduct[]>([]);
  const [savedInvestments, setSavedInvestments] = useState<SavedInvestment[]>([]);
  const loadedUidRef = useRef<string | null>(null);

  const [toolsDrawerOpen, setToolsDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const savedScrollYRef = useRef<number>(0);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('core-options');
  const [activeInfoModal, setActiveInfoModal] = useState<AppInfoModalType | null>(null);
  const [appExited, setAppExited] = useState(false);
  const [investInitialView, setInvestInitialView] = useState<
    'planner' | 'calculator' | 'market' | 'assistant' | 'saved'
  >('planner');

  // Sync Tailwind dark class + data-theme attribute + meta theme-color
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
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
      metaTheme.setAttribute('content', theme === 'dark' ? '#05080F' : '#EFF4F8');
    }
  }, [theme]);

  // Startup Firestore connection check + restore Firebase Auth session cleanly
  useEffect(() => {
    void testFirestoreConnection();
    let retryTimer: number | null = null;

    const hydrateFirebaseUser = async (fbUser: NonNullable<typeof auth.currentUser>, allowOfflineFallback: boolean) => {
      try {
        const token = await fbUser.getIdToken();
        const profile = await getFirestoreUserProfile(fbUser.uid, fbUser.email || '');
        if (profile) {
          if (fbUser.photoURL) profile.avatarDataUrl = fbUser.photoURL;
          setAuthToken(token);
          setUserLocaleHeaders(profile.countryCode, profile.currencyCode);
          setAuthProvider('firebase');
          setUser(profile);
          try {
            const ws = await loadFirestoreWorkspace(fbUser.uid);
            setCalcHistory(ws.calculatorHistory);
            setSavedProducts(ws.savedProducts);
            setSavedInvestments(ws.savedInvestments);
          } catch (wsErr) {
            if (!isFirestoreOfflineError(wsErr)) {
              throw wsErr;
            }
          }
          return true;
        }
        return false;
      } catch (err) {
        if (isFirestoreOfflineError(err) && allowOfflineFallback) {
          const token = await fbUser.getIdToken().catch(() => '');
          if (token) setAuthToken(token);
          const nowIso = new Date().toISOString();
          setAuthProvider('firebase');
          setUser((prev) =>
            prev && prev.id === fbUser.uid
              ? prev
              : {
                  id: fbUser.uid,
                  email: fbUser.email || '',
                  fullName:
                    fbUser.displayName || (fbUser.email || 'Nexora User').split('@')[0],
                  countryCode: 'US',
                  currencyCode: 'USD',
                  gender: '',
                  profession: '',
                  avatarDataUrl: fbUser.photoURL || null,
                  emailVerified: fbUser.emailVerified,
                  theme,
                  notifications: {
                    accountAlerts: true,
                    productPriceAlerts: true,
                    investmentUpdates: true,
                    calculatorSummaries: false,
                    pushEnabled: false,
                    marketUpdates: true,
                  },
                  createdAt: nowIso,
                  updatedAt: nowIso,
                }
          );
          if (retryTimer !== null) window.clearTimeout(retryTimer);
          retryTimer = window.setTimeout(() => {
            if (auth.currentUser && auth.currentUser.uid === fbUser.uid) {
              void hydrateFirebaseUser(auth.currentUser, false);
            }
          }, 5000);
          return true;
        }
        loadedUidRef.current = null;
        return false;
      }
    };

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && loadedUidRef.current !== fbUser.uid) {
        loadedUidRef.current = fbUser.uid;
        await hydrateFirebaseUser(fbUser, true);
      } else if (!fbUser && !loadedUidRef.current) {
        // Restore durable HttpOnly cookie session for legacy accounts silently
        try {
          const res = await apiRequest<{ user?: UserProfile }>('/api/auth/me');
          if (res?.user?.id) {
            loadedUidRef.current = res.user.id;
            setAuthProvider('legacy');
            setUser(res.user);
            setUserLocaleHeaders(res.user.countryCode, res.user.currencyCode);
            void loadUserWorkspaceData('legacy', res.user.id);
          }
        } catch {
          // Signed out — keep guest experience clean
        }
      }
      setBooting(false);
    });

    const handleOnline = () => {
      if (auth.currentUser) {
        void hydrateFirebaseUser(auth.currentUser, false);
      }
    };
    window.addEventListener('online', handleOnline);
    const fallbackTimer = window.setTimeout(() => setBooting(false), 900);
    return () => {
      unsub();
      window.removeEventListener('online', handleOnline);
      window.clearTimeout(fallbackTimer);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, []);

  // Keep API locale headers aligned with active user profile
  useEffect(() => {
    if (user) {
      setUserLocaleHeaders(user.countryCode, user.currencyCode);
    }
  }, [user]);

  const loadUserWorkspaceData = async (provider: 'firebase' | 'legacy', uid?: string) => {
    try {
      if (provider === 'firebase' && uid) {
        const ws = await loadFirestoreWorkspace(uid);
        setCalcHistory(ws.calculatorHistory);
        setSavedProducts(ws.savedProducts);
        setSavedInvestments(ws.savedInvestments);
        return;
      }
      const data = await apiRequest<{
        calculatorHistory: CalculatorRecord[];
        savedProducts: SavedProduct[];
        savedInvestments: SavedInvestment[];
      }>('/api/user/data');
      setCalcHistory(data.calculatorHistory || []);
      setSavedProducts(data.savedProducts || []);
      setSavedInvestments(data.savedInvestments || []);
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

  // Keep activePage synchronized with browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      setActivePage(pageFromPathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = useCallback((page: AppPage) => {
    setProfileOpen(false);
    setToolsDrawerOpen(false);
    if (page === 'investment') {
      setInvestInitialView('planner');
    }
    setActivePage(page);
    const nextPath = pathnameForPage(page);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openDealsSearch = useCallback((query: string) => {
    setProfileOpen(false);
    setToolsDrawerOpen(false);
    setActivePage('discount');
    const url = `/deals?q=${encodeURIComponent(query)}`;
    window.history.pushState({}, '', url);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openMarketNews = useCallback(() => {
    setProfileOpen(false);
    setToolsDrawerOpen(false);
    setInvestInitialView('market');
    setActivePage('investment');
    const nextPath = pathnameForPage('investment');
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openAssistant = useCallback(() => {
    setProfileOpen(false);
    setToolsDrawerOpen(false);
    setActivePage('ai');
    if (window.location.pathname !== '/ai') {
      window.history.pushState({}, '', '/ai');
    }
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

  const handleAuthenticated = async (
    token: string,
    nextUser: UserProfile,
    provider: 'firebase' | 'legacy' = 'legacy'
  ) => {
    loadedUidRef.current = nextUser.id;
    setAuthToken(token);
    setUserLocaleHeaders(nextUser.countryCode, nextUser.currencyCode);
    setAuthProvider(provider);
    setUser(nextUser);
    setTheme(nextUser.theme || theme);
    setAuthModalOpen(false);
    const nextPage = window.location.pathname === '/' ? 'calculate' : pageFromPathname(window.location.pathname);
    setActivePage(nextPage);
    const nextPath = pathnameForPage(nextPage);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    await loadUserWorkspaceData(provider, nextUser.id);
  };

  const handleLogout = async () => {
    setToolsDrawerOpen(false);
    setProfileOpen(false);
    setSettingsOpen(false);
    try {
      if (authProvider === 'firebase') {
        await signOut(auth);
      } else {
        await apiRequest('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // clear client session regardless
    }
    loadedUidRef.current = null;
    setAuthToken(null);
    setUser(null);
    setAuthProvider('legacy');
    setCalcHistory([]);
    setSavedProducts([]);
    setSavedInvestments([]);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleThemeChange = async (next: 'dark' | 'light') => {
    setTheme(next);
    if (user) {
      try {
        if (authProvider === 'firebase') {
          await updateFirestoreUserProfile(user.id, { theme: next });
          setUser({ ...user, theme: next });
        } else {
          const res = await apiRequest<{ user: UserProfile }>('/api/profile', {
            method: 'PATCH',
            body: JSON.stringify({ theme: next }),
          });
          setUser(res.user);
        }
      } catch {
        // keep local theme active
      }
    }
  };

  const openSettings = useCallback((tab: SettingsTab) => {
    setToolsDrawerOpen(false);
    setProfileOpen(false);
    setActiveInfoModal(null);
    setSettingsTab(tab);
    setSettingsOpen(true);
  }, []);

  const openInfoModal = useCallback((modal: AppInfoModalType) => {
    setToolsDrawerOpen(false);
    setProfileOpen(false);
    setSettingsOpen(false);
    setActiveInfoModal(modal);
  }, []);

  const handleConfirmExit = useCallback(() => {
    setActiveInfoModal(null);
    setToolsDrawerOpen(false);
    setSettingsOpen(false);
    setProfileOpen(false);
    setAppExited(true);
  }, []);

  const openAuth = useCallback((mode: 'login' | 'register') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  if (booting) {
    return <OrbitalLoader fullScreen label={t('nav.initializing')} />;
  }

  if (appExited) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--nx-bg)] px-6 text-center text-[var(--nx-text)]">
        <div className="w-full max-w-sm space-y-5 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-8 shadow-xl">
          <div className="mx-auto flex justify-center">
            <NexoraLogoMark size={54} />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[var(--nx-text)]">Nexora fin-calculator Closed</h1>
            <p className="mt-1.5 text-sm text-[var(--nx-text-secondary)]">
              {user
                ? 'You exited the app. Your account remains signed in.'
                : 'You exited the app.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAppExited(false)}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[var(--nx-emerald)] px-5 text-sm font-bold text-[#051810] transition-colors hover:bg-[var(--nx-emerald-hover)]"
          >
            Reopen Nexora
          </button>
        </div>
      </div>
    );
  }

  const countryInfo = getCountryByCode(user?.countryCode || 'US');
  const currentNav = DESKTOP_NAV.find((p) => p.id === activePage) || DESKTOP_NAV[0];
  const initials = (user?.fullName || 'NX')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const isHome = activePage === 'home';

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-[var(--nx-bg)] text-[var(--nx-text)]">
      {/* Desktop Sidebar — Home, Tools, and the 3 core services */}
      <aside className="hidden md:flex md:w-[236px] md:shrink-0 md:flex-col md:border-e md:border-[var(--nx-border)] md:bg-[var(--nx-bg-secondary)]">
        <div className="flex h-16 items-center border-b border-[var(--nx-border)] px-5">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            aria-label={t('nav.home')}
            className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-emerald)]"
          >
            <NexoraWordmark compact />
          </button>
        </div>

        <nav aria-label={t('nav.mainNav')} className="flex-1 space-y-1 p-3">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => navigateTo(item.id)}
                className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 text-start ${
                  isActive
                    ? 'bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)] font-semibold'
                    : 'text-[var(--nx-text-secondary)] hover:bg-[var(--nx-card)] hover:text-[var(--nx-text)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{t(item.labelKey)}</span>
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
            <p className="mt-0.5 font-mono-num">
              {t('common.currency')}: {user?.currencyCode || 'USD'}
            </p>
          </div>
        </div>
      </aside>

      {/* Main workspace column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (hidden on mobile when on Home so the reference mobile header renders cleanly) */}
        <header
          className={`sticky top-0 z-30 h-16 items-center justify-between gap-2 border-b ps-3 pe-2 backdrop-blur-sm transition-colors duration-300 sm:gap-4 sm:ps-6 sm:pe-4 lg:ps-8 lg:pe-6 ${
            activePage === 'discount'
              ? 'border-[#CBDDF2] bg-[#F1F6FC]/95 dark:border-[#1E3A5F]/65 dark:bg-[#040A16]/95'
              : activePage === 'investment'
                ? 'border-[#EDE1C8] bg-[#FBF8F1]/95 dark:border-[#3A2B14]/80 dark:bg-[#0C0906]/95'
                : activePage === 'calculate'
                  ? 'border-[#C8E4DA] bg-[#F2F8F6]/95 dark:border-[#1E4439]/70 dark:bg-[#051011]/95'
                  : activePage === 'home'
                    ? 'border-[#D5E0EC] bg-[#F3F6FA]/95 dark:border-[#223348]/70 dark:bg-[#05080F]/95'
                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)]/95'
          } ${isHome ? 'hidden md:flex' : 'flex'}`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => navigateTo('home')}
              aria-label={t('nav.home')}
              className="min-w-0 shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-emerald)] md:hidden"
            >
              <NexoraWordmark compact />
            </button>
            <div className="hidden min-w-0 items-center gap-2 text-sm md:flex">
              <span className="text-[var(--nx-text-muted)]">{t('common.brand')}</span>
              <span className="text-[var(--nx-text-muted)]" aria-hidden="true">/</span>
              <span className="truncate font-semibold text-[var(--nx-text)]">
                {t(currentNav.titleKey)}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {user ? (
              <button
                type="button"
                aria-label={t('nav.profile')}
                onClick={openProfile}
                className="flex h-10 items-center gap-2 rounded-full border border-[var(--nx-border)] bg-[var(--nx-card)] p-0.5 sm:pe-3 text-start transition-colors hover:border-[var(--nx-emerald)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-emerald)]"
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
                  {t('nav.profile')}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="inline-flex h-10 items-center rounded-full bg-[#34E89E] px-4 text-xs font-bold text-[#041810] transition-colors hover:bg-[#29D48E]"
              >
                {t('common.signIn')}
              </button>
            )}

            <button
              type="button"
              aria-label={t('nav.openMenu')}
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
        <main
          className={`min-w-0 flex-1 transition-colors duration-300 ${
            activePage === 'discount'
              ? 'bg-[#F1F6FC] dark:bg-[#040A16]'
              : activePage === 'investment'
                ? 'bg-[#FBF8F1] dark:bg-[#0C0906]'
                : activePage === 'calculate'
                  ? 'bg-[#F2F8F6] dark:bg-[#051011]'
                  : activePage === 'home'
                    ? 'bg-[#F3F6FA] dark:bg-[#05080F]'
                    : 'bg-[var(--nx-bg)]'
          }`}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {activePage === 'home' ? (
                <NexoraMobileHome
                  user={user}
                  calcHistory={calcHistory}
                  savedProducts={savedProducts}
                  savedInvestments={savedInvestments}
                  onNavigate={navigateTo}
                  onOpenDealsSearch={openDealsSearch}
                  onOpenMarketNews={openMarketNews}
                  onOpenAssistant={openAssistant}
                  onOpenProfile={openProfile}
                  onOpenAuth={openAuth}
                  onOpenSettings={openSettings}
                  onOpenMenu={() => setToolsDrawerOpen(true)}
                />
              ) : (
                <div className="mx-auto w-full max-w-6xl px-4 py-6 pb-24 sm:px-6 md:pb-10 lg:px-8">
                  {activePage === 'tools' && (
                    <ToolsHub
                      onNavigate={navigateTo}
                      onOpenSettings={openSettings}
                      onOpenInfoModal={openInfoModal}
                      onLogout={user ? handleLogout : () => openAuth('login')}
                    />
                  )}
                  {activePage === 'learn' && <LearnView onNavigate={navigateTo} />}
                  {activePage === 'calculate' && (
                    <CalculatePillar
                      defaultCurrency={user?.currencyCode || 'USD'}
                      history={calcHistory}
                      onHistoryChange={setCalcHistory}
                      onOpenProfile={user ? openProfile : () => openAuth('login')}
                    />
                  )}
                  {activePage === 'discount' && (
                    <DiscountPillar
                      userId={user?.id}
                      userEmail={user?.email}
                      emailVerified={user?.emailVerified}
                      isFirebaseUser={authProvider === 'firebase'}
                      countryCode={user?.countryCode || 'US'}
                      currencyCode={user?.currencyCode || 'USD'}
                      savedProducts={savedProducts}
                      onSavedProductsChange={setSavedProducts}
                      onOpenProfile={user ? openProfile : () => openAuth('login')}
                    />
                  )}
                  {activePage === 'investment' && (
                    <InvestmentPillar
                      userId={user?.id}
                      isFirebaseUser={authProvider === 'firebase'}
                      countryCode={user?.countryCode || 'US'}
                      currencyCode={user?.currencyCode || 'USD'}
                      savedInvestments={savedInvestments}
                      onSavedInvestmentsChange={setSavedInvestments}
                      onOpenProfile={user ? openProfile : () => openAuth('login')}
                      onOpenAI={() => navigateTo('ai')}
                      initialView={investInitialView}
                    />
                  )}
                  {activePage === 'ai' && (
                    <NexoraAIPage
                      user={user}
                      isFirebaseUser={authProvider === 'firebase'}
                      onOpenAuth={openAuth}
                    />
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Bottom Navigation — 3 clean tabs (Settings lives in the 3-line menu drawer) */}
      <nav
        aria-label={t('nav.mobileNav')}
        className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-3 rounded-t-[24px] border-t border-[var(--nx-border)] bg-[var(--nx-bg-secondary)]/95 px-2 pt-1 pb-safe shadow-[0_-12px_36px_rgba(0,0,0,0.55)] backdrop-blur-md md:hidden"
      >
        {(
          [
            { id: 'home', label: t('nav.home'), icon: Home, active: activePage === 'home', onClick: () => navigateTo('home') },
            {
              id: 'tools',
              label: t('nav.tools'),
              icon: BarChart2,
              active:
                activePage === 'tools' ||
                activePage === 'calculate' ||
                activePage === 'discount' ||
                activePage === 'investment',
              onClick: () => navigateTo('tools'),
            },
            { id: 'learn', label: t('nav.learn'), icon: GraduationCap, active: activePage === 'learn', onClick: () => navigateTo('learn') },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={item.active ? 'page' : undefined}
              onClick={item.onClick}
              className={`relative flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-semibold transition-colors ${
                item.active
                  ? 'text-[#008A59] dark:text-[#3BF0A6]'
                  : 'text-[#5A6E63] hover:text-[#0C1510] dark:text-[#8FA299] dark:hover:text-[#D1DFD8]'
              }`}
            >
              {item.active && (
                <>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-1 h-[3px] w-12 rounded-full bg-[#3BF0A6] shadow-[0_0_14px_rgba(59,240,166,0.95)]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-1 bottom-0 top-0 rounded-2xl"
                    style={{
                      background:
                        'radial-gradient(ellipse 80% 70% at 50% 35%, rgba(59,240,166,0.22) 0%, transparent 72%)',
                    }}
                  />
                </>
              )}
              <Icon className="relative z-10 h-[21px] w-[21px] shrink-0" />
              <span className="relative z-10 truncate">{item.label}</span>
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
              aria-label={t('nav.menu')}
              initial={{ x: isRtl ? '-100%' : '100%' }}
              animate={{ x: 0 }}
              exit={{ x: isRtl ? '-100%' : '100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex h-full w-full max-w-[320px] flex-col border-s border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] shadow-2xl"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--nx-border)] px-5">
                <span className="text-sm font-semibold text-[var(--nx-text)]">{t('nav.menu')}</span>
                <button
                  type="button"
                  aria-label={t('nav.closeMenu')}
                  onClick={() => setToolsDrawerOpen(false)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)] hover:text-[var(--nx-emerald)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-3 py-4 pb-safe">
                {/* Prominent quick Language Selector row */}
                <button
                  type="button"
                  onClick={() => {
                    setToolsDrawerOpen(false);
                    openLanguageSelector();
                  }}
                  className="mb-4 flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] px-3.5 text-start transition-colors hover:border-[var(--nx-emerald)]"
                >
                  <span className="flex items-center gap-2.5 text-sm font-medium text-[var(--nx-text)]">
                    <Globe className="h-4 w-4 shrink-0 text-[var(--nx-emerald)]" />
                    <span>{t('common.language')}</span>
                  </span>
                  <span
                    translate="no"
                    data-no-translate="true"
                    className="inline-flex items-center gap-1.5 rounded-md bg-[var(--nx-emerald-soft)] px-2 py-1 text-xs font-semibold text-[var(--nx-emerald)]"
                  >
                    <span aria-hidden="true">{languageInfo.flag}</span>
                    <span>{languageInfo.nativeName}</span>
                  </span>
                </button>

                {/* Dark / Light Mode toggle row */}
                <button
                  type="button"
                  onClick={() => handleThemeChange(theme === 'dark' ? 'light' : 'dark')}
                  aria-label={theme === 'dark' ? t('nav.switchToLight') : t('nav.switchToDark')}
                  className="mb-4 flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] px-3.5 text-start transition-colors hover:border-[var(--nx-emerald)]"
                >
                  <span className="flex items-center gap-2.5 text-sm font-medium text-[var(--nx-text)]">
                    {theme === 'dark' ? (
                      <Moon className="h-4 w-4 shrink-0 text-[var(--nx-emerald)]" />
                    ) : (
                      <Sun className="h-4 w-4 shrink-0 text-[var(--nx-emerald)]" />
                    )}
                    <span>{theme === 'dark' ? t('nav.switchToLight') : t('nav.switchToDark')}</span>
                  </span>
                  <span className="inline-flex items-center rounded-md bg-[var(--nx-emerald-soft)] px-2 py-1 text-xs font-semibold text-[var(--nx-emerald)]">
                    {theme === 'dark' ? 'Dark' : 'Light'}
                  </span>
                </button>

                <p className="px-3 pb-2 text-xs font-medium text-[var(--nx-text-muted)]">
                  {t('nav.services')}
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
                        className={`flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-start text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)] font-semibold'
                            : 'text-[var(--nx-text)] hover:bg-[var(--nx-card)]'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0 text-[var(--nx-emerald)]" />
                        <span>{t(item.labelKey)}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="my-4 border-t border-[var(--nx-border-subtle)]" />

                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => openSettings('core-options')}
                    className="flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-start text-sm font-medium text-[var(--nx-text)] transition-colors hover:bg-[var(--nx-card)]"
                  >
                    <Settings className="h-4 w-4 shrink-0 text-[var(--nx-text-secondary)]" />
                    <span>{t('nav.settings')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openInfoModal('help')}
                    className="flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-start text-sm font-medium text-[var(--nx-text)] transition-colors hover:bg-[var(--nx-card)]"
                  >
                    <HelpCircle className="h-4 w-4 shrink-0 text-[var(--nx-text-secondary)]" />
                    <span>{t('nav.help')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openInfoModal('about')}
                    className="flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-start text-sm font-medium text-[var(--nx-text)] transition-colors hover:bg-[var(--nx-card)]"
                  >
                    <Info className="h-4 w-4 shrink-0 text-[var(--nx-text-secondary)]" />
                    <span>{t('nav.about')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openInfoModal('feedback')}
                    className="flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-start text-sm font-medium text-[var(--nx-text)] transition-colors hover:bg-[var(--nx-card)]"
                  >
                    <MessageSquareHeart className="h-4 w-4 shrink-0 text-[var(--nx-text-secondary)]" />
                    <span>Feedback</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openInfoModal('exit')}
                    className="flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-start text-sm font-medium text-[var(--nx-error)] transition-colors hover:bg-[var(--nx-error-soft)]"
                  >
                    <Power className="h-4 w-4 shrink-0" />
                    <span>Exit</span>
                  </button>
                </div>
              </div>

              <div className="shrink-0 border-t border-[var(--nx-border)] p-3 pb-safe">
                {user ? (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] text-sm font-semibold text-[var(--nx-error)] transition-colors hover:bg-[var(--nx-error-soft)]"
                  >
                    <LogOut className="rtl-flip h-4 w-4" />
                    <span>{t('common.signOut')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setToolsDrawerOpen(false);
                      openAuth('login');
                    }}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#34E89E] text-sm font-bold text-[#041810] transition-colors hover:bg-[#29D48E]"
                  >
                    <span>{t('common.signIn')}</span>
                  </button>
                )}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Personal-info-only Profile Panel */}
      {user && (
        <ProfilePanel
          open={profileOpen}
          user={user}
          isFirebaseUser={authProvider === 'firebase'}
          onClose={closeProfile}
          onUserUpdated={(updated) => setUser(updated)}
        />
      )}

      {/* App Settings (ONLY: 3 Major Options, Dark/Light, Security, Profile, Save, Backup Storage) */}
      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        user={user}
        theme={theme}
        isFirebaseUser={authProvider === 'firebase'}
        savedCounts={{
          calculations: calcHistory.length,
          products: savedProducts.length,
          investments: savedInvestments.length,
        }}
        onClose={() => setSettingsOpen(false)}
        onThemeChange={handleThemeChange}
        onOpenProfile={openProfile}
        onOpenAuth={openAuth}
      />

      {/* Focused Help, About, Feedback & Exit modals */}
      <AppInfoModals
        activeModal={activeInfoModal}
        user={user}
        activePage={activePage}
        onClose={() => setActiveInfoModal(null)}
        onOpenAssistant={openAssistant}
        onConfirmExit={handleConfirmExit}
      />

      {/* Authentication Modal */}
      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      {/* Floating Nexora AI Assistant (hidden when on /ai itself) */}
      <FloatingNexoraAI
        user={user}
        isFirebaseUser={authProvider === 'firebase'}
        hiddenOnPage={activePage === 'ai'}
        onOpenFullPage={() => navigateTo('ai')}
        onOpenAuth={openAuth}
      />

      <FullAppTranslator />
      <LanguageSelectorModal />
      <LanguageToast />
      <OfflineIndicator />
    </div>
  );
}
