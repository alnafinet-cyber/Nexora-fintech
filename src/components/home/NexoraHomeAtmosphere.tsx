import React from 'react';

/**
 * Architectural background canvas for the Home page:
 * blends all three Nexora option palettes — Emerald (#34E89E), Sapphire Azure (#38BDF8),
 * and Champagne Gold (#FBBF24) — into a refined midnight-obsidian aurora with precision
 * fading dot matrix and a restrained diagonal prism caustics sweep.
 */
export const NexoraHomeAtmosphere: React.FC = () => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
    {/* Refined tri-tone precision dot-matrix plane anchored to top half */}
    <div
      className="absolute inset-x-0 top-0 h-[580px] opacity-[0.26]"
      style={{
        backgroundImage:
          'radial-gradient(rgba(125, 211, 252, 0.34) 1px, transparent 1px), radial-gradient(rgba(251, 191, 36, 0.18) 1px, transparent 1px)',
        backgroundSize: '28px 28px, 56px 56px',
        backgroundPosition: '0 0, 14px 14px',
        maskImage:
          'radial-gradient(ellipse 90% 74% at 56% 18%, black 18%, transparent 80%)',
        WebkitMaskImage:
          'radial-gradient(ellipse 90% 74% at 56% 18%, black 18%, transparent 80%)',
      }}
    />

    {/* Top-left Sapphire Azure aurora pool */}
    <div
      className="absolute -top-36 left-[-12%] h-[420px] w-[540px] rounded-full opacity-[0.2]"
      style={{
        background:
          'radial-gradient(circle at 50% 50%, rgba(56, 189, 248, 0.42) 0%, rgba(37, 99, 235, 0.18) 46%, transparent 72%)',
        filter: 'blur(44px)',
      }}
    />

    {/* Top-right Emerald-Teal aurora pool aligned with hero vault */}
    <div
      className="absolute -top-28 right-[-8%] h-[460px] w-[620px] rounded-full opacity-[0.22]"
      style={{
        background:
          'radial-gradient(circle at 50% 50%, rgba(52, 232, 158, 0.42) 0%, rgba(45, 212, 191, 0.16) 44%, transparent 72%)',
        filter: 'blur(44px)',
      }}
    />

    {/* Warm Champagne Gold accent pool balancing the lower-center horizon */}
    <div
      className="absolute top-[28%] right-[8%] h-[380px] w-[520px] rounded-full opacity-[0.14]"
      style={{
        background:
          'radial-gradient(circle at 50% 50%, rgba(251, 191, 36, 0.45) 0%, rgba(217, 119, 6, 0.16) 45%, transparent 72%)',
        filter: 'blur(48px)',
      }}
    />

    {/* Single slow diagonal tri-tone optical caustics sweep across the obsidian backdrop */}
    <div className="nx-caustic-sweep absolute -top-1/4 left-[-30%] h-[120%] w-[40%] rotate-[22deg] bg-gradient-to-r from-transparent via-[#38BDF8]/[0.03] to-transparent" />
  </div>
);
