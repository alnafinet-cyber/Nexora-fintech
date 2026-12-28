import React, { useEffect, useId, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import cityMorningImg from '../../assets/images/nexora_city_morning_1798361292141.jpg';
import cityAfternoonImg from '../../assets/images/nexora_city_afternoon_1798361283710.jpg';
import cityEveningImg from '../../assets/images/nexora_city_evening_1798361288865.jpg';
import cityNightImg from '../../assets/images/nexora_city_night_1798361286398.jpg';

export type HeroTimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

const STALE_SESSION_KEY = 'nexora_hero_city_variant_v2';
const STALE_ROTATION_KEY = 'nexora_hero_city_last_idx_v2';

/**
 * Resolves the hero time-of-day scene directly from the user's real local clock:
 * - Morning:   05:00 – 11:59
 * - Afternoon: 12:00 – 16:59
 * - Evening:   17:00 – 19:59
 * - Night:     20:00 – 04:59
 */
export function getHeroTimeOfDay(date: Date = new Date()): HeroTimeOfDay {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 20) return 'evening';
  return 'night';
}

interface VariantMeta {
  image: string;
  alt: string;
  borderPrimary: string;
  borderSecondary: string;
  rimTint: string;
  auraColor: string;
  curveGlow: string;
  curveHead: string;
  motes: [string, string, string];
  waterGlow: string;
  ambientWash: string;
  isNight: boolean;
}

const VARIANT_META: Record<HeroTimeOfDay, VariantMeta> = {
  morning: {
    image: cityMorningImg,
    alt: 'Morning waterfront skyline with rising golden financial growth curve',
    borderPrimary: '#FDE68A',
    borderSecondary: '#6EE7B7',
    rimTint: 'rgba(255, 247, 214, 0.85)',
    auraColor: 'rgba(251, 191, 36, 0.30)',
    curveGlow: '#6EE7B7',
    curveHead: '#FEF3C7',
    motes: ['#FFFBEB', '#A7F3D0', '#FDE68A'],
    waterGlow: 'rgba(255, 244, 214, 0.32)',
    ambientWash: 'radial-gradient(circle at 24% 22%, rgba(254, 240, 138, 0.14), transparent 58%)',
    isNight: false,
  },
  afternoon: {
    image: cityAfternoonImg,
    alt: 'Afternoon waterfront skyline with bright sunlit financial growth curve',
    borderPrimary: '#FDE68A',
    borderSecondary: '#D9F99D',
    rimTint: 'rgba(240, 249, 255, 0.88)',
    auraColor: 'rgba(186, 230, 253, 0.28)',
    curveGlow: '#FDE047',
    curveHead: '#FEF9C3',
    motes: ['#FEF9C3', '#BAE6FD', '#FFFFFF'],
    waterGlow: 'rgba(255, 255, 255, 0.26)',
    ambientWash: 'radial-gradient(circle at 50% 18%, rgba(224, 242, 254, 0.12), transparent 56%)',
    isNight: false,
  },
  evening: {
    image: cityEveningImg,
    alt: 'Evening sunset waterfront skyline with warm golden financial growth curve',
    borderPrimary: '#FB923C',
    borderSecondary: '#FBBF24',
    rimTint: 'rgba(254, 215, 170, 0.82)',
    auraColor: 'rgba(251, 146, 60, 0.34)',
    curveGlow: '#FBBF24',
    curveHead: '#FEF3C7',
    motes: ['#FDE68A', '#FDBA74', '#FFF7ED'],
    waterGlow: 'rgba(253, 186, 116, 0.34)',
    ambientWash: 'radial-gradient(circle at 72% 28%, rgba(251, 146, 60, 0.16), transparent 60%)',
    isNight: false,
  },
  night: {
    image: cityNightImg,
    alt: 'Night waterfront skyline illuminated with glowing emerald-gold financial growth curve',
    borderPrimary: '#38BDF8',
    borderSecondary: '#34E89E',
    rimTint: 'rgba(186, 230, 253, 0.72)',
    auraColor: 'rgba(56, 189, 248, 0.32)',
    curveGlow: '#34E89E',
    curveHead: '#FDE68A',
    motes: ['#7DD3FC', '#6EE7B7', '#FDE68A'],
    waterGlow: 'rgba(125, 211, 252, 0.26)',
    ambientWash: 'radial-gradient(circle at 50% 16%, rgba(56, 189, 248, 0.14), transparent 58%)',
    isNight: true,
  },
};

// Exact Bézier traces aligned directly over the illustrated rising growth arrows (280x280 space)
const MAIN_GROWTH_CURVE = 'M 72 150 Q 138 140 184 96 T 226 48';
const ARCH_GROWTH_CURVE = 'M 118 118 Q 146 76 178 106';

const LIGHT_MOTES = [
  { x: 52, y: 186, r: 2.0, delay: '0s', idx: 0 },
  { x: 86, y: 152, r: 1.8, delay: '1.5s', idx: 1 },
  { x: 118, y: 128, r: 2.1, delay: '3.0s', idx: 2 },
  { x: 152, y: 108, r: 1.7, delay: '0.8s', idx: 0 },
  { x: 186, y: 92, r: 2.2, delay: '2.2s', idx: 1 },
  { x: 214, y: 68, r: 2.0, delay: '3.9s', idx: 2 },
  { x: 132, y: 188, r: 1.6, delay: '4.6s', idx: 0 },
  { x: 200, y: 134, r: 1.8, delay: '1.8s', idx: 1 },
  { x: 74, y: 96, r: 1.6, delay: '5.1s', idx: 2 },
];

const NIGHT_STARS = [
  { x: 38, y: 48, r: 1.2, delay: '0s' },
  { x: 72, y: 32, r: 1.0, delay: '1.4s' },
  { x: 112, y: 40, r: 1.3, delay: '2.6s' },
  { x: 152, y: 28, r: 1.1, delay: '0.7s' },
  { x: 196, y: 36, r: 1.2, delay: '1.9s' },
  { x: 236, y: 54, r: 1.0, delay: '3.1s' },
  { x: 222, y: 82, r: 0.9, delay: '2.2s' },
];

interface NexoraHeroVaultProps {
  scrollProgress?: MotionValue<number>;
  timeOfDay?: HeroTimeOfDay;
}

/**
 * Circular hero centerpiece synced in real time to the user's local clock
 * (Morning / Afternoon / Evening / Night) with smooth crossfade transitions,
 * glowing growth curves, moving light particles, shimmering water, and a soft
 * pulsing concentric border with orbiting luminous beads.
 * Zero text and zero buttons inside or above the circle.
 */
export const NexoraHeroVault: React.FC<NexoraHeroVaultProps> = ({
  scrollProgress,
  timeOfDay,
}) => {
  const prefersReduced = useReducedMotion();
  const uid = useId().replace(/:/g, '');
  const [liveVariant, setLiveVariant] = useState<HeroTimeOfDay>(() => getHeroTimeOfDay());

  // Clean up any stale session-locked variant so real-time rotation always takes effect
  useEffect(() => {
    try {
      window.sessionStorage.removeItem(STALE_SESSION_KEY);
      window.localStorage.removeItem(STALE_ROTATION_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  // Keep fallback internal clock synced live (also refreshes when tab regains focus)
  useEffect(() => {
    if (timeOfDay) return;
    const sync = () => setLiveVariant(getHeroTimeOfDay());
    sync();
    const intervalId = window.setInterval(sync, 15_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', sync);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', sync);
    };
  }, [timeOfDay]);

  const variant: HeroTimeOfDay = timeOfDay ?? liveVariant;
  const meta = VARIANT_META[variant];

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 100, damping: 22, mass: 0.65 });
  const sy = useSpring(my, { stiffness: 100, damping: 22, mass: 0.65 });

  const tiltX = useTransform(sy, [-1, 1], [6, -6]);
  const tiltY = useTransform(sx, [-1, 1], [-7, 7]);
  const glareBg = useTransform(
    [sx, sy],
    ([lx, ly]) =>
      `radial-gradient(circle at ${50 + Number(lx) * 30}% ${34 + Number(ly) * 26}%, rgba(255,255,255,0.16) 0%, transparent 56%)`
  );

  const staticZero = useMotionValue(0);
  const activeScroll = scrollProgress ?? staticZero;
  const vaultScale = useTransform(activeScroll, [0, 0.35], [1, 0.92]);
  const vaultY = useTransform(activeScroll, [0, 0.35], [0, 20]);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    mx.set(((e.clientX - rect.left) / rect.width) * 2 - 1);
    my.set(((e.clientY - rect.top) / rect.height) * 2 - 1);
  };

  const handleLeave = () => {
    mx.set(0);
    my.set(0);
  };

  const glowFilterId = `nx-hero-glow-${uid}`;
  const mainCurveId = `nx-hero-maincurve-${uid}`;
  const archCurveId = `nx-hero-archcurve-${uid}`;
  const curveGradId = `nx-hero-curvegrad-${uid}`;

  return (
    <motion.div
      data-time-of-day={variant}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      style={{
        scale: vaultScale,
        y: vaultY,
        rotateX: prefersReduced ? 0 : tiltX,
        rotateY: prefersReduced ? 0 : tiltY,
        transformPerspective: 900,
      }}
      className="relative mx-auto aspect-square w-full max-w-[196px] select-none sm:max-w-[260px] lg:max-w-[304px]"
    >
      {/* Soft pulsing ambient aura halo synced to current time of day */}
      <div
        aria-hidden="true"
        className={`${
          prefersReduced ? '' : 'nx-city-border-pulse'
        } pointer-events-none absolute -inset-[7%] rounded-full transition-colors duration-700`}
        style={{
          background: `radial-gradient(circle at 50% 50%, ${meta.auraColor} 0%, transparent 72%)`,
          filter: 'blur(12px)',
        }}
      />

      {/* Outer fine orbital ring with two luminous orbiting beads */}
      <div
        aria-hidden="true"
        className={`${
          prefersReduced ? '' : 'nx-city-orbit-slow'
        } pointer-events-none absolute -inset-[6%] rounded-full border transition-colors duration-700`}
        style={{
          borderColor: `${meta.borderPrimary}52`,
        }}
      >
        <span
          className="absolute left-[13%] top-[10%] h-2 w-2 rounded-full transition-all duration-700 sm:h-2.5 sm:w-2.5"
          style={{
            backgroundColor: meta.borderPrimary,
            boxShadow: `0 0 11px 2px ${meta.borderPrimary}`,
          }}
        />
        <span
          className="absolute bottom-[10%] right-[13%] h-1.5 w-1.5 rounded-full transition-all duration-700 sm:h-2 sm:w-2"
          style={{
            backgroundColor: meta.borderSecondary,
            boxShadow: `0 0 10px 2px ${meta.borderSecondary}`,
          }}
        />
      </div>

      {/* Concentric soft pulsing inner rim */}
      <div
        aria-hidden="true"
        className={`${
          prefersReduced ? '' : 'nx-city-border-pulse'
        } pointer-events-none absolute -inset-[2.5%] rounded-full border transition-colors duration-700`}
        style={{
          borderColor: meta.rimTint,
          opacity: 0.48,
          animationDelay: '-2.4s',
        }}
      />

      {/* Circular full-bleed illustrated scene + live motion overlays (ZERO text inside) */}
      <div
        className="relative h-full w-full overflow-hidden rounded-full border-[2.5px] shadow-[0_18px_46px_rgba(0,0,0,0.6),inset_0_0_20px_rgba(255,255,255,0.22)] transition-colors duration-700"
        style={{ borderColor: meta.rimTint }}
        role="img"
        aria-label={meta.alt}
      >
        {/* Crossfading time-of-day artwork synced to real local time */}
        <AnimatePresence mode="sync">
          <motion.img
            key={variant}
            src={meta.image}
            alt={meta.alt}
            draggable={false}
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: 'easeInOut' }}
            className={`${
              prefersReduced ? '' : 'nx-city-kenburns'
            } absolute inset-0 h-full w-full object-cover object-center select-none`}
          />
        </AnimatePresence>

        {/* Subtle time-of-day atmospheric light wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-700"
          style={{ background: meta.ambientWash }}
        />

        {/* Delicate atmospheric shimmer & live vector overlays synced to the artwork */}
        <svg
          viewBox="0 0 280 280"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={curveGradId} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={meta.curveGlow} stopOpacity="0.15" />
              <stop offset="48%" stopColor={meta.curveGlow} stopOpacity="0.88" />
              <stop offset="100%" stopColor={meta.curveHead} stopOpacity="0.96" />
            </linearGradient>
            <filter id={glowFilterId} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="3.2" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Soft twinkling stars overlay for Night (and faint dusk stars in Evening) */}
          {(meta.isNight || variant === 'evening') &&
            !prefersReduced &&
            NIGHT_STARS.slice(0, meta.isNight ? NIGHT_STARS.length : 3).map((st, idx) => (
              <circle
                key={idx}
                cx={st.x}
                cy={st.y}
                r={meta.isNight ? st.r : st.r * 0.85}
                fill={meta.isNight ? '#FFFFFF' : '#FEF3C7'}
                opacity={meta.isNight ? 0.95 : 0.6}
                className="nx-city-star-twinkle"
                style={{ animationDelay: st.delay }}
              />
            ))}

          {/* Gentle animated river shimmer reflections over the water area */}
          {!prefersReduced && (
            <g stroke={meta.waterGlow} strokeLinecap="round" fill="none">
              <line
                x1="78"
                y1="176"
                x2="132"
                y2="176"
                strokeWidth="1.5"
                className="nx-city-water-ripple"
              />
              <line
                x1="106"
                y1="186"
                x2="164"
                y2="186"
                strokeWidth="1.3"
                className="nx-city-water-ripple"
                style={{ animationDelay: '-2.2s' }}
              />
              <line
                x1="68"
                y1="196"
                x2="122"
                y2="196"
                strokeWidth="1.4"
                className="nx-city-water-ripple"
                style={{ animationDelay: '-4.1s' }}
              />
            </g>
          )}

          {/* Subtle glowing pulse gliding along the illustrated upward growth curve */}
          <path
            id={mainCurveId}
            d={MAIN_GROWTH_CURVE}
            fill="none"
            stroke={`url(#${curveGradId})`}
            strokeWidth="2.8"
            strokeLinecap="round"
            filter={`url(#${glowFilterId})`}
            className={prefersReduced ? '' : 'nx-city-curve-glow'}
            opacity="0.72"
          />
          <path
            id={archCurveId}
            d={ARCH_GROWTH_CURVE}
            fill="none"
            stroke={meta.curveGlow}
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.34"
            filter={`url(#${glowFilterId})`}
          />

          {/* Smooth moving photon comets hugging the exact growth paths */}
          {!prefersReduced && (
            <>
              <circle r="3.4" fill="#FFFFFF" filter={`url(#${glowFilterId})`}>
                <animateMotion dur="5.2s" repeatCount="indefinite" rotate="auto">
                  <mpath href={`#${mainCurveId}`} />
                </animateMotion>
              </circle>
              <circle
                r="2.1"
                fill={meta.curveHead}
                filter={`url(#${glowFilterId})`}
                opacity="0.85"
              >
                <animateMotion dur="6.8s" begin="-2.4s" repeatCount="indefinite" rotate="auto">
                  <mpath href={`#${archCurveId}`} />
                </animateMotion>
              </circle>
            </>
          )}

          {/* Delicate moving light particles floating upward across the skyline */}
          {!prefersReduced &&
            LIGHT_MOTES.map((m, idx) => (
              <circle
                key={idx}
                cx={m.x}
                cy={m.y}
                r={m.r}
                fill={meta.motes[m.idx]}
                className="nx-city-mote-float"
                style={{
                  animationDelay: m.delay,
                  filter: `drop-shadow(0 0 4px ${meta.motes[m.idx]})`,
                }}
              />
            ))}
        </svg>

        {/* Subtle interactive glass specular glare + gentle periodic lens sheen */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{ background: glareBg }}
        />
        {!prefersReduced && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
          >
            <div className="nx-glass-sweep absolute -inset-y-8 -left-1/2 w-[48%] bg-gradient-to-r from-transparent via-white/[0.11] to-transparent" />
          </div>
        )}
      </div>
    </motion.div>
  );
};
