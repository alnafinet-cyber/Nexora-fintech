import React from 'react';
import { Clock, Info, Sparkles, ThumbsUp } from 'lucide-react';
import type { DealVerdictResult } from '../../lib/discountMath';

interface DealVerdictProps {
  result: DealVerdictResult | null;
  loading?: boolean;
  onDismiss?: () => void;
}

export const DealVerdict: React.FC<DealVerdictProps> = ({ result, loading = false, onDismiss }) => {
  if (loading) {
    return (
      <div className="rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-3 text-xs text-[var(--nx-text-secondary)]">
        Evaluating price, discount, and quality…
      </div>
    );
  }
  if (!result) return null;

  if (!result.configured || !result.verdict) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-3 text-xs text-[var(--nx-text-secondary)]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--nx-text-muted)]" />
        <p className="flex-1">
          {result.explanation || 'AI Deal Verdict is not enabled right now. Compare the calculated discount and target budget above.'}
        </p>
      </div>
    );
  }

  const isBuy = result.verdict === 'BUY NOW';
  const isWait = result.verdict === 'WAIT FOR A BETTER DEAL';

  const toneClass = isBuy
    ? 'border-[var(--nx-emerald)]/40 bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)]'
    : isWait
    ? 'border-[var(--nx-warning)]/40 bg-[var(--nx-warning-soft)] text-[var(--nx-warning)]'
    : 'border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-[var(--nx-text-secondary)]';

  const Icon = isBuy ? ThumbsUp : isWait ? Clock : Sparkles;

  return (
    <div className={`rounded-lg border p-3 text-xs space-y-1 ${toneClass}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-bold tracking-wide">
          <Icon className="h-3.5 w-3.5 shrink-0" />
          {result.verdict}
        </span>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-[11px] font-medium opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        )}
      </div>
      <p className="leading-relaxed text-[var(--nx-text)] line-clamp-2">{result.explanation}</p>
    </div>
  );
};
