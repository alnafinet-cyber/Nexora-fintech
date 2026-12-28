import React from 'react';
import {
  InvestmentCalculatorEmblem,
  MoneyCalculatedEmblem,
  ShoppingCalculatorEmblem,
} from './icons/OptionEmblems';
import { NexoraLogoMark } from './NexoraBrand';

interface OrbitalLoaderProps {
  label?: string;
  fullScreen?: boolean;
  compact?: boolean;
}

/**
 * Nexora Orbital System:
 * Central Sun: Official Nexora logo inside a layered corona.
 * Three orbiting planets representing the three renamed Nexora services:
 *   1. Money Calculated      (#34E89E, MoneyCalculatedEmblem)
 *   2. Shopping Calculator   (#22D3EE, ShoppingCalculatorEmblem)
 *   3. Investment Calculator (#F4B942, InvestmentCalculatorEmblem)
 */
export const OrbitalLoader: React.FC<OrbitalLoaderProps> = ({
  label = 'Loading Nexora fin-calculator…',
  fullScreen = false,
  compact = false,
}) => {
  const visualSize = 260;
  const scale = compact ? 0.72 : 1;

  const content = (
    <div
      className="flex flex-col items-center justify-center gap-4"
      role="status"
      aria-live="polite"
    >
      <div
        className="relative flex items-center justify-center shrink-0"
        style={{
          width: Math.round(visualSize * scale),
          height: Math.round(visualSize * scale),
        }}
      >
        <div
          className="relative flex items-center justify-center"
          style={{
            width: visualSize,
            height: visualSize,
            transform: `scale(${scale})`,
            transformOrigin: 'center',
          }}
        >
          <svg
            width={visualSize}
            height={visualSize}
            viewBox="0 0 260 260"
            fill="none"
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="nx-sun-corona" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#34E89E" stopOpacity="0.24" />
                <stop offset="55%" stopColor="#0A9F6B" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#080C0A" stopOpacity="0" />
              </radialGradient>
            </defs>

            <circle cx="130" cy="130" r="88" fill="url(#nx-sun-corona)" />

            <g className="nx-ring-spin" opacity="0.45">
              <circle cx="130" cy="130" r="122" stroke="#24342B" strokeWidth="1" strokeDasharray="2 10" />
            </g>

            {/* Orbit 1: Money Calculated (Emerald-Teal, r = 52) */}
            <circle cx="130" cy="130" r="52" stroke="#183834" strokeWidth="1.2" />
            <circle cx="130" cy="130" r="52" stroke="#34E89E" strokeWidth="1.2" strokeOpacity="0.48" strokeDasharray="18 82" />

            {/* Orbit 2: Shopping Calculator (Azure-Sky, r = 80) */}
            <circle cx="130" cy="130" r="80" stroke="#173056" strokeWidth="1.2" />
            <circle cx="130" cy="130" r="80" stroke="#38BDF8" strokeWidth="1.2" strokeOpacity="0.52" strokeDasharray="24 98" />

            {/* Orbit 3: Investment Calculator (Champagne-Gold, r = 108) */}
            <circle cx="130" cy="130" r="108" stroke="#3C2D12" strokeWidth="1.2" strokeDasharray="4 5" />
            <circle cx="130" cy="130" r="108" stroke="#FBBF24" strokeWidth="1.2" strokeOpacity="0.52" strokeDasharray="22 118" />
          </svg>

          {/* Central Sun: Official Nexora Logo */}
          <div
            className="nx-sun-breathe relative z-10 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-[#24342B] bg-[#080C0A]"
            style={{
              boxShadow:
                '0 0 0 6px rgba(52, 232, 158, 0.08), inset 0 1px 0 rgba(245, 247, 245, 0.08)',
            }}
          >
            <NexoraLogoMark size={52} bare />
          </div>

          {/* Planet 1: Money Calculated */}
          <div
            className="nx-orbit-1 absolute left-1/2 top-1/2 -ml-4 -mt-4"
            title="Money Calculated"
          >
            <MoneyCalculatedEmblem badge animated size={32} />
          </div>

          {/* Planet 2: Shopping Calculator */}
          <div
            className="nx-orbit-2 absolute left-1/2 top-1/2 -ml-4 -mt-4"
            title="Shopping Calculator"
          >
            <ShoppingCalculatorEmblem badge animated size={32} />
          </div>

          {/* Planet 3: Investment Calculator */}
          <div
            className="nx-orbit-3 absolute left-1/2 top-1/2 -ml-4 -mt-4"
            title="Investment Calculator"
          >
            <InvestmentCalculatorEmblem badge animated size={32} />
          </div>
        </div>
      </div>

      {/* Clear label + recognizable 3-service legend with new emblems */}
      <div className="flex flex-col items-center gap-2 text-center px-4">
        <p className="text-sm font-semibold text-[var(--nx-text)]">{label}</p>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-[var(--nx-text-secondary)]">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <MoneyCalculatedEmblem className="h-4 w-4" />
            Money Calculated
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <ShoppingCalculatorEmblem className="h-4 w-4" />
            Shopping Calculator
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <InvestmentCalculatorEmblem className="h-4 w-4" />
            Investment Calculator
          </span>
        </div>
      </div>
    </div>
  );

  if (fullScreen) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--nx-bg)]">
        {content}
      </div>
    );
  }

  return <div className="flex w-full items-center justify-center py-10">{content}</div>;
};
