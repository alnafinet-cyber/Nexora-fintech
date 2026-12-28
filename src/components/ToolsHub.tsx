import React from 'react';
import {
  ArrowRight,
  Globe,
  HelpCircle,
  Info,
  LogOut,
  MessageSquareHeart,
  Power,
  Settings,
} from 'lucide-react';
import { useLanguage } from '../i18n';
import { AppInfoModalType, AppPage, SettingsTab } from '../types';
import {
  InvestmentCalculatorEmblem,
  MoneyCalculatedEmblem,
  ShoppingCalculatorEmblem,
} from './icons/OptionEmblems';
import { NexoraBrandBanner } from './NexoraBrand';

interface ToolsHubProps {
  onNavigate: (page: AppPage) => void;
  onOpenSettings: (tab: SettingsTab) => void;
  onOpenInfoModal: (modal: AppInfoModalType) => void;
  onLogout: () => void;
}

const CORE_SERVICES: Array<{
  id: Extract<AppPage, 'calculate' | 'discount' | 'investment'>;
  number: string;
  titleKey: string;
  descKey: string;
  accentText: string;
  hoverBorder: string;
  emblem: React.ReactNode;
}> = [
  {
    id: 'calculate',
    number: '01.',
    titleKey: 'tools.calcTitle',
    descKey: 'tools.calcDesc',
    accentText: 'text-[#059669] dark:text-[#34E89E]',
    hoverBorder: 'hover:border-[#34E89E] hover:shadow-[0_14px_34px_rgba(52,232,158,0.12)]',
    emblem: <MoneyCalculatedEmblem badge animated size={44} className="transition-transform duration-200 group-hover:scale-105" />,
  },
  {
    id: 'discount',
    number: '02.',
    titleKey: 'tools.dealsTitle',
    descKey: 'tools.dealsDesc',
    accentText: 'text-[#0284C7] dark:text-[#38BDF8]',
    hoverBorder: 'hover:border-[#38BDF8] hover:shadow-[0_14px_34px_rgba(56,189,248,0.14)]',
    emblem: <ShoppingCalculatorEmblem badge animated size={44} className="transition-transform duration-200 group-hover:scale-105" />,
  },
  {
    id: 'investment',
    number: '03.',
    titleKey: 'tools.investTitle',
    descKey: 'tools.investDesc',
    accentText: 'text-[#D97706] dark:text-[#FBBF24]',
    hoverBorder: 'hover:border-[#FBBF24] hover:shadow-[0_14px_34px_rgba(251,191,36,0.14)]',
    emblem: <InvestmentCalculatorEmblem badge animated size={44} className="transition-transform duration-200 group-hover:scale-105" />,
  },
];

export const ToolsHub: React.FC<ToolsHubProps> = ({
  onNavigate,
  onOpenSettings,
  onOpenInfoModal,
  onLogout,
}) => {
  const { t, openLanguageSelector } = useLanguage();

  return (
    <div className="space-y-7">
      <NexoraBrandBanner />

      <div>
        <p className="text-sm font-semibold text-[var(--nx-emerald)]">{t('tools.eyebrow')}</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--nx-text)] sm:text-3xl">
          {t('tools.title')}
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-[var(--nx-text-secondary)]">
          {t('tools.subtitle')}
        </p>
      </div>

      {/* Three core services with distinct custom emblems & signature accents */}
      <section aria-label={t('tools.title')} className="grid gap-4 md:grid-cols-3">
        {CORE_SERVICES.map((svc) => {
          const title = t(svc.titleKey);
          return (
            <button
              key={svc.id}
              type="button"
              onClick={() => onNavigate(svc.id)}
              className={`group flex flex-col justify-between rounded-[20px] border border-[var(--nx-border)] bg-[var(--nx-card)] p-6 text-start shadow-[var(--nx-shadow-card)] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-emerald)] ${svc.hoverBorder}`}
            >
              <div>
                <div className="flex items-start justify-between">
                  {svc.emblem}
                  <span className={`font-mono-num text-sm font-semibold ${svc.accentText}`}>
                    {svc.number}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-semibold text-[var(--nx-text)]">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--nx-text-secondary)]">
                  {t(svc.descKey)}
                </p>
              </div>
              <span className={`mt-6 inline-flex items-center gap-1.5 text-xs font-semibold ${svc.accentText}`}>
                {t('tools.openPrefix')} {title}
                <ArrowRight className="rtl-flip rtl-flip-shift h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          );
        })}
      </section>

      {/* Clean icon + title only buttons (no subtitle/contents preview inside buttons) */}
      <section aria-label={t('tools.appInfoHeading')} className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--nx-text-secondary)]">
          {t('tools.appInfoHeading')}
        </h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <ToolInfoCard
            icon={Globe}
            title={t('tools.languageTitle')}
            onClick={openLanguageSelector}
          />
          <ToolInfoCard
            icon={Settings}
            title={t('tools.settingsTitle')}
            onClick={() => onOpenSettings('core-options')}
          />
          <ToolInfoCard
            icon={HelpCircle}
            title={t('tools.helpTitle')}
            onClick={() => onOpenInfoModal('help')}
          />
          <ToolInfoCard
            icon={Info}
            title={t('tools.aboutTitle')}
            onClick={() => onOpenInfoModal('about')}
          />
          <ToolInfoCard
            icon={MessageSquareHeart}
            title={t('tools.feedbackTitle') === 'tools.feedbackTitle' ? 'Feedback' : t('tools.feedbackTitle')}
            onClick={() => onOpenInfoModal('feedback')}
          />
          <ToolInfoCard
            icon={LogOut}
            title={t('tools.logoutTitle')}
            onClick={onLogout}
            danger
          />
          <ToolInfoCard
            icon={Power}
            title={t('tools.exitTitle') === 'tools.exitTitle' ? 'Exit' : t('tools.exitTitle')}
            onClick={() => onOpenInfoModal('exit')}
            danger
          />
        </div>
      </section>
    </div>
  );
};

const ToolInfoCard: React.FC<{
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  onClick: () => void;
  danger?: boolean;
}> = ({ icon: Icon, title, onClick, danger = false }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex min-h-[58px] w-full items-center gap-3 rounded-[16px] border border-[var(--nx-border)] bg-[var(--nx-card)] px-4 py-3 text-start shadow-[var(--nx-shadow-card)] transition-colors ${
      danger
        ? 'hover:border-[var(--nx-error)] hover:bg-[var(--nx-error-soft)]'
        : 'hover:border-[var(--nx-emerald)]'
    }`}
  >
    <Icon
      className={`h-4 w-4 shrink-0 ${
        danger ? 'text-[var(--nx-error)]' : 'text-[var(--nx-emerald)]'
      }`}
    />
    <span
      className={`min-w-0 break-words text-sm font-semibold leading-tight ${
        danger ? 'text-[var(--nx-error)]' : 'text-[var(--nx-text)]'
      }`}
    >
      {title}
    </span>
  </button>
);
