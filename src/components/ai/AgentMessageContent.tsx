import React, { useState } from 'react';
import {
  Calculator,
  Check,
  Copy,
  ExternalLink,
  ShieldAlert,
  Sparkles,
  Tag,
  TrendingUp,
} from 'lucide-react';
import type { AgentCard, AgentSource } from '../../services/agentService';

function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Renders **bold** inline segments safely as React nodes (never raw HTML).
 */
function renderInlineText(line: string, keyPrefix: string): React.ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-${idx}`} className="font-semibold text-[var(--nx-text)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={`${keyPrefix}-${idx}`}>{part}</React.Fragment>;
  });
}

function renderFormattedText(content: string): React.ReactNode {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (idx: number) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`ul-${idx}`} className="my-1.5 space-y-1 pl-4 text-sm leading-relaxed text-[var(--nx-text)] list-disc marker:text-[#34E89E]">
        {listItems.map((item, i) => (
          <li key={`li-${idx}-${i}`}>{renderInlineText(item, `li-${idx}-${i}`)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList(idx);
      return;
    }
    if (/^[-•*]\s+/.test(trimmed)) {
      listItems.push(trimmed.replace(/^[-•*]\s+/, ''));
      return;
    }
    flushList(idx);
    if (trimmed.startsWith('### ')) {
      blocks.push(
        <h4 key={`h-${idx}`} className="mt-2 mb-1 text-sm font-bold text-[#34E89E]">
          {renderInlineText(trimmed.slice(4), `h-${idx}`)}
        </h4>
      );
      return;
    }
    blocks.push(
      <p key={`p-${idx}`} className="my-1 text-sm leading-relaxed text-[var(--nx-text)]">
        {renderInlineText(trimmed, `p-${idx}`)}
      </p>
    );
  });
  flushList(lines.length);
  return blocks;
}

const CARD_META: Record<
  AgentCard['kind'],
  { label: string; icon: React.ComponentType<{ className?: string }>; accentClass: string }
> = {
  finance: {
    label: 'Calculation',
    icon: Calculator,
    accentClass: 'text-[#34E89E] border-[#1E352F] bg-[#0B1715]',
  },
  discount: {
    label: 'Deals & Stores',
    icon: Tag,
    accentClass: 'text-[#4FF7B2] border-[#1F3A32] bg-[#0B1816]',
  },
  investment: {
    label: 'Investment Analysis',
    icon: TrendingUp,
    accentClass: 'text-[#34E89E] border-[#1E352F] bg-[#0B1715]',
  },
  status: {
    label: 'System Status',
    icon: Sparkles,
    accentClass: 'text-[#A6BAB0] border-[#1E352F] bg-[#0B1715]',
  },
};

const AgentResultCard: React.FC<{ card: AgentCard }> = ({ card }) => {
  const meta = CARD_META[card.kind] || CARD_META.finance;
  const Icon = meta.icon;

  return (
    <div className={`mt-2.5 overflow-hidden rounded-xl border p-3.5 ${meta.accentClass}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#34E89E]">
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{meta.label}</span>
          </p>
          <h5 className="mt-0.5 text-sm font-bold text-[var(--nx-text)]">{card.title}</h5>
          {card.subtitle && (
            <p className="mt-0.5 text-xs text-[var(--nx-text-secondary)]">{card.subtitle}</p>
          )}
        </div>
      </div>

      {Array.isArray(card.highlights) && card.highlights.length > 0 && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {card.highlights.map((h, idx) => (
            <div
              key={`${h.label}-${idx}`}
              className="rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 py-2"
            >
              <p className="text-[11px] text-[var(--nx-text-muted)]">{h.label}</p>
              <p className="mt-0.5 tabular-nums text-sm font-semibold text-[var(--nx-text)] break-words">
                {h.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {Array.isArray(card.items) && card.items.length > 0 && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {card.items.slice(0, 6).map((item, idx) => {
            const title = String(item.title || 'Listing');
            const shopName = String(item.shopName || 'Store');
            const priceDisplay = String(item.priceDisplay || 'See store');
            const productUrl = isSafeHttpUrl(item.productUrl) ? item.productUrl : null;
            const imageUrl = isSafeHttpUrl(item.imageUrl) ? item.imageUrl : null;
            const rating = typeof item.rating === 'number' ? item.rating : null;

            return (
              <div
                key={`${title}-${idx}`}
                className="flex items-center gap-2.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] p-2"
              >
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt={title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 shrink-0 rounded-lg bg-[#050B09] object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[#112221] text-[#34E89E]">
                    <Tag className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-xs font-semibold leading-snug text-[var(--nx-text)]">
                    {title}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--nx-text-secondary)]">
                    {shopName}
                    {rating !== null ? ` • ★ ${rating.toFixed(1)}` : ''}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="tabular-nums truncate text-xs font-bold text-[#34E89E]">
                      {priceDisplay}
                    </span>
                    {productUrl && (
                      <a
                        href={productUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#34E89E]/15 px-2 py-0.5 text-[11px] font-semibold text-[#34E89E] hover:bg-[#34E89E]/25"
                      >
                        <span>View</span>
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {card.disclaimer && (
        <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-snug text-[var(--nx-text-muted)]">
          {card.kind === 'investment' && (
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#34E89E]/80" />
          )}
          <span>{card.disclaimer}</span>
        </p>
      )}
    </div>
  );
};

interface AgentMessageContentProps {
  content: string;
  cards?: AgentCard[];
  sources?: AgentSource[];
  showCopy?: boolean;
}

export const AgentMessageContent: React.FC<AgentMessageContentProps> = React.memo(({
  content,
  cards,
  sources,
  showCopy = true,
}) => {
  const [copied, setCopied] = useState(false);

  const safeSources = (sources || []).filter((s) => isSafeHttpUrl(s.url)).slice(0, 6);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="min-w-0">
      {Array.isArray(cards) && cards.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {cards.slice(0, 4).map((card, idx) => (
            <span
              key={`act-${card.title}-${idx}`}
              className="inline-flex items-center gap-1 rounded-full border border-[#34E89E]/35 bg-[#34E89E]/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#34E89E]"
            >
              <Check className="h-3 w-3 shrink-0" />
              <span className="truncate max-w-[200px]">{card.title}</span>
            </span>
          ))}
        </div>
      )}

      <div className="break-words">{renderFormattedText(content)}</div>

      {Array.isArray(cards) && cards.length > 0 && (
        <div className="space-y-2">
          {cards.map((card, idx) => (
            <AgentResultCard key={`${card.title}-${idx}`} card={card} />
          ))}
        </div>
      )}

      {safeSources.length > 0 && (
        <div className="mt-2.5 border-t border-[var(--nx-border-subtle)] pt-2">
          <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--nx-text-muted)]">
            Sources
          </p>
          <div className="flex flex-wrap gap-1.5">
            {safeSources.map((src, idx) => (
              <a
                key={`${src.url}-${idx}`}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-[220px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-card)] px-2 py-1 text-[11px] font-medium text-[var(--nx-text-secondary)] transition-colors hover:border-[#34E89E] hover:text-[#34E89E]"
              >
                <span className="truncate">{src.title}</span>
                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      )}

      {showCopy && (
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--nx-text-muted)] transition-colors hover:bg-white/5 hover:text-[var(--nx-text)]"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[#34E89E]" />
                <span className="text-[#34E89E]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
});
AgentMessageContent.displayName = 'AgentMessageContent';
