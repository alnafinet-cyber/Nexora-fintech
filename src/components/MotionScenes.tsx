import React from 'react';

interface SceneProps {
  className?: string;
}

/**
 * Animation 01 — CALCULATE
 * Man seated at his home table with notebook, calculator, and monthly records.
 * Strictly uses Nexora palette: #080C0A, #101713, #141D18, #00C982, #0A9F6B, #F5F7F5, #98A69E, #24342B, #F4B942.
 */
export const CalculateScene: React.FC<SceneProps> = ({ className = '' }) => (
  <figure className={`flex flex-col sm:flex-row items-center gap-5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-4 sm:p-5 ${className}`}>
    <div className="w-full max-w-[260px] shrink-0 overflow-hidden rounded-lg border border-[#24342B] bg-[#080C0A]">
      <svg viewBox="0 0 360 210" fill="none" xmlns="http://www.w3.org/2000/svg" className="block w-full h-auto" role="img" aria-label="Person calculating monthly expenses with a notebook and calculator at a table">
        {/* Room backdrop */}
        <rect width="360" height="210" fill="#080C0A" />
        {/* Window with subtle architectural frame */}
        <rect x="24" y="22" width="110" height="86" rx="4" fill="#101713" stroke="#24342B" strokeWidth="1.5" />
        <line x1="79" y1="22" x2="79" y2="108" stroke="#24342B" strokeWidth="1.2" />
        <line x1="24" y1="65" x2="134" y2="65" stroke="#24342B" strokeWidth="1.2" />
        {/* Soft horizon line inside window */}
        <path d="M24 90 Q60 76 96 86 T134 80 V108 H24 Z" fill="#141D18" />
        {/* Wall framed financial print */}
        <rect x="258" y="30" width="74" height="52" rx="3" fill="#101713" stroke="#24342B" strokeWidth="1.2" />
        <path d="M270 68 L286 58 L300 63 L318 46" stroke="#00C982" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

        {/* Subtle floor */}
        <rect y="176" width="360" height="34" fill="#101713" />
        <line x1="0" y1="176" x2="360" y2="176" stroke="#24342B" strokeWidth="1" />

        {/* Chair back */}
        <rect x="116" y="92" width="16" height="84" rx="5" fill="#141D18" stroke="#24342B" strokeWidth="1.5" />
        <rect x="112" y="138" width="54" height="12" rx="4" fill="#141D18" stroke="#24342B" strokeWidth="1.2" />
        <line x1="124" y1="150" x2="120" y2="178" stroke="#24342B" strokeWidth="4" strokeLinecap="round" />
        <line x1="158" y1="150" x2="162" y2="178" stroke="#24342B" strokeWidth="4" strokeLinecap="round" />

        {/* Man seated comfortably */}
        {/* Torso */}
        <path d="M132 104 C132 94 148 90 160 96 L172 138 L130 138 Z" fill="#141D18" stroke="#24342B" strokeWidth="1.4" />
        <path d="M144 96 L154 114 L162 96" stroke="#00C982" strokeWidth="1.4" fill="none" />
        {/* Legs */}
        <path d="M140 138 L192 140 L196 176" stroke="#24342B" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M140 138 L192 140 L196 176" stroke="#101713" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        {/* Head (subtle nod looking at notebook/calculator) */}
        <g className="nx-head-nod">
          <rect x="148" y="83" width="9" height="12" rx="4" fill="#98A69E" />
          <circle cx="154" cy="70" r="15" fill="#F5F7F5" />
          <path d="M140 66 C140 53 166 51 169 65 C164 60 148 59 140 66 Z" fill="#080C0A" />
          <circle cx="161" cy="70" r="1.6" fill="#080C0A" />
          <path d="M159 76 Q163 78 166 75" stroke="#080C0A" strokeWidth="1.2" strokeLinecap="round" fill="none" />
        </g>

        {/* Home Table */}
        <rect x="176" y="128" width="144" height="8" rx="3" fill="#24342B" />
        <rect x="190" y="136" width="6" height="42" fill="#141D18" stroke="#24342B" strokeWidth="1" />
        <rect x="300" y="136" width="6" height="42" fill="#141D18" stroke="#24342B" strokeWidth="1" />

        {/* Desk lamp */}
        <path d="M298 128 V96 L280 86" stroke="#98A69E" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M268 88 L284 78 L288 90 Z" fill="#0A9F6B" />
        <polygon points="274,90 286,90 302,128 242,128" fill="#00C982" opacity="0.06" />

        {/* Notebook with monthly expense lines */}
        <rect x="196" y="122" width="46" height="7" rx="1.5" fill="#F5F7F5" />
        <line x1="202" y1="125" x2="232" y2="125" stroke="#0A9F6B" strokeWidth="1.2" />

        {/* Calculator */}
        <rect x="249" y="118" width="26" height="11" rx="2" fill="#141D18" stroke="#00C982" strokeWidth="1.2" />
        <rect x="252" y="120" width="20" height="3.5" rx="0.8" fill="#00C982" opacity="0.85" />

        {/* Animated hand operating calculator & writing */}
        <g className="nx-hand-calc">
          <path d="M164 106 L196 122 L214 123" stroke="#98A69E" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <circle cx="216" cy="122" r="4" fill="#F5F7F5" />
          <line x1="216" y1="122" x2="225" y2="112" stroke="#00C982" strokeWidth="1.8" strokeLinecap="round" />
        </g>

        {/* Subtle floating expense summary chips (pure vector) */}
        <g className="nx-card-rise-1">
          <rect x="196" y="42" width="48" height="24" rx="4" fill="#141D18" stroke="#24342B" strokeWidth="1" />
          <rect x="203" y="49" width="18" height="3" rx="1.5" fill="#00C982" />
          <rect x="203" y="56" width="32" height="3" rx="1.5" fill="#98A69E" opacity="0.6" />
        </g>
      </svg>
    </div>
    <figcaption className="flex flex-col gap-1.5 min-w-0">
      <span className="text-xs font-medium text-[var(--nx-emerald)]">Money Calculated</span>
      <p className="text-base font-semibold tracking-tight text-[var(--nx-text)]">
        Understand your money. Control your expenses.
      </p>
      <p className="text-sm text-[var(--nx-text-secondary)] max-w-prose">
        Six structured financial calculators with transparent formulas, exact decimal rounding, and clear visual breakdowns in your chosen currency.
      </p>
    </figcaption>
  </figure>
);

/**
 * Animation 02 — DISCOUNT
 * Woman comfortably seated on her bed holding a smartphone, comparing product cards.
 */
export const DiscountScene: React.FC<SceneProps> = ({ className = '' }) => (
  <figure className={`flex flex-col sm:flex-row items-center gap-5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-4 sm:p-5 ${className}`}>
    <div className="w-full max-w-[260px] shrink-0 overflow-hidden rounded-lg border border-[#24342B] bg-[#080C0A]">
      <svg viewBox="0 0 360 210" fill="none" xmlns="http://www.w3.org/2000/svg" className="block w-full h-auto" role="img" aria-label="Woman sitting comfortably on a bed comparing product prices on a smartphone">
        <rect width="360" height="210" fill="#080C0A" />
        {/* Warm minimalist wall sconces */}
        <rect x="38" y="34" width="12" height="24" rx="4" fill="#141D18" stroke="#24342B" strokeWidth="1.2" />
        <circle cx="44" cy="40" r="3" fill="#F4B942" />
        <rect x="292" y="28" width="44" height="58" rx="4" fill="#101713" stroke="#24342B" strokeWidth="1.2" />
        <path d="M300 72 H328 M300 62 H322 M300 52 H316" stroke="#24342B" strokeWidth="2" strokeLinecap="round" />

        {/* Floor */}
        <rect y="180" width="360" height="30" fill="#101713" />
        <line x1="0" y1="180" x2="360" y2="180" stroke="#24342B" strokeWidth="1" />

        {/* Bed headboard, mattress, blanket */}
        <rect x="36" y="74" width="22" height="106" rx="5" fill="#141D18" stroke="#24342B" strokeWidth="1.5" />
        <rect x="54" y="138" width="210" height="42" rx="6" fill="#141D18" stroke="#24342B" strokeWidth="1.5" />
        <rect x="58" y="128" width="202" height="22" rx="8" fill="#101713" stroke="#24342B" strokeWidth="1.2" />
        {/* Blanket fold */}
        <path d="M130 130 C160 124 218 124 260 134 V156 H130 Z" fill="#0A9F6B" opacity="0.28" stroke="#0A9F6B" strokeWidth="1" />
        {/* Pillow */}
        <rect x="62" y="96" width="34" height="34" rx="10" fill="#24342B" />

        {/* Woman seated on bed */}
        {/* Torso */}
        <path d="M96 104 C96 90 126 90 128 106 L132 138 H92 Z" fill="#141D18" stroke="#24342B" strokeWidth="1.4" />
        <path d="M104 98 L114 114 L122 98" stroke="#00C982" strokeWidth="1.4" fill="none" />
        {/* Hair & head */}
        <g className="nx-head-nod">
          <path d="M96 62 C94 82 100 94 112 94 C124 94 128 80 126 62 C122 50 100 50 96 62 Z" fill="#101713" stroke="#24342B" strokeWidth="1" />
          <circle cx="114" cy="70" r="14" fill="#F5F7F5" />
          <path d="M100 66 C106 54 122 56 127 65 C119 61 107 62 100 66 Z" fill="#080C0A" />
          <circle cx="120" cy="69" r="1.5" fill="#080C0A" />
          {/* Satisfied subtle smile */}
          <path d="M117 75 Q121 78.5 124 75" stroke="#080C0A" strokeWidth="1.2" strokeLinecap="round" fill="none" />
        </g>

        {/* Arm holding smartphone */}
        <path d="M122 108 L152 114 L164 102" stroke="#98A69E" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <g className="nx-float-slow">
          <rect x="160" y="84" width="16" height="28" rx="3" fill="#080C0A" stroke="#00C982" strokeWidth="1.4" />
          <rect x="163" y="89" width="10" height="16" rx="1" fill="#00C982" opacity="0.22" />
        </g>

        {/* Floating product comparison cards */}
        <g className="nx-card-rise-1">
          <rect x="192" y="34" width="76" height="44" rx="5" fill="#141D18" stroke="#00C982" strokeWidth="1.3" />
          <rect x="200" y="42" width="20" height="20" rx="3" fill="#00C982" opacity="0.22" />
          <path d="M206 52 L210 56 L216 48" stroke="#00C982" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="226" y="44" width="32" height="4" rx="2" fill="#F5F7F5" />
          <rect x="226" y="53" width="24" height="4" rx="2" fill="#00C982" />
          <rect x="226" y="62" width="18" height="3" rx="1.5" fill="#98A69E" opacity="0.6" />
        </g>

        <g className="nx-card-rise-2">
          <rect x="206" y="86" width="70" height="34" rx="5" fill="#101713" stroke="#24342B" strokeWidth="1.2" />
          <rect x="214" y="95" width="34" height="4" rx="2" fill="#98A69E" opacity="0.7" />
          <rect x="214" y="104" width="22" height="4" rx="2" fill="#F4B942" />
          <rect x="252" y="95" width="16" height="14" rx="2" fill="#141D18" stroke="#24342B" strokeWidth="1" />
        </g>
      </svg>
    </div>
    <figcaption className="flex flex-col gap-1.5 min-w-0">
      <span className="text-xs font-medium text-[var(--nx-emerald)]">Shopping Calculator</span>
      <p className="text-base font-semibold tracking-tight text-[var(--nx-text)]">
        Find quality products at the right price.
      </p>
      <p className="text-sm text-[var(--nx-text-secondary)] max-w-prose">
        Compare real, budget-matched products from official retailers in your country with live source verification—no coupon clutter or fabricated prices.
      </p>
    </figcaption>
  </figure>
);

/**
 * Animation 03 — INVESTMENT
 * Professional investor standing in office next to a large whiteboard with financial charts.
 */
export const InvestmentScene: React.FC<SceneProps> = ({ className = '' }) => (
  <figure className={`flex flex-col sm:flex-row items-center gap-5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-4 sm:p-5 ${className}`}>
    <div className="w-full max-w-[260px] shrink-0 overflow-hidden rounded-lg border border-[#24342B] bg-[#080C0A]">
      <svg viewBox="0 0 360 210" fill="none" xmlns="http://www.w3.org/2000/svg" className="block w-full h-auto" role="img" aria-label="Investor analyzing financial charts on an office whiteboard">
        <rect width="360" height="210" fill="#080C0A" />
        {/* Floor */}
        <rect y="182" width="360" height="28" fill="#101713" />
        <line x1="0" y1="182" x2="360" y2="182" stroke="#24342B" strokeWidth="1" />

        {/* Large Office Whiteboard */}
        <rect x="134" y="24" width="194" height="114" rx="6" fill="#141D18" stroke="#24342B" strokeWidth="2" />
        <rect x="144" y="34" width="174" height="94" rx="3" fill="#101713" />
        {/* Stand legs */}
        <line x1="160" y1="138" x2="148" y2="182" stroke="#24342B" strokeWidth="4" strokeLinecap="round" />
        <line x1="302" y1="138" x2="314" y2="182" stroke="#24342B" strokeWidth="4" strokeLinecap="round" />

        {/* Subtle grid lines on whiteboard */}
        <line x1="154" y1="62" x2="308" y2="62" stroke="#24342B" strokeWidth="0.8" strokeDasharray="3 3" />
        <line x1="154" y1="86" x2="308" y2="86" stroke="#24342B" strokeWidth="0.8" strokeDasharray="3 3" />
        <line x1="154" y1="110" x2="308" y2="110" stroke="#24342B" strokeWidth="1" />

        {/* Animated chart bars */}
        <rect x="164" y="88" width="14" height="22" rx="2" fill="#24342B" className="nx-bar-grow" />
        <rect x="186" y="76" width="14" height="34" rx="2" fill="#0A9F6B" className="nx-bar-grow" style={{ animationDelay: '0.3s' }} />
        <rect x="208" y="64" width="14" height="46" rx="2" fill="#00C982" className="nx-bar-grow" style={{ animationDelay: '0.6s' }} />
        <rect x="230" y="72" width="14" height="38" rx="2" fill="#F4B942" className="nx-bar-grow" style={{ animationDelay: '0.9s' }} />

        {/* Trend line */}
        <path
          d="M164 84 L193 70 L215 56 L237 64 L266 48 L296 42"
          stroke="#00C982"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="296" cy="42" r="3.5" fill="#00C982" />

        {/* Diversification donut chart sketch on whiteboard */}
        <circle cx="282" cy="86" r="16" stroke="#24342B" strokeWidth="5" />
        <path d="M282 70 A16 16 0 0 1 298 86" stroke="#00C982" strokeWidth="5" strokeLinecap="round" />
        <path d="M298 86 A16 16 0 0 1 278 101" stroke="#F4B942" strokeWidth="5" strokeLinecap="round" />

        {/* Minimalist potted plant on left */}
        <rect x="26" y="156" width="22" height="26" rx="3" fill="#141D18" stroke="#24342B" strokeWidth="1.2" />
        <path d="M37 156 C30 140 22 134 26 122 C32 130 37 142 37 156 Z" fill="#0A9F6B" />
        <path d="M37 156 C44 138 52 132 49 118 C42 128 38 142 37 156 Z" fill="#00C982" opacity="0.85" />

        {/* Standing professional investor */}
        {/* Legs */}
        <rect x="74" y="128" width="11" height="54" rx="4" fill="#141D18" stroke="#24342B" strokeWidth="1" />
        <rect x="90" y="128" width="11" height="54" rx="4" fill="#141D18" stroke="#24342B" strokeWidth="1" />
        {/* Blazer torso */}
        <path d="M68 82 C68 72 106 72 106 82 L104 132 H70 Z" fill="#141D18" stroke="#24342B" strokeWidth="1.4" />
        <path d="M82 78 L87 98 L92 78" stroke="#F5F7F5" strokeWidth="1.4" fill="none" />
        {/* Animated pointing arm */}
        <g className="nx-arm-point">
          <path d="M100 88 L138 78 L156 68" stroke="#98A69E" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <circle cx="158" cy="67" r="4" fill="#F5F7F5" />
          <line x1="158" y1="67" x2="174" y2="61" stroke="#00C982" strokeWidth="2" strokeLinecap="round" />
        </g>
        {/* Head */}
        <g className="nx-head-nod">
          <rect x="82" y="65" width="9" height="10" rx="4" fill="#98A69E" />
          <circle cx="87" cy="52" r="14" fill="#F5F7F5" />
          <path d="M74 49 C76 36 98 35 101 49 C95 43 81 43 74 49 Z" fill="#080C0A" />
          <circle cx="93" cy="52" r="1.5" fill="#080C0A" />
          <path d="M90 58 Q94 60 97 57.5" stroke="#080C0A" strokeWidth="1.2" strokeLinecap="round" fill="none" />
        </g>
      </svg>
    </div>
    <figcaption className="flex flex-col gap-1.5 min-w-0">
      <span className="text-xs font-medium text-[var(--nx-emerald)]">Investment Calculator</span>
      <p className="text-base font-semibold tracking-tight text-[var(--nx-text)]">
        Make informed financial decisions.
      </p>
      <p className="text-sm text-[var(--nx-text-secondary)] max-w-prose">
        Explore Stocks, ETFs, Mutual Funds, Gold, and Cryptocurrency with balanced risk profiles, side-by-side comparison, and an educational research assistant.
      </p>
    </figcaption>
  </figure>
);
