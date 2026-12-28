import React, { useCallback, useId, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  InvestmentCalculatorEmblem,
  MoneyCalculatedEmblem,
  ShoppingCalculatorEmblem,
} from '../icons/OptionEmblems';

export interface OptionMotionProps {
  variant?: 'compact' | 'stage';
  active?: boolean;
  className?: string;
}

interface VectorStageShellProps {
  variant: 'compact' | 'stage';
  stageHeightClass: string;
  bgClass: string;
  borderGradient: string;
  glareGradient: string;
  gridColor: string;
  cornerBadge?: React.ReactNode;
  className?: string;
  ariaLabel: string;
  children: React.ReactNode;
}

/**
 * Shared flat editorial motion shell (ZERO AI 3D images).
 * Calm, balanced 60fps CSS/SVG motion with crisp geometry and zero distortion.
 */
const VectorStageShell: React.FC<VectorStageShellProps> = ({
  variant,
  stageHeightClass,
  bgClass,
  borderGradient,
  glareGradient,
  gridColor,
  cornerBadge,
  className = '',
  ariaLabel,
  children,
}) => {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const isStage = variant === 'stage';

  const handleMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = frameRef.current;
    if (!el || e.pointerType !== 'mouse') return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 100;
    const ny = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--nx-gx', `${nx.toFixed(1)}%`);
    el.style.setProperty('--nx-gy', `${ny.toFixed(1)}%`);
    el.style.setProperty('--nx-glare', '1');
  }, []);

  const handleLeave = useCallback(() => {
    const el = frameRef.current;
    if (!el) return;
    el.style.setProperty('--nx-glare', '0');
  }, []);

  return (
    <div
      ref={frameRef}
      role="img"
      aria-label={ariaLabel}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`relative overflow-hidden select-none ${
        isStage
          ? `w-full rounded-2xl p-[1px] ${stageHeightClass} shadow-[0_20px_48px_rgba(0,0,0,0.48)]`
          : 'h-full w-full'
      } ${className}`}
      style={{
        ['--nx-gx' as string]: '50%',
        ['--nx-gy' as string]: '35%',
        ['--nx-glare' as string]: '0',
      }}
    >
      {isStage && (
        <span
          aria-hidden="true"
          className="nx-border-sweep pointer-events-none absolute -inset-[85%] opacity-55"
          style={{ background: borderGradient }}
        />
      )}

      <div
        className={`relative h-full w-full overflow-hidden ${bgClass} ${
          isStage ? 'rounded-[15px]' : ''
        }`}
      >
        {/* Subtle hairline dot grid */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage: `radial-gradient(${gridColor} 1px, transparent 1px)`,
            backgroundSize: isStage ? '24px 24px' : '16px 16px',
          }}
        />

        {children}

        {/* Gentle mouse-follow sheen */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500 mix-blend-screen"
          style={{
            opacity: 'var(--nx-glare)',
            background: glareGradient,
          }}
        />

        {/* Quiet bottom scrim for compact quick-action titles */}
        {!isStage && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#05080D]/95 via-[#05080D]/55 to-transparent"
          />
        )}

        {cornerBadge && (
          <div
            className={`pointer-events-none absolute z-10 ${
              isStage ? 'left-3.5 top-3.5' : 'left-2.5 top-2.5'
            }`}
          >
            {cornerBadge}
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * 1. MONEY CALCULATED — Emerald & Deep Teal (#34E89E / #2DD4BF)
 * Fixed design:
 *  - Perfectly centered outer tick ring (no off-center wobble!)
 *  - Static crisp donut arcs (calm & trustworthy, never dizzy-spinning)
 *  - Smooth slow cashflow wave with exact pathLength="100" highlight glide
 *  - Clean unobstructed spacing for balance ledger panel and symbols
 */
export const CalculateLiveMotion: React.FC<OptionMotionProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const isStage = variant === 'stage';
  const prefersReduced = useReducedMotion();
  const uid = useId().replace(/:/g, '');

  return (
    <VectorStageShell
      variant={variant}
      ariaLabel="Money Calculated animated emerald and teal precision balance visual"
      stageHeightClass="h-[196px] sm:h-[228px]"
      bgClass="bg-[linear-gradient(145deg,#071918_0%,#051011_60%,#040A0C_100%)]"
      borderGradient="conic-gradient(from 0deg, transparent 0deg, rgba(52,232,158,0.8) 55deg, rgba(45,212,191,0.6) 110deg, transparent 165deg, transparent 360deg)"
      glareGradient="radial-gradient(240px circle at var(--nx-gx) var(--nx-gy), rgba(52, 232, 158, 0.2), rgba(45, 212, 191, 0.08) 50%, transparent 72%)"
      gridColor="rgba(52,232,158,0.22)"
      cornerBadge={
        <MoneyCalculatedEmblem badge animated={!prefersReduced} size={isStage ? 32 : 24} />
      }
      className={className}
    >
      {/* Calm ambient glow pools */}
      <span
        aria-hidden="true"
        className="nx-ambient-breathe pointer-events-none absolute -left-10 -top-10 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(52,232,158,0.18),transparent_70%)]"
      />
      <span
        aria-hidden="true"
        className="nx-ambient-breathe pointer-events-none absolute -bottom-12 right-0 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(45,212,191,0.16),transparent_70%)]"
        style={{ animationDelay: '-6s' }}
      />

      {/* Calm flowing bottom cashflow waveform (exact pathLength=100, zero jumping) */}
      <svg
        viewBox="0 0 360 110"
        preserveAspectRatio="none"
        className={`pointer-events-none absolute inset-x-0 bottom-0 w-full ${
          isStage ? 'h-[36%]' : 'h-[40%]'
        }`}
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`mc-area-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34E89E" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#0D9488" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 78 C60 72, 92 42, 148 52 C204 62, 234 26, 288 40 C322 48, 344 34, 360 36 L360 110 L0 110 Z"
          fill={`url(#mc-area-${uid})`}
        />
        <path
          d="M0 78 C60 72, 92 42, 148 52 C204 62, 234 26, 288 40 C322 48, 344 34, 360 36"
          stroke="#34E89E"
          strokeOpacity="0.45"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          pathLength="100"
          d="M0 78 C60 72, 92 42, 148 52 C204 62, 234 26, 288 40 C322 48, 344 34, 360 36"
          stroke="#A7F3D0"
          strokeWidth="2.4"
          strokeLinecap="round"
          className="nx-comet-path"
        />
      </svg>

      {isStage ? (
        <div className="relative z-[2] flex h-full w-full items-center justify-between gap-4 px-5 pt-11 pb-5 sm:px-7">
          {/* Left: Perfectly centered steady donut ring + slow outer tick dial */}
          <div className="relative flex h-[126px] w-[126px] shrink-0 items-center justify-center sm:h-[138px] sm:w-[138px]">
            <svg viewBox="0 0 140 140" className="h-full w-full" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id={`mc-arc-${uid}`} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#A7F3D0" />
                  <stop offset="100%" stopColor="#34E89E" />
                </linearGradient>
              </defs>
              {/* Perfectly symmetric centered outer ticks rotating serenely */}
              <circle
                cx="70"
                cy="70"
                r="62"
                stroke="#34E89E"
                strokeOpacity="0.28"
                strokeWidth="1.2"
                strokeDasharray="2 7"
                className="nx-ring-ccw"
                style={{ transformOrigin: '70px 70px' }}
              />
              <circle cx="70" cy="70" r="46" stroke="#133330" strokeWidth="9" />
              {/* Static crisp balanced segments (zero dizzy spinning!) */}
              <circle
                cx="70"
                cy="70"
                r="46"
                stroke={`url(#mc-arc-${uid})`}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray="124 165"
                strokeDashoffset="22"
                transform="rotate(-90 70 70)"
                className="nx-emblem-pulse"
              />
              <circle
                cx="70"
                cy="70"
                r="46"
                stroke="#2DD4BF"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray="72 217"
                strokeDashoffset="-114"
                transform="rotate(-90 70 70)"
              />
              <circle
                cx="70"
                cy="70"
                r="46"
                stroke="#0F766E"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray="46 243"
                strokeDashoffset="-200"
                transform="rotate(-90 70 70)"
              />
              <circle cx="70" cy="70" r="33" stroke="#34E89E" strokeOpacity="0.18" strokeWidth="1" />
            </svg>
            <div className="absolute flex flex-col items-center justify-center text-center">
              <span className="font-mono-num text-[17px] font-bold tracking-tight text-[#ECFDF5]">
                100%
              </span>
              <span className="text-[9.5px] font-medium text-[#6EE7B7]">Balanced</span>
            </div>
          </div>

          {/* Right: Clean, readable flat ledger summary card */}
          <div className="flex flex-1 max-w-[216px] flex-col gap-2.5 rounded-xl border border-[#34E89E]/22 bg-[#041112]/86 p-3.5 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold text-[#ECFDF5]">Monthly Balance</span>
              <span className="font-mono-num text-[9.5px] text-[#6EE7B7]">Σ Live</span>
            </div>
            {[
              { label: 'Income', pct: '88%', color: 'from-[#10B981] to-[#67FFD0]', delay: '0s' },
              { label: 'Expenses', pct: '56%', color: 'from-[#0D9488] to-[#2DD4BF]', delay: '1.2s' },
              { label: 'Savings', pct: '72%', color: 'from-[#059669] to-[#A7F3D0]', delay: '2.4s' },
            ].map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex items-center justify-between text-[9.5px] text-[#99C7C0]">
                  <span>{row.label}</span>
                  <span className="font-mono-num text-[#ECFDF5]">{row.pct}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0E2625]">
                  <span
                    className={`nx-bar-shift block h-full rounded-full bg-gradient-to-r ${row.color}`}
                    style={{ width: row.pct, animationDelay: row.delay }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Subtle clean corner arithmetic glyphs in open margin */}
          <span
            aria-hidden="true"
            className="nx-sym-drift pointer-events-none absolute right-4 top-3 font-mono-num text-xs font-medium text-[#6EE7B7]/60"
          >
            + − =
          </span>
        </div>
      ) : (
        /* Compact Home Card: crisp, serene balance ring + subtle bars (no clutter!) */
        <div className="relative z-[2] flex h-full w-full flex-col items-center justify-center pb-8 pt-4">
          <div className="relative flex h-[64px] w-[64px] items-center justify-center sm:h-[78px] sm:w-[78px]">
            <svg viewBox="0 0 100 100" className="h-full w-full" fill="none" aria-hidden="true">
              <circle
                cx="50"
                cy="50"
                r="44"
                stroke="#34E89E"
                strokeOpacity="0.28"
                strokeWidth="1.2"
                strokeDasharray="2.5 5.5"
                className="nx-ring-ccw"
                style={{ transformOrigin: '50px 50px' }}
              />
              <circle cx="50" cy="50" r="32" stroke="#11312F" strokeWidth="6.5" />
              <circle
                cx="50"
                cy="50"
                r="32"
                stroke="#34E89E"
                strokeWidth="6.5"
                strokeLinecap="round"
                strokeDasharray="92 110"
                transform="rotate(-90 50 50)"
              />
              <circle
                cx="50"
                cy="50"
                r="32"
                stroke="#2DD4BF"
                strokeWidth="6.5"
                strokeLinecap="round"
                strokeDasharray="54 148"
                strokeDashoffset="-106"
                transform="rotate(-90 50 50)"
              />
            </svg>
            <span className="absolute font-mono-num text-[11px] font-bold text-[#ECFDF5] sm:text-xs">
              +Σ
            </span>
          </div>
          <div className="mt-2.5 flex items-end gap-1">
            {[0.55, 0.85, 0.68, 1, 0.78].map((mul, idx) => (
              <span
                key={idx}
                className="nx-bar-cascade w-[3px] rounded-full bg-gradient-to-t from-[#0D9488] via-[#34E89E] to-[#ECFDF5]"
                style={{ height: `${Math.round(mul * 14)}px`, animationDelay: `${idx * 0.7}s` }}
              />
            ))}
          </div>
        </div>
      )}
    </VectorStageShell>
  );
};

/**
 * 2. SHOPPING CALCULATOR — Sapphire Azure & Sky Blue (#38BDF8 / #60A5FA / #2563EB)
 * Clean, properly proportioned, zero clipping in BOTH compact and stage views:
 *  - Stage: roomy 232–248px height housing a crisp 3-row smart list card with
 *    generous vertical margins and zero overlap with the corner logo.
 *  - Calm moving effect: soft sequential checkmark pulses (Row 1 → 2 → 3) +
 *    gentle horizontal shimmer gliding across the Auto Total budget bar +
 *    one slow ambient sapphire halo ring behind the card.
 */
export const DiscountLiveMotion: React.FC<OptionMotionProps> = ({
  variant = 'compact',
  active = false,
  className = '',
}) => {
  const isStage = variant === 'stage';
  const prefersReduced = useReducedMotion();

  const items = [
    { name: 'Rice · 5 kg', w: '82%', tag: 'Best Value', delay: '0s' },
    { name: 'Cooking Oil · 2 L', w: '66%', tag: 'Quality 4.7', delay: '1.8s' },
    { name: 'Vegetables · 3 kg', w: '54%', tag: 'Local Pick', delay: '3.6s' },
  ];

  const motes = isStage
    ? [
        { left: '12%', bottom: '18%', size: 4, delay: '0s', color: '#7DD3FC' },
        { left: '22%', bottom: '12%', size: 3, delay: '2.4s', color: '#38BDF8' },
        { left: '78%', bottom: '20%', size: 4, delay: '1.2s', color: '#BAE6FD' },
        { left: '88%', bottom: '14%', size: 3, delay: '3.6s', color: '#60A5FA' },
        { left: '50%', bottom: '10%', size: 3, delay: '4.8s', color: '#7DD3FC' },
      ]
    : [
        { left: '18%', bottom: '28%', size: 3, delay: '0s', color: '#7DD3FC' },
        { left: '82%', bottom: '26%', size: 3, delay: '2.6s', color: '#BAE6FD' },
      ];

  return (
    <VectorStageShell
      variant={variant}
      ariaLabel="Shopping Calculator animated sapphire blue smart grocery list and auto total"
      stageHeightClass="h-[228px] sm:h-[248px]"
      bgClass="bg-[linear-gradient(145deg,#081833_0%,#061023_60%,#040915_100%)]"
      borderGradient="conic-gradient(from 0deg, transparent 0deg, rgba(56,189,248,0.82) 55deg, rgba(37,99,235,0.62) 110deg, transparent 165deg, transparent 360deg)"
      glareGradient="radial-gradient(240px circle at var(--nx-gx) var(--nx-gy), rgba(56, 189, 248, 0.22), rgba(37, 99, 235, 0.08) 50%, transparent 72%)"
      gridColor="rgba(56,189,248,0.22)"
      cornerBadge={
        <ShoppingCalculatorEmblem badge animated={!prefersReduced} size={isStage ? 32 : 24} />
      }
      className={className}
    >
      {/* Calm sapphire glow pools */}
      <span
        aria-hidden="true"
        className="nx-ambient-breathe pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.24),transparent_70%)]"
      />
      <span
        aria-hidden="true"
        className="nx-ambient-breathe pointer-events-none absolute -bottom-12 -left-6 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(37,99,235,0.22),transparent_70%)]"
        style={{ animationDelay: '-6s' }}
      />

      {/* Gentle rising sapphire sparkles for natural living motion */}
      {!prefersReduced &&
        motes.map((m, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            className="nx-inv-spark-rise pointer-events-none absolute rounded-full"
            style={{
              left: m.left,
              bottom: m.bottom,
              width: m.size,
              height: m.size,
              backgroundColor: m.color,
              boxShadow: `0 0 8px ${m.color}`,
              animationDelay: m.delay,
            }}
          />
        ))}

      {/* Soft slow sapphire halo ring behind card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
      >
        <span
          className={`block rounded-full border border-[#38BDF8]/28 ${
            active ? 'nx-radar-wave-fast' : 'nx-radar-wave'
          } ${isStage ? 'h-48 w-48' : 'h-20 w-20'}`}
        />
      </div>

      {isStage ? (
        /* Stage mode: generous padding, gently floating 3-row smart list card with ZERO clipping */
        <div className="relative z-[2] flex h-full w-full items-center justify-center px-5 py-6 sm:px-8">
          <div
            className={`${
              prefersReduced ? '' : 'nx-shop-float'
            } w-full max-w-[330px] rounded-2xl border border-[#38BDF8]/30 bg-[#051126]/92 px-4 py-3.5 shadow-[0_14px_34px_rgba(2,8,24,0.58)] backdrop-blur-md`}
          >
            <div className="mb-2.5 flex items-center justify-between border-b border-[#38BDF8]/15 pb-2">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#38BDF8] shadow-[0_0_8px_#38BDF8] nx-emblem-pulse" />
                <span className="text-[11px] font-semibold text-[#E0F2FE]">Smart Shopping List</span>
              </div>
              <span className="font-mono-num text-[10px] font-medium text-[#7DD3FC]">
                {items.length} items
              </span>
            </div>

            <div className="space-y-2.5">
              {items.map((item) => (
                <div
                  key={item.name}
                  className={`${prefersReduced ? '' : 'nx-shop-row-pulse'} flex items-center gap-2.5`}
                  style={{ animationDelay: item.delay }}
                >
                  <span
                    className="nx-shop-check-cycle flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[#38BDF8]/20 text-[#7DD3FC] ring-1 ring-[#38BDF8]/55"
                    style={{ animationDelay: item.delay }}
                  >
                    <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="none" aria-hidden="true">
                      <path
                        d="M2.5 6.2L5 8.7L9.6 3.5"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="truncate font-medium text-[#E0F2FE]">{item.name}</span>
                      <span className="shrink-0 text-[#7DD3FC]">{item.tag}</span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-[#0C2144]">
                      <span
                        className={`${
                          prefersReduced ? '' : 'nx-shop-bar-breathe'
                        } block h-full rounded-full bg-gradient-to-r from-[#2563EB] via-[#38BDF8] to-[#BAE6FD]`}
                        style={{ width: item.w, animationDelay: item.delay }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center gap-3 border-t border-[#38BDF8]/15 pt-2.5">
              <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-[#0D2347]">
                <div
                  className={`${
                    prefersReduced ? '' : 'nx-shop-bar-breathe'
                  } h-full w-[84%] rounded-full bg-gradient-to-r from-[#2563EB] via-[#38BDF8] to-[#BAE6FD]`}
                />
                {!prefersReduced && (
                  <span
                    aria-hidden="true"
                    className="nx-shimmer-glide pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/60 to-transparent"
                  />
                )}
              </div>
              <span className="shrink-0 font-mono-num text-[10px] font-semibold text-[#BAE6FD]">
                Auto Total
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* Compact Home Card: crisp miniature 3-row list with gentle floating & bar breathing */
        <div className="pointer-events-none absolute inset-x-0 top-9 bottom-12 z-[2] flex items-center justify-center px-3">
          <div
            className={`${
              prefersReduced ? '' : 'nx-shop-float'
            } w-full max-w-[92px] rounded-xl border border-[#38BDF8]/32 bg-[#051126]/92 p-2 shadow-[0_8px_20px_rgba(2,8,24,0.52)]`}
          >
            <div className="space-y-1.5">
              {items.map((item, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <span
                    className="nx-shop-check-cycle block h-2 w-2 shrink-0 rounded-full bg-[#38BDF8]"
                    style={{ animationDelay: `${idx * 1.8}s` }}
                  />
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#0D2347]">
                    <span
                      className={`${
                        prefersReduced ? '' : 'nx-shop-bar-breathe'
                      } block h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#BAE6FD]`}
                      style={{ width: item.w, animationDelay: `${idx * 1.8}s` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-[#0D2347]">
              <div
                className={`${
                  prefersReduced ? '' : 'nx-shop-bar-breathe'
                } h-full w-[84%] rounded-full bg-gradient-to-r from-[#2563EB] via-[#38BDF8] to-[#E0F2FE]`}
              />
              {!prefersReduced && (
                <span
                  aria-hidden="true"
                  className="nx-shimmer-glide pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/60 to-transparent"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </VectorStageShell>
  );
};

/**
 * 3. INVESTMENT CALCULATOR — Champagne Gold & Warm Amber (#FBBF24 / #F59E0B / #FEF3C7)
 * Fixed design:
 *  - ZERO SVG aspect-ratio squishing! Milestone circles are crisp HTML elements!
 *  - Compound Index gauge sits cleanly on the TOP-LEFT beside the emblem, leaving
 *    the TOP-RIGHT completely open for the soaring curve apex (zero collision!)
 *  - Stepped growth bars sit harmoniously UNDER the curve with matching horizontal positions
 *  - Calm, majestic luxury wealth-tech speeds (7.5s comet, 10.5s gauge, 9.5s sparks)
 */
export const InvestmentLiveMotion: React.FC<OptionMotionProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const isStage = variant === 'stage';
  const uid = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();

  // Unified bar heights positioned harmoniously BELOW the exponential curve
  const bars = [
    { left: 10, pct: 18 },
    { left: 23, pct: 23 },
    { left: 36, pct: 29 },
    { left: 49, pct: 37 },
    { left: 62, pct: 47 },
    { left: 75, pct: 58 },
    { left: 88, pct: 70 },
  ];

  // Exact SVG curve milestone points expressed in % so HTML circles stay 100% round!
  const milestones = isStage
    ? [
        { left: '34%', bottom: '28%', label: '3Y' },
        { left: '63%', bottom: '49%', label: '5Y' },
        { left: '91%', bottom: '81%', label: '10Y', apex: true },
      ]
    : [
        { left: '62%', bottom: '47%', label: '' },
        { left: '90%', bottom: '77%', label: '', apex: true },
      ];

  const diamonds = isStage
    ? [
        { left: '22%', bottom: '24%', size: 7, delay: '0s' },
        { left: '48%', bottom: '36%', size: 6, delay: '2.2s' },
        { left: '72%', bottom: '52%', size: 7, delay: '4.4s' },
        { left: '84%', bottom: '68%', size: 5.5, delay: '6.6s' },
      ]
    : [
        { left: '36%', bottom: '42%', size: 5, delay: '0s' },
        { left: '74%', bottom: '56%', size: 6, delay: '3.5s' },
      ];

  return (
    <VectorStageShell
      variant={variant}
      ariaLabel="Investment Calculator animated champagne gold compound growth curve and risk gauge"
      stageHeightClass="h-[208px] sm:h-[248px]"
      bgClass="bg-[linear-gradient(145deg,#1B1308_0%,#110C06_58%,#090705_100%)]"
      borderGradient="conic-gradient(from 0deg, transparent 0deg, rgba(251,191,36,0.82) 55deg, rgba(217,119,6,0.6) 110deg, transparent 165deg, transparent 360deg)"
      glareGradient="radial-gradient(240px circle at var(--nx-gx) var(--nx-gy), rgba(251, 191, 36, 0.2), rgba(217, 119, 6, 0.08) 50%, transparent 72%)"
      gridColor="rgba(251,191,36,0.18)"
      cornerBadge={
        <InvestmentCalculatorEmblem badge animated={!prefersReduced} size={isStage ? 32 : 24} />
      }
      className={className}
    >
      {/* Calm warm champagne halo pools */}
      <span
        aria-hidden="true"
        className="nx-ambient-breathe pointer-events-none absolute -top-10 right-2 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.2),transparent_70%)]"
      />
      <span
        aria-hidden="true"
        className="nx-ambient-breathe pointer-events-none absolute -bottom-12 left-4 h-40 w-40 rounded-full bg-[radial-gradient(circle,rgba(217,119,6,0.18),transparent_70%)]"
        style={{ animationDelay: '-6s' }}
      />

      {/* Compound Index Gauge placed cleanly on LEFT (never collides with curve apex!) */}
      {isStage && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-14 top-3.5 z-[3] flex items-center gap-2.5 rounded-xl border border-[#FBBF24]/22 bg-[#120C05]/86 px-3 py-1.5 backdrop-blur-md"
        >
          <svg viewBox="0 0 64 36" className="h-[24px] w-[42px]" fill="none">
            <path
              d="M6 32 A 26 26 0 0 1 58 32"
              stroke="#3B290E"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M6 32 A 26 26 0 0 1 32 6"
              stroke="#D97706"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M32 6 A 26 26 0 0 1 58 32"
              stroke="#FBBF24"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <g className="nx-gauge-sweep">
              <line
                x1="32"
                y1="32"
                x2="32"
                y2="11"
                stroke="#FEF3C7"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
            <circle cx="32" cy="32" r="2.8" fill="#FBBF24" />
          </svg>
          <div className="leading-tight">
            <p className="text-[10px] font-semibold text-[#FEF3C7]">Compound Index</p>
            <p className="font-mono-num text-[9px] text-[#FDE68A]/80">Balanced → Growth</p>
          </div>
        </div>
      )}

      {/* Plot area container */}
      <div
        className={`pointer-events-none absolute inset-x-0 ${
          isStage ? 'bottom-6 top-11' : 'bottom-12 top-9'
        }`}
      >
        {/* Stepped flat bars aligned neatly below the compounding curve */}
        {bars.map((b, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            className={`nx-bar-cascade absolute bottom-0 -translate-x-1/2 rounded-t-[3px] bg-gradient-to-t from-[#78350F]/35 via-[#D97706]/42 to-[#FBBF24]/60 ${
              isStage ? 'w-[12px] sm:w-[16px]' : 'w-[5px]'
            }`}
            style={{
              left: `${b.left}%`,
              height: `${b.pct}%`,
              animationDelay: `${idx * 0.55}s`,
            }}
          />
        ))}

        {/* Fine horizontal gridlines + compounding curve SVG (NO circles inside to prevent distortion!) */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`ic-area-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.22" />
              <stop offset="70%" stopColor="#D97706" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#090705" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`ic-line-${uid}`} x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#B45309" />
              <stop offset="50%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#FEF3C7" />
            </linearGradient>
          </defs>

          {[25, 50, 75].map((y) => (
            <line
              key={y}
              x1="0"
              y1={y}
              x2="100"
              y2={y}
              stroke="#FBBF24"
              strokeOpacity="0.1"
              strokeWidth="0.6"
              vectorEffect="non-scaling-stroke"
              strokeDasharray="3 6"
            />
          ))}

          {/* Soft gradient fill under curve */}
          <path
            d="M 8 88 C 28 84, 48 70, 63 51 C 74 37, 83 28, 91 19 L 91 100 L 8 100 Z"
            fill={`url(#ic-area-${uid})`}
          />

          {/* Conservative dashed principal baseline */}
          <path
            d="M 8 88 Q 50 76, 91 60"
            stroke="#FDE68A"
            strokeOpacity="0.32"
            strokeWidth="1.2"
            vectorEffect="non-scaling-stroke"
            strokeDasharray="4 6"
            strokeLinecap="round"
          />

          {/* Exponential compounding main trajectory */}
          <path
            d="M 8 88 C 28 84, 48 70, 63 51 C 74 37, 83 28, 91 19"
            stroke={`url(#ic-line-${uid})`}
            strokeWidth={isStage ? '2.6' : '2.2'}
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
          />

          {/* Silky slow traveling highlight pulse using exact pathLength="100" */}
          <path
            pathLength="100"
            d="M 8 88 C 28 84, 48 70, 63 51 C 74 37, 83 28, 91 19"
            stroke="#FFFFFF"
            strokeWidth={isStage ? '3' : '2.4'}
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            className="nx-comet-path"
          />
        </svg>

        {/* Crisp HTML milestone circles — guaranteed 100% ROUND on every viewport! */}
        {milestones.map((m, idx) => (
          <div
            key={idx}
            className="pointer-events-none absolute -translate-x-1/2 translate-y-1/2"
            style={{ left: m.left, bottom: m.bottom }}
          >
            {m.apex && (
              <span className="nx-radar-wave absolute inset-0 block rounded-full border border-[#FEF3C7]/65" />
            )}
            <span
              className={`relative block rounded-full border-2 border-[#FEF3C7] bg-[#120C05] shadow-[0_0_10px_rgba(251,191,36,0.65)] ${
                m.apex
                  ? isStage
                    ? 'h-3.5 w-3.5 bg-[#FEF3C7]'
                    : 'h-2.5 w-2.5 bg-[#FEF3C7]'
                  : isStage
                  ? 'h-2.5 w-2.5'
                  : 'h-2 w-2'
              }`}
            />
          </div>
        ))}
      </div>

      {/* Crisp bottom horizon axis labels (stage view only) */}
      {isStage && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-1.5 flex items-center justify-between px-6 font-mono-num text-[9px] text-[#FDE68A]/65"
        >
          <span>1Y</span>
          <span>3Y</span>
          <span>5Y</span>
          <span>10Y</span>
        </div>
      )}

      {/* Calm drifting 4-point gold diamond accents */}
      {diamonds.map((d, idx) => (
        <svg
          key={idx}
          viewBox="0 0 12 12"
          aria-hidden="true"
          className="nx-inv-spark-rise pointer-events-none absolute"
          style={{
            left: d.left,
            bottom: d.bottom,
            width: `${d.size}px`,
            height: `${d.size}px`,
            animationDelay: d.delay,
          }}
        >
          <path d="M6 0L7.5 4.5L12 6L7.5 7.5L6 12L4.5 7.5L0 6L4.5 4.5Z" fill="#FEF3C7" />
        </svg>
      ))}
    </VectorStageShell>
  );
};
