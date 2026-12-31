import React, { useEffect, useRef, useState } from 'react';

interface AnimatedCounterProps {
  value: number;
  symbol: string;
  decimals?: number;
  locale?: string;
  durationMs?: number;
  className?: string;
}

function formatNumber(val: number, decimals: number, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(val);
  } catch {
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(val);
  }
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  symbol,
  decimals = 0,
  locale = 'en-US',
  durationMs = 720,
  className = '',
}) => {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [displayValue, setDisplayValue] = useState(safeTarget);
  const currentRef = useRef(safeTarget);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || Math.abs(currentRef.current - safeTarget) < 0.005) {
      currentRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    const from = currentRef.current;
    const delta = safeTarget - from;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / durationMs);
      // Smooth exponential ease-out matching cubic-bezier(0.16, 1, 0.3, 1)
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const next = from + delta * eased;
      currentRef.current = next;
      setDisplayValue(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = safeTarget;
        setDisplayValue(safeTarget);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [safeTarget, durationMs]);

  return (
    <span
      className={`inline-flex flex-nowrap items-baseline gap-1 whitespace-nowrap tabular-nums bidi-isolate ${className}`}
      dir="ltr"
    >
      <span>{symbol}</span>
      <span>{formatNumber(displayValue, decimals, locale)}</span>
    </span>
  );
};
