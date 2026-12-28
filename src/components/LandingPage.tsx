import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Menu, Moon, ShieldCheck, Sun, X } from 'lucide-react';
import { AppPage } from '../types';
import { useLanguage } from '../i18n';
import { SEO_ROUTES, applyDocumentSeo } from '../lib/seo';
import {
  InvestmentCalculatorEmblem,
  MoneyCalculatedEmblem,
  ShoppingCalculatorEmblem,
} from './icons/OptionEmblems';
import { NEXORA_HOME_BANNER_URL, NexoraWordmark } from './NexoraBrand';
import { PWAInstallButton } from './PWAControls';

interface LandingPageProps {
  onOpenAuth?: (mode: 'login' | 'register') => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  isAuthenticated?: boolean;
  embedded?: boolean;
  onNavigate?: (page: AppPage) => void;
}

const ABOUT_IMG = '/src/assets/images/nexora_about_workspace_1797675526712.jpg';

const PILLARS = [
  {
    number: '01.',
    title: 'Money Calculated',
    summary:
      'Six precision calculators for income and expenses, budgets, savings goals, compound interest, loans, and net worth—built with transparent math and exact rounding.',
    details: 'Income & Expense · Budget · Savings · Compound Interest · Loan · Net Worth',
    accentText: 'text-[#34E89E]',
    hoverBorder: 'hover:border-[#34E89E]/75',
    emblem: <MoneyCalculatedEmblem badge animated size={40} />,
  },
  {
    number: '02.',
    title: 'Shopping Calculator',
    summary:
      'Compare everyday grocery and essential prices, check quality and value ratings, and build smart shopping lists with automatic total calculation.',
    details: 'Price Comparison · Quality Ratings · Smart Shopping List',
    accentText: 'text-[#38BDF8]',
    hoverBorder: 'hover:border-[#38BDF8]/75',
    emblem: <ShoppingCalculatorEmblem badge animated size={40} />,
  },
  {
    number: '03.',
    title: 'Investment Calculator',
    summary:
      'Research Stocks, ETFs, Mutual Funds, Gold, and Cryptocurrency with balanced risk profiles, side-by-side comparison, and an educational research assistant.',
    details: 'Market Research · Asset Comparison · Educational Assistant',
    accentText: 'text-[#FBBF24]',
    hoverBorder: 'hover:border-[#FBBF24]/75',
    emblem: <InvestmentCalculatorEmblem badge animated size={40} />,
  },
];

const SECURITY_ITEMS = [
  {
    title: 'Strong Account Protection',
    body: 'Your password is never saved in plain text. Every account is securely encrypted before it is stored.',
  },
  {
    title: 'Verified Live Sources',
    body: 'Product prices and market facts come from live web sources with direct source links—never guessed or hidden.',
  },
  {
    title: 'Private by Default',
    body: 'Your saved calculations, product shortlists, and investment notes remain isolated to your authenticated session and accessible only to you.',
  },
  {
    title: 'Clear Risk Boundaries',
    body: 'Calculators explain every formula assumption, and investment research distinguishes verified facts from general educational analysis.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenAuth,
  theme,
  onToggleTheme,
  isAuthenticated = false,
  embedded = false,
  onNavigate,
}) => {
  const { t } = useLanguage();
  const [heroError, setHeroError] = useState(false);
  const [aboutError, setAboutError] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!embedded && typeof window !== 'undefined') {
      const path = window.location.pathname;
      if (path === '/deals') return applyDocumentSeo(SEO_ROUTES.deals);
      if (path === '/discounts') return applyDocumentSeo(SEO_ROUTES.discounts);
      if (path === '/calculate') return applyDocumentSeo(SEO_ROUTES.calculate);
      if (path === '/invest') return applyDocumentSeo(SEO_ROUTES.invest);
    }
    applyDocumentSeo(SEO_ROUTES.home);
  }, [embedded]);

  const handlePrimaryAction = () => {
    if (isAuthenticated && onNavigate) {
      onNavigate('tools');
    } else {
      onOpenAuth?.('register');
    }
  };

  const handleSecondaryAction = () => {
    if (isAuthenticated && onNavigate) {
      onNavigate('calculate');
    } else {
      onOpenAuth?.('login');
    }
  };

  const ContentWrapper = embedded ? 'div' : 'main';

  return (
    <div className={`${embedded ? 'min-h-full' : 'min-h-screen'} bg-[var(--nx-bg)] text-[var(--nx-text)]`}>
      {/* Clean 3-zone top bar (hidden when embedded inside the authenticated workspace shell) */}
      {!embedded && (
      <header className="sticky top-0 z-40 border-b border-[var(--nx-border)] bg-[var(--nx-bg)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a href="#top" className="whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-emerald)] rounded-md">
            <NexoraWordmark />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--nx-text-secondary)]">
            <a href="#services" className="hover:text-[var(--nx-text)] transition-colors whitespace-nowrap shrink-0">
              {t('ui.landing.services')}
            </a>
            <a href="#about" className="hover:text-[var(--nx-text)] transition-colors whitespace-nowrap shrink-0">
              {t('ui.landing.about')}
            </a>
            <a href="#security" className="hover:text-[var(--nx-text)] transition-colors whitespace-nowrap shrink-0">
              {t('ui.landing.security')}
            </a>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onNavigate?.('tools')}
                className="hover:text-[var(--nx-text)] transition-colors whitespace-nowrap shrink-0"
              >
                {t('nav.tools')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth?.('login')}
                className="hover:text-[var(--nx-text)] transition-colors whitespace-nowrap shrink-0"
              >
                {t('common.signIn')}
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="hidden sm:inline-flex items-center justify-center rounded-lg bg-[var(--nx-emerald)] px-4 py-2 text-sm font-semibold text-[#080C0A] transition-colors hover:bg-[var(--nx-emerald-hover)] whitespace-nowrap shrink-0"
            >
              {isAuthenticated ? t('ui.landing.openTools') : t('ui.landing.getStarted')}
            </button>
            <button
              type="button"
              aria-label={mobileMenuOpen ? t('common.close') : t('nav.menu')}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex md:hidden items-center justify-center rounded-lg border border-[var(--nx-border)] p-2 text-[var(--nx-text)]"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu panel */}
        {mobileMenuOpen && (
          <div className="border-t border-[var(--nx-border)] bg-[var(--nx-card)] px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm font-medium">
              <a
                href="#services"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]"
              >
                {t('ui.landing.services')}
              </a>
              <a
                href="#about"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]"
              >
                {t('ui.landing.about')}
              </a>
              <a
                href="#security"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]"
              >
                {t('ui.landing.security')}
              </a>
              <div className="flex gap-2 pt-2 border-t border-[var(--nx-border)]">
                {isAuthenticated ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onNavigate?.('tools');
                    }}
                    className="flex-1 rounded-lg bg-[var(--nx-emerald)] py-2.5 text-center text-sm font-semibold text-[#080C0A]"
                  >
                    {t('ui.landing.openTools')}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenAuth?.('login');
                      }}
                      className="flex-1 rounded-lg border border-[var(--nx-border)] py-2.5 text-center text-sm font-medium text-[var(--nx-text)]"
                    >
                      {t('common.signIn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenAuth?.('register');
                      }}
                      className="flex-1 rounded-lg bg-[var(--nx-emerald)] py-2.5 text-center text-sm font-semibold text-[#080C0A]"
                    >
                      {t('ui.landing.getStarted')}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </header>
      )}

      {/* Main semantic content */}
      <ContentWrapper>
      {/* Hero Section */}
      <section id="top" className="relative overflow-hidden border-b border-[var(--nx-border)]">
        <div className="mx-auto grid max-w-6xl items-stretch gap-10 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-24">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col justify-center lg:col-span-6"
          >
            <p className="text-sm font-medium text-[var(--nx-emerald)]">
              Nexora fin-calculator
            </p>
            <h1
              className="mt-3 text-[clamp(2.2rem,4.4vw,3.6rem)] font-bold leading-[1.08] tracking-[-0.03em] text-[var(--nx-text)]"
              style={{ textWrap: 'balance' }}
            >
              Smarter money. Better decisions.
            </h1>
            <p className="mt-5 max-w-[54ch] text-base leading-relaxed text-[var(--nx-text-secondary)] sm:text-lg">
              One disciplined workspace built around three essential financial habits: calculate your numbers accurately, find reliable products within your budget, and research investments responsibly.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handlePrimaryAction}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[var(--nx-emerald)] px-6 py-2.5 text-sm font-semibold text-[#080C0A] transition-colors hover:bg-[var(--nx-emerald-hover)] whitespace-nowrap shrink-0"
              >
                {isAuthenticated ? 'Open Tools' : 'Create free account'}
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleSecondaryAction}
                className="inline-flex min-h-[46px] items-center justify-center rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-6 py-2.5 text-sm font-medium text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)] whitespace-nowrap shrink-0"
              >
                {isAuthenticated ? 'Money Calculated' : 'Sign in'}
              </button>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--nx-text-muted)]">
              <span>195 countries supported</span>
              <span aria-hidden="true">·</span>
              <span>ISO 4217 currencies</span>
              <span aria-hidden="true">·</span>
              <span>Dark and light themes</span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            <div className="nx-brand-keep-dark relative flex h-full min-h-[240px] items-center justify-center overflow-hidden rounded-xl border border-[#24342B] bg-[#080C0A] p-2 sm:min-h-[320px] sm:p-4">
              {!heroError ? (
                <img
                  src={NEXORA_HOME_BANNER_URL}
                  alt="Nexora fin-calculator — Calculate Smarter. Plan Better."
                  onError={() => setHeroError(true)}
                  className="max-h-[360px] w-full object-contain object-center select-none"
                />
              ) : (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center bg-[#080C0A] p-8 text-center">
                  <NexoraWordmark />
                  <p className="mt-3 text-sm text-[#98A69E]">Calculate Smarter. Plan Better.</p>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Three Core Services */}
      <section id="services" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-[var(--nx-emerald)]">Core services</p>
          <h2 className="mt-2 text-[clamp(1.75rem,3vw,2.5rem)] font-bold tracking-[-0.025em] text-[var(--nx-text)]" style={{ textWrap: 'balance' }}>
            Focused entirely on what matters for everyday finances
          </h2>
          <p className="mt-3 text-base text-[var(--nx-text-secondary)]">
            No cluttered dashboards, speculative trading noise, or unrelated tools. Just three dependable financial pillars designed to stay simple for beginners and exact for experienced users.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {PILLARS.map((pillar) => (
            <div
              key={pillar.title}
              className={`flex flex-col justify-between rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-6 transition-colors ${pillar.hoverBorder}`}
            >
              <div>
                <div className="flex items-start justify-between">
                  {pillar.emblem}
                  <span className={`font-mono-num text-sm font-semibold ${pillar.accentText}`}>
                    {pillar.number}
                  </span>
                </div>
                <h3 className="mt-5 text-xl font-semibold tracking-tight text-[var(--nx-text)]">
                  {pillar.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[var(--nx-text-secondary)]">
                  {pillar.summary}
                </p>
              </div>
              <p className="mt-6 border-t border-[var(--nx-border-subtle)] pt-4 text-xs text-[var(--nx-text-muted)]">
                {pillar.details}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="border-y border-[var(--nx-border)] bg-[var(--nx-bg-secondary)]">
        <div className="mx-auto grid max-w-6xl items-stretch gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-24">
          <div className="lg:col-span-6">
            <div className="h-full min-h-[260px] overflow-hidden rounded-xl border border-[var(--nx-border)] bg-[#101713]">
              {!aboutError ? (
                <img
                  src={ABOUT_IMG}
                  alt="Personal finance notebook, fountain pen, and metal calculator on a dark wood desk"
                  referrerPolicy="no-referrer"
                  onError={() => setAboutError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full min-h-[260px] items-center justify-center bg-[#141D18] text-sm text-[#98A69E]">
                  Nexora fin-calculator
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-sm font-medium text-[var(--nx-emerald)]">About Nexora</p>
            <h2 className="mt-2 text-[clamp(1.65rem,2.8vw,2.25rem)] font-bold tracking-[-0.025em] text-[var(--nx-text)]" style={{ textWrap: 'balance' }}>
              Clarity over complexity, built for international everyday life
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[var(--nx-text-secondary)]">
              Nexora fin-calculator helps individuals organize household cash flow, spend carefully on verified products, and understand how long-term investing works before committing capital.
            </p>
            <p className="mt-3 text-base leading-relaxed text-[var(--nx-text-secondary)]">
              With support for all 195 commonly recognized countries and shared ISO 4217 currencies, your workspace adapts automatically to your country, preferred currency, and light or dark display preference.
            </p>
            <div className="mt-7">
              <button
                type="button"
                onClick={handlePrimaryAction}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-5 py-2.5 text-sm font-medium text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)]"
              >
                {isAuthenticated ? 'Explore Nexora Tools' : 'Open your Nexora workspace'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Trust & Security */}
      <section id="security" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="flex flex-col gap-3 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-sm font-medium text-[var(--nx-emerald)]">
            <ShieldCheck className="h-4 w-4" />
            <span>Trust and security</span>
          </div>
          <h2 className="text-[clamp(1.65rem,2.8vw,2.25rem)] font-bold tracking-[-0.025em] text-[var(--nx-text)]" style={{ textWrap: 'balance' }}>
            Engineered around honesty, privacy, and verifiable math
          </h2>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {SECURITY_ITEMS.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-6"
            >
              <h3 className="text-base font-semibold text-[var(--nx-text)]">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--nx-text-secondary)]">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>
      </ContentWrapper>

      {/* Footer */}
      <footer className={`border-t border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] ${embedded ? 'pb-24 md:pb-0' : ''}`}>
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex flex-col gap-2">
            <NexoraWordmark compact />
            <nav aria-label="Explore Nexora fin-calculator" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--nx-text-secondary)]">
              <a href="/deals" className="hover:text-[var(--nx-emerald)] transition-colors">Deals</a>
              <a href="/discounts" className="hover:text-[var(--nx-emerald)] transition-colors">Discount Tracker</a>
              <a href="/calculate" className="hover:text-[var(--nx-emerald)] transition-colors">Calculators</a>
              <a href="/invest" className="hover:text-[var(--nx-emerald)] transition-colors">Investment Research</a>
            </nav>
            <p className="text-xs text-[var(--nx-text-muted)]">
              © {new Date().getFullYear()} Nexora fin-calculator. Smarter money. Better decisions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 py-2 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-emerald)]"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onNavigate?.('tools')}
                className="text-xs font-medium text-[var(--nx-emerald)] hover:underline px-2 py-2"
              >
                Open Tools
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth?.('login')}
                  className="text-xs font-medium text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)] px-2 py-2"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth?.('register')}
                  className="text-xs font-medium text-[var(--nx-emerald)] hover:underline px-2 py-2"
                >
                  Get Started
                </button>
              </>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};
