import React, { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { PieChart as PieChartIcon } from 'lucide-react';
import type { ExpenseCategoryItem } from '../../data/calculatorPersonas';

interface ExpenseDonutChartProps {
  categories: ExpenseCategoryItem[];
  totalExpenses: number;
  formatAmount: (amount: number) => string;
  periodLabel: string;
}

interface SliceRow {
  id: string;
  name: string;
  value: number;
  color: string;
  percent: number;
}

function getBadgeTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  // Relative luminance heuristic for crisp readability
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0F172A' : '#FFFFFF';
}

export const ExpenseDonutChart: React.FC<ExpenseDonutChartProps> = ({
  categories,
  totalExpenses,
  formatAmount,
  periodLabel,
}) => {
  const [activeId, setActiveId] = useState<string | null>(null);

  const slices = useMemo<SliceRow[]>(() => {
    const positive = categories.filter((c) => Number.isFinite(c.amount) && c.amount > 0);
    const sum = positive.reduce((acc, c) => acc + c.amount, 0);
    if (sum <= 0) return [];
    return positive
      .map((c) => ({
        id: c.id,
        name: c.name,
        value: Math.round(c.amount * 100) / 100,
        color: c.color,
        percent: Math.round((c.amount / sum) * 1000) / 10,
      }))
      .sort((a, b) => b.value - a.value);
  }, [categories]);

  const activeSlice = activeId ? slices.find((s) => s.id === activeId) || null : null;

  if (slices.length === 0 || totalExpenses <= 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-6 py-12 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--nx-card)] text-[var(--nx-text-muted)] shadow-sm">
          <PieChartIcon className="h-5 w-5" />
        </span>
        <p className="mt-3 text-sm font-semibold text-[var(--nx-text)]">
          Add your first expense to see the Donut Chart
        </p>
        <p className="mt-1 max-w-xs text-xs text-[var(--nx-text-secondary)]">
          Every category appears here in its own color with exact percentage and spending share.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 items-center gap-6 2xl:grid-cols-[260px_1fr]">
      {/* Donut Chart Canvas */}
      <div className="relative mx-auto h-[248px] w-[248px] sm:h-[268px] sm:w-[268px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="62%"
              outerRadius="90%"
              paddingAngle={slices.length > 1 ? 2.5 : 0}
              cornerRadius={5}
              stroke="var(--nx-card)"
              strokeWidth={2}
              isAnimationActive={true}
              animationDuration={450}
              onMouseEnter={(_, idx) => {
                if (slices[idx]) setActiveId(slices[idx].id);
              }}
              onMouseLeave={() => setActiveId(null)}
              onClick={(_, idx) => {
                const target = slices[idx];
                if (target) setActiveId((prev) => (prev === target.id ? null : target.id));
              }}
            >
              {slices.map((slice) => {
                const dimmed = activeId !== null && activeId !== slice.id;
                return (
                  <Cell
                    key={slice.id}
                    fill={slice.color}
                    fillOpacity={dimmed ? 0.28 : 1}
                    className="cursor-pointer transition-opacity duration-200 focus:outline-none"
                  />
                );
              })}
            </Pie>
            <Tooltip
              formatter={(value, _name, item) => {
                const row = item?.payload as SliceRow | undefined;
                return [
                  `${formatAmount(Number(value))} (${row ? row.percent.toFixed(1) : '0'}%)`,
                  row?.name || '',
                ];
              }}
              contentStyle={{
                backgroundColor: 'var(--nx-card)',
                border: '1px solid var(--nx-border)',
                borderRadius: '10px',
                color: 'var(--nx-text)',
                fontSize: '12px',
                boxShadow: '0 10px 28px rgba(0,0,0,0.22)',
              }}
              itemStyle={{ color: 'var(--nx-text)', fontWeight: 600 }}
            />
          </PieChart>
        </ResponsiveContainer>

        {/* Center Readout (Total or active hovered/tapped slice) */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          {activeSlice ? (
            <>
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: activeSlice.color }}
              />
              <span className="mt-1 max-w-[130px] truncate text-[11px] font-semibold text-[var(--nx-text-secondary)]">
                {activeSlice.name}
              </span>
              <span className="mt-0.5 font-mono-num text-xl font-bold text-[var(--nx-text)]">
                {activeSlice.percent.toFixed(1)}%
              </span>
              <span className="font-mono-num text-[11px] text-[var(--nx-text-secondary)]">
                {formatAmount(activeSlice.value)}
              </span>
            </>
          ) : (
            <>
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--nx-text-muted)]">
                {periodLabel} Spent
              </span>
              <span className="mt-1 max-w-[140px] truncate font-mono-num text-lg font-bold tracking-tight text-[var(--nx-text)]">
                {formatAmount(totalExpenses)}
              </span>
              <span className="mt-0.5 text-[11px] text-[var(--nx-text-muted)]">
                {slices.length} {slices.length === 1 ? 'category' : 'categories'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Interactive Color-Coded Category Legend & Percent Bars */}
      <div className="space-y-2">
        {slices.map((slice) => {
          const isActive = activeId === slice.id;
          return (
            <button
              key={slice.id}
              type="button"
              onMouseEnter={() => setActiveId(slice.id)}
              onMouseLeave={() => setActiveId(null)}
              onClick={() => setActiveId((prev) => (prev === slice.id ? null : slice.id))}
              className={`w-full rounded-lg border px-3 py-2.5 text-left transition-all ${
                isActive
                  ? 'border-[var(--nx-emerald)] bg-[var(--nx-bg-secondary)] shadow-sm'
                  : 'border-[var(--nx-border-subtle)] bg-[var(--nx-bg-secondary)]/55 hover:border-[var(--nx-border)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full ring-2 ring-[var(--nx-card)]"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="truncate font-semibold text-[var(--nx-text)]">
                    {slice.name}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 font-mono-num">
                  <span className="text-[var(--nx-text-secondary)]">
                    {formatAmount(slice.value)}
                  </span>
                  <span
                    className="min-w-[48px] rounded-md px-1.5 py-0.5 text-center text-[11px] font-bold"
                    style={{
                      backgroundColor: slice.color,
                      color: getBadgeTextColor(slice.color),
                    }}
                  >
                    {slice.percent.toFixed(1)}%
                  </span>
                </span>
              </div>

              {/* Clean proportional fill bar matching slice color */}
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--nx-border-subtle)]">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(2, Math.min(100, slice.percent))}%`,
                    backgroundColor: slice.color,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
