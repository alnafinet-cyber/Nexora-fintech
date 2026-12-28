import React, { useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Scale,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  CategoryPlanResult,
  CountryInvestmentProductTemplate,
} from '../../lib/investmentPlanner';
import { formatMoney } from '../../lib/money';
import { useLanguage } from '../../i18n';

interface InvestmentDetailSheetProps {
  category: CategoryPlanResult | null;
  countryName: string;
  currencyCode: string;
  aiCategoryNote?: string;
  onClose: () => void;
  onSaveProduct?: (product: CountryInvestmentProductTemplate, category: CategoryPlanResult) => Promise<void>;
}

export const InvestmentDetailSheet: React.FC<InvestmentDetailSheetProps> = ({
  category,
  countryName,
  currencyCode,
  aiCategoryNote,
  onClose,
  onSaveProduct,
}) => {
  const { t, locale } = useLanguage();
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  if (!category) return null;

  const Icon = category.id === 'safe' ? ShieldCheck : category.id === 'balanced' ? Scale : TrendingUp;

  const handleSave = async (product: CountryInvestmentProductTemplate) => {
    if (!onSaveProduct || savingId === product.id || savedIds[product.id]) return;
    setSavingId(product.id);
    try {
      await onSaveProduct(product, category);
      setSavedIds((prev) => ({ ...prev, [product.id]: true }));
    } catch {
      // handled gracefully
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invest-detail-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#3E2F16] bg-[#150F07] text-white shadow-2xl sm:max-w-2xl sm:rounded-2xl">
        {/* Grab handle on mobile */}
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-[#4E3A1C] sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#342612] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Icon className="h-5 w-5 shrink-0" style={{ color: category.color }} />
              <h2 id="invest-detail-title" className="truncate text-lg font-bold text-white">
                {category.label}
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#CFC3A8]">
              {category.riskLabel} · {category.percentage}% {t('ui.invest.allocatedLabel')} ·{' '}
              <span className="font-mono-num font-semibold text-[#FBBF24]">
                {formatMoney(category.amount, currencyCode, 2, locale)}
              </span>{' '}
              {t('ui.invest.inCountry', { country: countryName })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('ui.invest.closeDetails')}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#3E2F16] text-[#CFC3A8] transition-colors hover:border-[#FBBF24] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {/* Feasibility banner */}
          <div className="flex items-start gap-2.5 rounded-xl border border-[#3E2F16] bg-[#21180A] px-4 py-3 text-xs">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0"
              style={{ color: category.feasibility === 'save_up_first' ? '#FB923C' : '#FBBF24' }}
            />
            <div>
              <p className="font-semibold text-white">
                {category.feasibility === 'fits_budget'
                  ? t('ui.invest.readinessMeetsMin')
                  : category.feasibility === 'save_up_first'
                  ? t('ui.invest.readinessSaveUp')
                  : t('ui.invest.readinessVerify')}
              </p>
              <p className="mt-0.5 leading-relaxed text-[#CFC3A8]">{category.feasibilityNote}</p>
            </div>
          </div>

          {aiCategoryNote && (
            <div className="rounded-xl border border-[#4A371A] bg-[#1E1509] px-4 py-3 text-xs">
              <p className="font-semibold text-[#FBBF24]">AI Educational Insight ({countryName})</p>
              <p className="mt-1 leading-relaxed text-[#EDE3CD]">{aiCategoryNote}</p>
            </div>
          )}

          {/* Product category cards */}
          {category.products.map((product) => {
            const isExpanded = expandedProductId === product.id;
            const isSaved = Boolean(savedIds[product.id]);

            return (
              <article
                key={product.id}
                className="space-y-3 rounded-xl border border-[#3A2B14] bg-[#181108] p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">{product.name}</h3>
                    <p className="mt-0.5 text-[11px] text-[#B8AA8D]">
                      {product.providerType} ·{' '}
                      {product.factStatus === 'verified_category'
                        ? 'Regulated category'
                        : 'Verify live details with provider'}
                    </p>
                  </div>
                  {onSaveProduct && (
                    <button
                      type="button"
                      onClick={() => handleSave(product)}
                      disabled={savingId === product.id || isSaved}
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-[#4E3A1C] px-2.5 text-[11px] font-semibold text-[#E6DBC2] transition-colors hover:border-[#FBBF24] hover:text-[#FBBF24] disabled:opacity-75 whitespace-nowrap"
                    >
                      {isSaved ? <Check className="h-3.5 w-3.5 text-[#FBBF24]" /> : <Bookmark className="h-3.5 w-3.5" />}
                      {isSaved ? 'Saved' : 'Save'}
                    </button>
                  )}
                </div>

                {/* Simple English first */}
                <p className="text-xs leading-relaxed text-[#EDE3CD]">{product.beginnerSummary}</p>

                {/* Essential specs */}
                <div className="grid grid-cols-1 gap-2 rounded-lg border border-[#342612] bg-[#120C06] p-3 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-[#B8AA8D]">Your allocated amount</span>
                    <p className="mt-0.5 font-mono-num font-semibold text-[#FBBF24]">
                      {formatMoney(category.amount, currencyCode)} ({category.percentage}%)
                    </p>
                  </div>
                  <div>
                    <span className="text-[#B8AA8D]">Minimum investment</span>
                    <p className="mt-0.5 font-medium text-white">{product.typicalMinimumNote}</p>
                  </div>
                  <div>
                    <span className="text-[#B8AA8D]">Typical duration</span>
                    <p className="mt-0.5 text-[#EDE3CD]">{product.typicalDuration}</p>
                  </div>
                  <div>
                    <span className="text-[#B8AA8D]">Liquidity</span>
                    <p className="mt-0.5 text-[#EDE3CD]">{product.liquidity}</p>
                  </div>
                </div>

                {/* Risks & Pros/Cons */}
                <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <p className="font-semibold text-[#FBBF24]">Potential advantages</p>
                    <ul className="mt-1 space-y-1 text-[#E6DBC2]">
                      {product.advantages.map((adv, idx) => (
                        <li key={idx} className="leading-relaxed">• {adv}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="font-semibold text-[#F87171]">Main risks &amp; disadvantages</p>
                    <ul className="mt-1 space-y-1 text-[#E6DBC2]">
                      {[...product.mainRisks, ...product.disadvantages].slice(0, 4).map((risk, idx) => (
                        <li key={idx} className="leading-relaxed">• {risk}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Expandable Advanced Financial Details */}
                <div className="border-t border-[#342612] pt-2.5">
                  <button
                    type="button"
                    onClick={() => setExpandedProductId(isExpanded ? null : product.id)}
                    className="flex min-h-[38px] w-full items-center justify-between text-xs font-semibold text-[#CFC3A8] transition-colors hover:text-white"
                  >
                    <span>Advanced financial details (fees, taxes &amp; rules)</span>
                    {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                  {isExpanded && (
                    <div className="mt-2 space-y-2 rounded-lg bg-[#120C06] p-3 text-xs leading-relaxed text-[#E6DBC2]">
                      <p><strong className="text-white">Fees &amp; charges:</strong> {product.feesNote}</p>
                      <p><strong className="text-white">Taxes:</strong> {product.taxesNote}</p>
                      <p><strong className="text-white">Withdrawal rules:</strong> {product.withdrawalNote}</p>
                      <p><strong className="text-white">Regulatory status:</strong> {product.regulatoryStatus}</p>
                      <p><strong className="text-white">Alternatives:</strong> {product.alternatives.join(', ')}.</p>
                      <p><strong className="text-white">Technical note:</strong> {product.advancedDetails}</p>
                    </div>
                  )}
                </div>

                {/* Official source link */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#B8AA8D]">
                  <span>Verify live rates &amp; eligibility before investing.</span>
                  <a
                    href={product.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#FBBF24] hover:underline"
                  >
                    {product.sourceLabel} <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </article>
            );
          })}

          <p className="text-[11px] leading-relaxed text-[#B8AA8D]">
            Educational planning guide only — returns are never guaranteed and investments can lose value.
          </p>
        </div>

        {/* Sticky footer close button */}
        <div className="border-t border-[#342612] bg-[#100B05] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full rounded-xl bg-[#FBBF24] text-sm font-semibold text-[#140E06] transition-colors hover:bg-[#FCD34D]"
          >
            Back to My Plan
          </button>
        </div>
      </div>
    </div>
  );
};
