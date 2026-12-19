import React from 'react';
import {
  ArrowRight,
  Calculator,
  Compass,
  HelpCircle,
  Info,
  LogOut,
  Search,
  Settings,
} from 'lucide-react';
import { AppPage, SettingsTab } from '../types';

interface ToolsHubProps {
  onNavigate: (page: AppPage) => void;
  onOpenSettings: (tab: SettingsTab) => void;
  onLogout: () => void;
}

const CORE_SERVICES: Array<{
  id: Extract<AppPage, 'calculate' | 'discount' | 'investment'>;
  number: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'calculate',
    number: '01.',
    title: 'Calculate Money',
    description:
      'Income & expense, budget planning, savings targets, compound interest, loan repayment, and net worth in your saved currency.',
    icon: Calculator,
  },
  {
    id: 'discount',
    number: '02.',
    title: 'Find Discounts',
    description:
      'Search any product within your maximum budget and preferred quality tier (High, Medium, or Low) from verified retailers.',
    icon: Search,
  },
  {
    id: 'investment',
    number: '03.',
    title: 'Investment Ideas',
    description:
      'Enter your available money, budget, and period to evaluate options across Safe, Medium, and High Risk tiers.',
    icon: Compass,
  },
];

export const ToolsHub: React.FC<ToolsHubProps> = ({
  onNavigate,
  onOpenSettings,
  onLogout,
}) => {
  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-medium text-[var(--nx-emerald)]">Tools</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--nx-text)] sm:text-3xl">
          Nexora Financial Services
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-[var(--nx-text-secondary)]">
          Access the three core Nexora services and general application settings, help, and information from one organized place.
        </p>
      </div>

      {/* Three core services */}
      <section aria-label="Core financial tools" className="grid gap-4 md:grid-cols-3">
        {CORE_SERVICES.map((svc) => {
          const Icon = svc.icon;
          return (
            <button
              key={svc.id}
              type="button"
              onClick={() => onNavigate(svc.id)}
              className="group flex flex-col justify-between rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-6 text-left transition-colors hover:border-[var(--nx-emerald)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-emerald)]"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-sm font-medium text-[var(--nx-emerald)]">
                    {svc.number}
                  </span>
                  <Icon className="h-5 w-5 text-[var(--nx-text-secondary)] transition-colors group-hover:text-[var(--nx-emerald)]" />
                </div>
                <h3 className="mt-5 text-lg font-semibold text-[var(--nx-text)]">
                  {svc.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--nx-text-secondary)]">
                  {svc.description}
                </p>
              </div>
              <span className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--nx-emerald)]">
                Open {svc.title}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          );
        })}
      </section>

      {/* General app information & controls (moved cleanly out of Profile) */}
      <section aria-label="Application information and settings" className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--nx-text-secondary)]">
          Application & information
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <ToolInfoCard
            icon={HelpCircle}
            title="Help"
            description="Guides and support details"
            onClick={() => onOpenSettings('help')}
          />
          <ToolInfoCard
            icon={Settings}
            title="Settings"
            description="Theme, notifications, privacy"
            onClick={() => onOpenSettings('appearance')}
          />
          <ToolInfoCard
            icon={Info}
            title="About Nexora"
            description="Mission and financial standards"
            onClick={() => onOpenSettings('about')}
          />
          <ToolInfoCard
            icon={LogOut}
            title="Log Out"
            description="End your current session"
            onClick={onLogout}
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
  description: string;
  onClick: () => void;
  danger?: boolean;
}> = ({ icon: Icon, title, description, onClick, danger = false }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex min-h-[72px] items-start gap-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-4 text-left transition-colors ${
      danger ? 'hover:border-[var(--nx-error)] hover:bg-[var(--nx-error-soft)]' : 'hover:border-[var(--nx-emerald)]'
    }`}
  >
    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${danger ? 'text-[var(--nx-error)]' : 'text-[var(--nx-emerald)]'}`} />
    <div className="min-w-0">
      <p className={`text-sm font-semibold ${danger ? 'text-[var(--nx-error)]' : 'text-[var(--nx-text)]'}`}>
        {title}
      </p>
      <p className="mt-0.5 text-xs text-[var(--nx-text-secondary)]">{description}</p>
    </div>
  </button>
);
