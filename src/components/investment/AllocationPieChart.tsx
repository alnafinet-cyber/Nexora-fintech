import React, { useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { CategoryPlanResult, InvestmentCategoryId } from '../../lib/investmentPlanner';
import { formatCompactNumber, formatMoney } from '../../lib/money';
import { useLanguage } from '../../i18n';

interface AllocationPieChartProps {
  categories: CategoryPlanResult[];
  totalBudget: number;
  currencyCode: string;
  currencySymbol: string;
  selectedId?: InvestmentCategoryId | null;
  onSelectCategory?: (id: InvestmentCategoryId) => void;
}

export const AllocationPieChart: React.FC<AllocationPieChartProps> = ({
  categories,
  totalBudget,
  currencyCode,
  currencySymbol,
  selectedId,
  onSelectCategory,
}) => {
  const { t, locale } = useLanguage();
  const [hoveredId, setHoveredId] = useState<InvestmentCategoryId | null>(null);

  const data = categories.map((c) => ({
    id: c.id,
    name: c.shortLabel,
    fullName: c.label,
    value: c.percentage,
    amount: c.amount,
    color: c.color,
  }));

  const activeId = hoveredId ?? selectedId ?? null;
  const activeItem = activeId ? data.find((d) => d.id === activeId) ?? null : null;

  const totalCenterText =
    totalBudget >= 10000
      ? `${currencySymbol}${formatCompactNumber(totalBudget, locale)}`
      : formatMoney(totalBudget, currencyCode, totalBudget % 1 === 0 ? 0 : 2, locale);

  const activeCenterText = activeItem
    ? activeItem.amount >= 10000
      ? `${currencySymbol}${formatCompactNumber(activeItem.amount, locale)}`
      : formatMoney(activeItem.amount, currencyCode, activeItem.amount % 1 === 0 ? 0 : 2, locale)
    : totalCenterText;

  const isLongReadout = activeCenterText.length >= 9;

  return (
    <div
      translate="no"
      data-no-translate="true"
      className="notranslate relative mx-auto h-[168px] w-[168px] shrink-0 sm:h-[180px] sm:w-[180px]"
    >
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius="64%"
            outerRadius="92%"
            startAngle={90}
            endAngle={-270}
            paddingAngle={2}
            stroke="none"
            isAnimationActive={true}
            animationDuration={450}
            onMouseEnter={(_, index) => {
              const target = data[index];
              if (target) setHoveredId(target.id);
            }}
            onMouseLeave={() => setHoveredId(null)}
            onClick={(_, index) => {
              const target = data[index];
              if (target) {
                setHoveredId((prev) => (prev === target.id ? null : target.id));
                onSelectCategory?.(target.id);
              }
            }}
          >
            {data.map((entry) => {
              const isHighlighted = !activeId || activeId === entry.id;
              return (
                <Cell
                  key={entry.id}
                  fill={entry.color}
                  opacity={isHighlighted ? 1 : 0.42}
                  className="cursor-pointer outline-none transition-opacity duration-200"
                />
              );
            })}
          </Pie>
        </PieChart>
      </ResponsiveContainer>

      {/* Clean centered readout — never overlapped by floating tooltips or mutated by auto-translators */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
        {activeItem ? (
          <>
            <span
              className="max-w-[92px] truncate text-[10px] font-semibold leading-tight"
              style={{ color: activeItem.color }}
            >
              {activeItem.name}
            </span>
            <span
              className={`font-mono-num mt-0.5 max-w-[96px] truncate font-bold tracking-tight text-[var(--nx-text)] ${
                isLongReadout ? 'text-xs' : 'text-base sm:text-lg'
              }`}
              dir="ltr"
            >
              {activeItem.value}%
            </span>
            <span
              className="font-mono-num max-w-[98px] truncate text-[10px] font-medium text-[var(--nx-text-secondary)]"
              dir="ltr"
            >
              {activeCenterText}
            </span>
          </>
        ) : (
          <>
            <span
              className={`font-mono-num max-w-[98px] truncate font-bold tracking-tight text-[var(--nx-text)] ${
                isLongReadout ? 'text-sm sm:text-base' : 'text-lg sm:text-xl'
              }`}
              dir="ltr"
            >
              {totalCenterText}
            </span>
            <span className="mt-0.5 text-[11px] font-medium text-[var(--nx-text-secondary)]">
              {t('investment.totalLabel')}
            </span>
          </>
        )}
      </div>
    </div>
  );
};
