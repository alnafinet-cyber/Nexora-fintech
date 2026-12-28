import React, { useId } from 'react';

export interface OptionEmblemProps {
  className?: string;
  size?: number;
  badge?: boolean;
  animated?: boolean;
}

/**
 * 1. MONEY CALCULATED — Precision Ledger & Balance Mark
 * Palette: Emerald & Deep Teal (#67FFD0 → #34E89E → #14B8A6)
 */
export const MoneyCalculatedEmblem: React.FC<OptionEmblemProps> = ({
  className = 'h-5 w-5',
  size,
  badge = false,
  animated = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const style = size ? { width: size, height: size } : undefined;

  const glyph = (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={badge ? undefined : style}
      className={`${badge ? 'h-[62%] w-[62%]' : className} shrink-0`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`mc-grad-${uid}`} x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A7F3D0" />
          <stop offset="50%" stopColor="#34E89E" />
          <stop offset="100%" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <rect
        x="4.5"
        y="3"
        width="23"
        height="26"
        rx="5.5"
        stroke={`url(#mc-grad-${uid})`}
        strokeWidth="2.1"
      />
      <rect
        x="8.5"
        y="7"
        width="15"
        height="5.5"
        rx="2"
        fill={`url(#mc-grad-${uid})`}
        fillOpacity={animated ? '0.28' : '0.2'}
        stroke={`url(#mc-grad-${uid})`}
        strokeWidth="1.4"
        className={animated ? 'nx-emblem-pulse' : undefined}
      />
      <path d="M10.5 9.75H16.5" stroke="#ECFDF5" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="20.25" cy="9.75" r="1.15" fill="#67FFD0" />
      <circle cx="10.25" cy="17.5" r="1.55" fill={`url(#mc-grad-${uid})`} />
      <circle cx="16" cy="17.5" r="1.55" fill={`url(#mc-grad-${uid})`} />
      <circle cx="21.75" cy="17.5" r="1.55" fill="#A7F3D0" />
      <circle cx="10.25" cy="23.25" r="1.55" fill={`url(#mc-grad-${uid})`} />
      <rect
        x="14.2"
        y="21.65"
        width="9.4"
        height="3.2"
        rx="1.6"
        fill={`url(#mc-grad-${uid})`}
      />
    </svg>
  );

  if (!badge) return glyph;

  return (
    <span
      style={style}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[#34E89E]/45 bg-[radial-gradient(circle_at_28%_22%,#0F3D36_0%,#061817_62%,#040D0E_100%)] shadow-[0_0_18px_rgba(52,232,158,0.2),inset_0_1px_0_rgba(167,243,208,0.24)] ${className}`}
    >
      {glyph}
    </span>
  );
};

/**
 * 2. SHOPPING CALCULATOR — Smart Basket & Live Tally Matrix
 * Palette: Azure & Sky Blue (#BAE6FD → #38BDF8 → #2563EB)
 */
export const ShoppingCalculatorEmblem: React.FC<OptionEmblemProps> = ({
  className = 'h-5 w-5',
  size,
  badge = false,
  animated = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const style = size ? { width: size, height: size } : undefined;

  const glyph = (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={badge ? undefined : style}
      className={`${badge ? 'h-[62%] w-[62%]' : className} shrink-0`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`sc-grad-${uid}`} x1="4" y1="5" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#BAE6FD" />
          <stop offset="52%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <path
        d="M11 11.5L13.5 5.5M21 11.5L18.5 5.5"
        stroke={`url(#sc-grad-${uid})`}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M4.5 11.5H27.5"
        stroke={`url(#sc-grad-${uid})`}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M6.2 11.5L8.2 24.4C8.5 26.2 10 27.5 11.9 27.5H20.1C22 27.5 23.5 26.2 23.8 24.4L25.8 11.5"
        fill={`url(#sc-grad-${uid})`}
        fillOpacity="0.16"
        stroke={`url(#sc-grad-${uid})`}
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <rect
        x="11"
        y="15.2"
        width="10"
        height="2.1"
        rx="1.05"
        fill="#E0F2FE"
        className={animated ? 'nx-emblem-pulse' : undefined}
      />
      <circle cx="12.2" cy="20.2" r="1.35" fill="#7DD3FC" />
      <circle cx="16" cy="20.2" r="1.35" fill="#38BDF8" />
      <circle cx="19.8" cy="20.2" r="1.35" fill="#60A5FA" />
      <rect x="11.2" y="23.2" width="9.6" height="1.8" rx="0.9" fill="#38BDF8" fillOpacity="0.92" />
    </svg>
  );

  if (!badge) return glyph;

  return (
    <span
      style={style}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[#38BDF8]/45 bg-[radial-gradient(circle_at_28%_22%,#0E2E5C_0%,#061329_62%,#040A17_100%)] shadow-[0_0_18px_rgba(56,189,248,0.22),inset_0_1px_0_rgba(186,230,253,0.24)] ${className}`}
    >
      {glyph}
    </span>
  );
};

/**
 * 3. INVESTMENT CALCULATOR — Compounding Arc & Ascending Plinths
 * Palette: Champagne Gold & Warm Amber (#FEF3C7 → #FBBF24 → #D97706)
 */
export const InvestmentCalculatorEmblem: React.FC<OptionEmblemProps> = ({
  className = 'h-5 w-5',
  size,
  badge = false,
  animated = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const style = size ? { width: size, height: size } : undefined;

  const glyph = (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={badge ? undefined : style}
      className={`${badge ? 'h-[62%] w-[62%]' : className} shrink-0`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`ic-gold-${uid}`} x1="5" y1="24" x2="27" y2="5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D97706" />
          <stop offset="52%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#FEF3C7" />
        </linearGradient>
      </defs>
      <path
        d="M5.5 22.5A12.2 12.2 0 1 1 26.8 18"
        stroke="#FBBF24"
        strokeOpacity="0.45"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeDasharray="2.5 3.5"
      />
      <rect x="7.5" y="19.5" width="3.8" height="7" rx="1.4" fill="#B45309" fillOpacity="0.82" />
      <rect x="13.6" y="15.5" width="3.8" height="11" rx="1.4" fill="#F59E0B" fillOpacity="0.92" />
      <rect x="19.7" y="10.5" width="3.8" height="16" rx="1.4" fill={`url(#ic-gold-${uid})`} />
      <path
        d="M6.5 18.2C11.5 17.5 16.5 13 24.5 6.8"
        stroke={`url(#ic-gold-${uid})`}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle
        cx="25.2"
        cy="6.4"
        r="2.4"
        fill="#FEF3C7"
        className={animated ? 'nx-emblem-pulse' : undefined}
      />
    </svg>
  );

  if (!badge) return glyph;

  return (
    <span
      style={style}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[#FBBF24]/45 bg-[radial-gradient(circle_at_28%_22%,#452907_0%,#191005_62%,#0C0804_100%)] shadow-[0_0_18px_rgba(251,191,36,0.22),inset_0_1px_0_rgba(254,243,199,0.24)] ${className}`}
    >
      {glyph}
    </span>
  );
};

/**
 * 4. SAVINGS — Precision Shielded Vault & Rising Deposit Crest
 * Replaces the old PiggyBank icon consistently across the entire app.
 * Palette: Champagne Gold & Warm Amber (#FEF3C7 → #FBBF24 → #D97706)
 */
export const SavingsEmblem: React.FC<OptionEmblemProps> = ({
  className = 'h-5 w-5',
  size,
  badge = false,
  animated = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const style = size ? { width: size, height: size } : undefined;

  const glyph = (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={badge ? undefined : style}
      className={`${badge ? 'h-[62%] w-[62%]' : className} shrink-0`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`sav-grad-${uid}`} x1="5" y1="4" x2="27" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="currentColor" stopOpacity="1" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.82" />
        </linearGradient>
      </defs>
      {/* Shielded vault silhouette */}
      <path
        d="M16 3.2L26.2 7.2V15.4C26.2 21.8 21.9 26.8 16 28.8C10.1 26.8 5.8 21.8 5.8 15.4V7.2L16 3.2Z"
        fill={`url(#sav-grad-${uid})`}
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      {/* Stacked reserve ring & deposit slot */}
      <circle
        cx="16"
        cy="16.2"
        r="5.4"
        stroke="currentColor"
        strokeWidth="1.9"
        className={animated ? 'nx-emblem-pulse' : undefined}
      />
      {/* Upward growth chevron / spark inside the vault coin */}
      <path
        d="M13.5 17L16 14.3L18.5 17"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 10.6V8.6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );

  if (!badge) return glyph;

  return (
    <span
      style={style}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[#FBBF24]/45 bg-[radial-gradient(circle_at_28%_22%,#452907_0%,#191005_62%,#0C0804_100%)] text-[#FBBF24] shadow-[0_0_16px_rgba(251,191,36,0.2)] ${className}`}
    >
      {glyph}
    </span>
  );
};

