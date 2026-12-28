import React from 'react';
import { motion } from 'framer-motion';
import { NexoraLogoMark } from '../NexoraBrand';

interface GlobalInfinityGlobeProps {
  isSearching?: boolean;
  className?: string;
}

/**
 * Custom Nexora Smart Discount hero visual:
 * Digital dot-matrix globe with infinity-arrow orbit lighting around the unchanged official logo emblem.
 * Uses native SVG SMIL animation inside <svg> and compositor-friendly transform/opacity motion on HTML layers.
 */
export const GlobalInfinityGlobe: React.FC<GlobalInfinityGlobeProps> = ({
  isSearching = false,
  className = '',
}) => {
  // Deterministic dot latitude/longitude rings for a crisp wireframe globe look
  const dots: Array<{ cx: number; cy: number; r: number; o: number }> = [];
  const rings = [-58, -42, -26, -10, 8, 26, 42, 58];
  rings.forEach((latY, ri) => {
    const rSphere = 76;
    const halfWidth = Math.sqrt(Math.max(0, rSphere * rSphere - latY * latY));
    const count = Math.max(6, Math.round((halfWidth / rSphere) * 18));
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + ri * 0.25;
      const x = 110 + Math.cos(angle) * halfWidth;
      const depth = Math.sin(angle);
      if (depth > -0.35) {
        dots.push({
          cx: Math.round(x * 10) / 10,
          cy: Math.round((102 + latY) * 10) / 10,
          r: depth > 0.45 ? 1.55 : 1.05,
          o: depth > 0.45 ? 0.8 : 0.28,
        });
      }
    }
  });

  return (
    <div
      className={`relative flex items-center justify-center select-none pointer-events-none ${className}`}
      aria-hidden="true"
    >
      {/* Ambient deep emerald-cyan radial aura */}
      <motion.div
        animate={{
          opacity: isSearching ? [0.45, 0.8, 0.45] : [0.3, 0.46, 0.3],
          scale: isSearching ? [0.96, 1.06, 0.96] : [0.99, 1.02, 0.99],
        }}
        transition={{
          duration: isSearching ? 1.8 : 5.5,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className="absolute h-[178px] w-[178px] rounded-full sm:h-[210px] sm:w-[210px]"
        style={{
          background:
            'radial-gradient(circle, rgba(16,185,129,0.28) 0%, rgba(6,182,212,0.12) 48%, transparent 74%)',
        }}
      />

      <svg
        viewBox="0 0 220 204"
        className="relative h-[168px] w-[182px] sm:h-[196px] sm:w-[212px]"
        fill="none"
      >
        <defs>
          <linearGradient id="nxOrbitGrad" x1="0%" y1="50%" x2="100%" y2="20%">
            <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.15" />
            <stop offset="45%" stopColor="#10B981" stopOpacity="0.95" />
            <stop offset="85%" stopColor="#34D399" stopOpacity="1" />
            <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.35" />
          </linearGradient>
          <radialGradient id="nxGlobeFill" cx="50%" cy="40%" r="55%">
            <stop offset="0%" stopColor="#0F2C2A" stopOpacity="0.88" />
            <stop offset="72%" stopColor="#071320" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#070B14" stopOpacity="0.1" />
          </radialGradient>
        </defs>

        {/* Sphere base */}
        <circle cx="110" cy="102" r="76" fill="url(#nxGlobeFill)" stroke="#10B981" strokeOpacity="0.24" strokeWidth="1" />

        {/* Subtle longitude meridians */}
        <ellipse cx="110" cy="102" rx="42" ry="76" stroke="#06B6D4" strokeOpacity="0.14" strokeWidth="0.8" />
        <ellipse cx="110" cy="102" rx="76" ry="26" stroke="#10B981" strokeOpacity="0.14" strokeWidth="0.8" />

        {/* Dot matrix continents/nodes */}
        <g>
          {dots.map((d, idx) => (
            <circle key={idx} cx={d.cx} cy={d.cy} r={d.r} fill={idx % 3 === 0 ? '#06B6D4' : '#34D399'} opacity={d.o} />
          ))}
        </g>

        {/* Secondary tilted orbit track */}
        <ellipse
          cx="110"
          cy="102"
          rx="96"
          ry="34"
          transform="rotate(-21 110 102)"
          stroke="url(#nxOrbitGrad)"
          strokeWidth={isSearching ? '2.2' : '1.4'}
          strokeDasharray="6 4"
          opacity={isSearching ? 0.95 : 0.65}
        />

        {/* Animated traveling pulse node along orbit (native SVG animateTransform) */}
        <g>
          <animateTransform
            attributeName="transform"
            type="rotate"
            from="0 110 102"
            to="360 110 102"
            dur={isSearching ? '2.4s' : '11s'}
            repeatCount="indefinite"
          />
          <circle cx="192" cy="102" r={isSearching ? '4.5' : '3.2'} fill="#34D399" />
          <circle cx="192" cy="102" r={isSearching ? '10' : '7'} fill="#10B981" opacity="0.28" />
          <circle cx="28" cy="102" r="2.2" fill="#06B6D4" opacity="0.85" />
        </g>

        {/* Highlighted regional discount signal nodes */}
        <circle cx="90" cy="78" r="2.8" fill="#34D399">
          <animate attributeName="opacity" values="0.35;1;0.35" dur="2.8s" repeatCount="indefinite" />
          <animate attributeName="r" values="2.5;3.8;2.5" dur="2.8s" repeatCount="indefinite" />
        </circle>
        <circle cx="144" cy="92" r="2.5" fill="#06B6D4">
          <animate attributeName="opacity" values="0.4;1;0.4" dur="3.2s" begin="0.7s" repeatCount="indefinite" />
          <animate attributeName="r" values="2.2;3.4;2.2" dur="3.2s" begin="0.7s" repeatCount="indefinite" />
        </circle>
      </svg>

      {/* Official unchanged Nexora emblem floating in the center of the globe */}
      <motion.div
        animate={{
          scale: isSearching ? [0.97, 1.04, 0.97] : [1, 1.02, 1],
        }}
        transition={{
          duration: isSearching ? 1.5 : 4.2,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className="absolute flex items-center justify-center rounded-full"
      >
        <NexoraLogoMark size={86} bare className="drop-shadow-[0_0_24px_rgba(16,185,129,0.52)]" />
      </motion.div>
    </div>
  );
};

/**
 * Refined dark cartographic SVG background for the "Find nearby discounts" card.
 * Mirrors the glowing dark navy street grid and pulsing Nexora pin motif cleanly with zero image load lag.
 */
export const NearbyMapArt: React.FC = () => (
  <svg
    viewBox="0 0 420 140"
    preserveAspectRatio="xMidYMid slice"
    className="pointer-events-none h-full w-full select-none"
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="nxMapPinGlow" cx="68%" cy="52%" r="36%">
        <stop offset="0%" stopColor="#10B981" stopOpacity="0.4" />
        <stop offset="55%" stopColor="#06B6D4" stopOpacity="0.14" />
        <stop offset="100%" stopColor="#070B14" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="nxMapLeftFade" x1="0%" y1="0%" x2="72%" y2="0%">
        <stop offset="0%" stopColor="#0A1220" stopOpacity="0.98" />
        <stop offset="52%" stopColor="#0A1220" stopOpacity="0.72" />
        <stop offset="100%" stopColor="#0A1220" stopOpacity="0.15" />
      </linearGradient>
    </defs>

    <rect width="420" height="140" fill="#0B1626" />
    {/* Subtle street grid lines */}
    <g stroke="#1E3A5F" strokeOpacity="0.48" strokeWidth="1.4">
      <path d="M160 140 L218 -10" />
      <path d="M210 140 L262 -10" />
      <path d="M275 140 L318 -10" />
      <path d="M332 140 L386 -10" />
      <path d="M140 34 L420 82" />
      <path d="M150 68 L420 112" />
      <path d="M165 104 L420 42" />
      <path d="M180 18 L395 130" stroke="#06B6D4" strokeOpacity="0.26" />
    </g>
    {/* Highlighted main roads */}
    <g stroke="#10B981" strokeOpacity="0.25" strokeWidth="2.2">
      <path d="M190 140 Q255 75 340 10" fill="none" />
      <path d="M215 15 Q295 82 420 96" fill="none" />
    </g>

    {/* Ambient radar glow */}
    <rect width="420" height="140" fill="url(#nxMapPinGlow)" />

    {/* Radar rings (native SVG animate) */}
    <circle cx="286" cy="72" r="46" stroke="#10B981" strokeOpacity="0.22" strokeWidth="1" />
    <circle cx="286" cy="72" r="30" stroke="#06B6D4" strokeOpacity="0.34" strokeWidth="1.2" />
    <circle cx="286" cy="72" r="20" stroke="#34D399" strokeWidth="1.4" opacity="0.65">
      <animate attributeName="r" values="20;36" dur="2.8s" repeatCount="indefinite" />
      <animate attributeName="opacity" values="0.65;0" dur="2.8s" repeatCount="indefinite" />
    </circle>
    {/* Center radar core */}
    <circle cx="286" cy="72" r="19" fill="#07131E" stroke="#10B981" strokeWidth="1.6" />

    {/* Satellite pins */}
    <g>
      <circle cx="228" cy="84" r="4.5" fill="#10B981" />
      <circle cx="228" cy="84" r="8" fill="#10B981" opacity="0.2" />
      <circle cx="348" cy="96" r="4" fill="#06B6D4" />
      <circle cx="348" cy="96" r="7.5" fill="#06B6D4" opacity="0.18" />
    </g>

    {/* Left fade for sharp text readability */}
    <rect width="420" height="140" fill="url(#nxMapLeftFade)" />
  </svg>
);

/**
 * Subtle dark architectural skyline accent for the country shopping panel.
 */
export const CountrySkylineArt: React.FC = () => (
  <svg
    viewBox="0 0 320 96"
    preserveAspectRatio="xMaxYMax slice"
    className="pointer-events-none h-full w-full select-none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="nxSkyGlow" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#10B981" stopOpacity="0" />
        <stop offset="100%" stopColor="#10B981" stopOpacity="0.18" />
      </linearGradient>
    </defs>
    <rect width="320" height="96" fill="url(#nxSkyGlow)" />
    <path
      d="M70 96 V76 H88 V62 H102 V76 H116 V52 H128 V76 H148 V48 H168 V76 H184 V60 H200 V76 H218 V44 H224 V24 L230 10 L236 24 V44 H244 V76 H262 V54 H278 V76 H292 V40 H304 V76 H320 V96 Z"
      fill="#0B1F2A"
      opacity="0.72"
    />
    <path
      d="M70 76 H116 M148 48 H168 M218 44 H244 M262 54 H278"
      stroke="#10B981"
      strokeOpacity="0.24"
      strokeWidth="0.9"
    />
  </svg>
);

/**
 * Subtle horizontal emerald scan shimmer shown inside loading states while live search runs.
 */
export const InfinityScanBar: React.FC<{ label?: string }> = ({
  label = 'Checking live retailers & verifying discounts…',
}) => (
  <div className="overflow-hidden rounded-xl border border-[#10B981]/30 bg-[#0F172A]/85 p-4">
    <div className="flex items-center gap-3">
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#10B981]/40 bg-[#070B14]">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#10B981]/25 border-t-[#10B981]" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white">{label}</p>
        <p className="mt-0.5 text-xs text-slate-400">
          Correcting typos, filtering unrelated accessories, and ranking genuine savings.
        </p>
      </div>
    </div>
    <div className="relative mt-3 h-1 w-full overflow-hidden rounded-full bg-slate-800/90">
      <motion.div
        animate={{ x: ['-100%', '220%'] }}
        transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
        className="h-full w-1/3 rounded-full bg-gradient-to-r from-[#06B6D4] via-[#10B981] to-[#34D399]"
      />
    </div>
  </div>
);
