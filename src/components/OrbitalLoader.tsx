import React from 'react';
import { Calculator, Tag, TrendingUp } from 'lucide-react';
import { NexoraLogoMark } from './NexoraBrand';

interface OrbitalLoaderProps {
  label?: string;
  fullScreen?: boolean;
  compact?: boolean;
}

/**
 * Detailed Nexora Orbital System:
 * Central Sun: Official Nexora logo inside a subtle layered corona.
 * Three orbiting planets representing the three core Nexora services:
 *   1. Calculate Money (#00C982, Calculator icon)
 *   2. Find Discounts  (#0A9F6B, Tag icon)
 *   3. Investment Ideas (#F4B942, TrendingUp icon)
 */
export const OrbitalLoader: React.FC<OrbitalLoaderProps> = ({
  label = 'Loading Nexora FinFlow…',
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
      {/* Scaled wrapper keeps orbital math crisp on mobile and compact containers */}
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
          {/* Detailed concentric orbital paths + solar corona */}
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
                <stop offset="0%" stopColor="#00C982" stopOpacity="0.24" />
                <stop offset="55%" stopColor="#0A9F6B" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#080C0A" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Solar corona field */}
            <circle cx="130" cy="130" r="88" fill="url(#nx-sun-corona)" />

            {/* Subtle rotating degree ticks */}
            <g className="nx-ring-spin" opacity="0.45">
              <circle cx="130" cy="130" r="122" stroke="#24342B" strokeWidth="1" strokeDasharray="2 10" />
            </g>

            {/* Orbit 1: Calculate Money (r = 52) */}
            <circle cx="130" cy="130" r="52" stroke="#24342B" strokeWidth="1.2" />
            <circle cx="130" cy="130" r="52" stroke="#00C982" strokeWidth="1" strokeOpacity="0.35" strokeDasharray="16 84" />

            {/* Orbit 2: Find Discounts (r = 80) */}
            <circle cx="130" cy="130" r="80" stroke="#24342B" strokeWidth="1.2" />
            <circle cx="130" cy="130" r="80" stroke="#0A9F6B" strokeWidth="1" strokeOpacity="0.4" strokeDasharray="22 100" />

            {/* Orbit 3: Investment Ideas (r = 108) */}
            <circle cx="130" cy="130" r="108" stroke="#24342B" strokeWidth="1.2" strokeDasharray="4 5" />
            <circle cx="130" cy="130" r="108" stroke="#F4B942" strokeWidth="1" strokeOpacity="0.35" strokeDasharray="20 120" />
          </svg>

          {/* Central Sun: Official Nexora Logo */}
          <div
            className="nx-sun-breathe relative z-10 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-[#24342B] bg-[#080C0A]"
            style={{
              boxShadow:
                '0 0 0 6px rgba(0, 201, 130, 0.08), inset 0 1px 0 rgba(245, 247, 245, 0.08)',
            }}
          >
            <NexoraLogoMark size={52} bare />
          </div>

          {/* Planet 1: Calculate Money */}
          <div
            className="nx-orbit-1 absolute left-1/2 top-1/2 -ml-3.5 -mt-3.5 flex h-7 w-7 items-center justify-center rounded-full border border-[#080C0A]"
            style={{
              background: 'radial-gradient(circle at 32% 28%, #5EF0B7 0%, #00C982 55%, #0A6F49 100%)',
              boxShadow: 'inset -2px -2px 4px rgba(8,12,10,0.45), 0 2px 6px rgba(0,0,0,0.4)',
            }}
            title="Calculate Money"
          >
            <Calculator className="h-3.5 w-3.5 text-[#080C0A]" strokeWidth={2.4} />
          </div>

          {/* Planet 2: Find Discounts */}
          <div
            className="nx-orbit-2 absolute left-1/2 top-1/2 -ml-3.5 -mt-3.5 flex h-7 w-7 items-center justify-center rounded-full border border-[#24342B]"
            style={{
              background: 'radial-gradient(circle at 32% 28%, #20C78B 0%, #0A9F6B 58%, #0C3A28 100%)',
              boxShadow: 'inset -2px -2px 4px rgba(8,12,10,0.5), 0 2px 6px rgba(0,0,0,0.4)',
            }}
            title="Find Discounts"
          >
            <Tag className="h-3.5 w-3.5 text-[#F5F7F5]" strokeWidth={2.2} />
          </div>

          {/* Planet 3: Investment Ideas */}
          <div
            className="nx-orbit-3 absolute left-1/2 top-1/2 -ml-3.5 -mt-3.5 flex h-7 w-7 items-center justify-center rounded-full border border-[#24342B]"
            style={{
              background: 'radial-gradient(circle at 32% 28%, #F8D480 0%, #F4B942 58%, #8F6412 100%)',
              boxShadow: 'inset -2px -2px 4px rgba(8,12,10,0.45), 0 2px 6px rgba(0,0,0,0.4)',
            }}
            title="Investment Ideas"
          >
            <TrendingUp className="h-3.5 w-3.5 text-[#080C0A]" strokeWidth={2.4} />
          </div>
        </div>
      </div>

      {/* Clear label + recognizable 3-service legend */}
      <div className="flex flex-col items-center gap-2 text-center px-4">
        <p className="text-sm font-semibold text-[var(--nx-text)]">{label}</p>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-[var(--nx-text-secondary)]">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Calculator className="h-3.5 w-3.5 text-[#00C982]" />
            Calculate Money
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Tag className="h-3.5 w-3.5 text-[#0A9F6B]" />
            Find Discounts
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <TrendingUp className="h-3.5 w-3.5 text-[#F4B942]" />
            Investment Ideas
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
