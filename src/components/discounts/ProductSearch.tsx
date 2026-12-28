import React from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { QUALITY_SCORE_OPTIONS } from '../../lib/discountMath';
import type { DiscountSortBy } from '../../services/searchService';

interface ProductSearchProps {
  query: string;
  maxBudget: string;
  minQuality: string;
  sortBy: DiscountSortBy;
  currencyCode: string;
  currencySymbol: string;
  searching: boolean;
  onQueryChange: (val: string) => void;
  onMaxBudgetChange: (val: string) => void;
  onMinQualityChange: (val: string) => void;
  onSortByChange: (val: DiscountSortBy) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClear: () => void;
}

export const ProductSearch: React.FC<ProductSearchProps> = ({
  query,
  maxBudget,
  minQuality,
  sortBy,
  currencyCode,
  currencySymbol,
  searching,
  onQueryChange,
  onMaxBudgetChange,
  onMinQualityChange,
  onSortByChange,
  onSubmit,
  onClear,
}) => {
  const hasFilters = Boolean(query.trim() || maxBudget.trim() || minQuality.trim() || sortBy !== 'newest');

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-4 sm:p-5 space-y-4"
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <label
            htmlFor="sdt-search-query"
            className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]"
          >
            Search products
          </label>
          <input
            id="sdt-search-query"
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Name, category, or store"
            className="min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3.5 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
          />
        </div>

        <div className="lg:col-span-3">
          <label
            htmlFor="sdt-max-budget"
            className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]"
          >
            Max budget ({currencyCode})
          </label>
          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-3 text-xs font-semibold text-[var(--nx-text-muted)]">
              {currencySymbol}
            </span>
            <input
              id="sdt-max-budget"
              type="number"
              min="0"
              step="any"
              value={maxBudget}
              onChange={(e) => onMaxBudgetChange(e.target.value)}
              placeholder="Any budget"
              className="font-mono-num min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] pl-9 pr-3 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
            />
          </div>
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="sdt-min-quality"
            className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]"
          >
            Min quality
          </label>
          <select
            id="sdt-min-quality"
            value={minQuality}
            onChange={(e) => onMinQualityChange(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-2.5 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
          >
            <option value="">Any</option>
            {QUALITY_SCORE_OPTIONS.map((opt) => (
              <option key={opt.value} value={String(opt.value)}>
                {opt.value}+ / 10
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="sdt-sort"
            className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]"
          >
            Sort by
          </label>
          <select
            id="sdt-sort"
            value={sortBy}
            onChange={(e) => onSortByChange(e.target.value as DiscountSortBy)}
            className="min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-2.5 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
          >
            <option value="newest">Newest</option>
            <option value="price-asc">Price: Low</option>
            <option value="price-desc">Price: High</option>
            <option value="discount-desc">Best Discount</option>
            <option value="quality-desc">Top Quality</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          onClick={onClear}
          disabled={!hasFilters}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--nx-border)] px-3 text-xs font-medium text-[var(--nx-text-secondary)] transition-colors hover:border-[var(--nx-emerald)] hover:text-[var(--nx-text)] disabled:opacity-45"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Clear filters
        </button>

        <button
          type="submit"
          disabled={searching}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[var(--nx-emerald)] px-5 text-xs sm:text-sm font-semibold text-[#080C0A] transition-colors hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60 whitespace-nowrap"
        >
          <Search className="h-4 w-4" />
          {searching ? 'Searching…' : 'Search'}
        </button>
      </div>
    </form>
  );
};
