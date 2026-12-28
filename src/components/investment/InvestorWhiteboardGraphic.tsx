import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

/**
 * Lightweight 2D vector motion graphic matching the Nexora Investment hero reference:
 * a smart-casual adult investor presenting Protect / Balance / Grow pillars on an
 * illuminated whiteboard beside a sleek laptop bearing the Nexora "N" emblem.
 * Respects prefers-reduced-motion automatically.
 */
export const InvestorWhiteboardGraphic: React.FC<{ className?: string }> = ({ className = '' }) => {
  const prefersReduced = useReducedMotion();

  const ease = [0.16, 1, 0.3, 1] as const;

  return (
    <div
      className={`relative w-full overflow-hidden select-none ${className}`}
      aria-label="Illustration of an investor presenting Protect, Balance, and Grow pillars on a whiteboard"
      role="img"
    >
      <svg
        viewBox="0 0 420 260"
        className="h-auto w-full block"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="nxGlowBg" cx="62%" cy="42%" r="55%">
            <stop offset="0%" stopColor="#14B8A6" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#0D2924" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#050B09" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="nxBoardSurface" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F0FDFA" />
            <stop offset="100%" stopColor="#D7F3EC" />
          </linearGradient>
          <linearGradient id="nxBoardFrame" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1E3F37" />
            <stop offset="100%" stopColor="#0B1917" />
          </linearGradient>
          <linearGradient id="nxBarSafe" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34E89E" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
          <linearGradient id="nxBarBal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#14B8A6" />
            <stop offset="100%" stopColor="#0F766E" />
          </linearGradient>
          <linearGradient id="nxBarGrow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1E5F63" />
            <stop offset="100%" stopColor="#0C2C32" />
          </linearGradient>
          <linearGradient id="nxArrowGrad" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="60%" stopColor="#14B8A6" />
            <stop offset="100%" stopColor="#1E40AF" />
          </linearGradient>
          <linearGradient id="nxSuitGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#15222D" />
            <stop offset="100%" stopColor="#080D12" />
          </linearGradient>
          <linearGradient id="nxDeskGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#102521" />
            <stop offset="100%" stopColor="#050B09" />
          </linearGradient>
          <linearGradient id="nxTieGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34E89E" />
            <stop offset="100%" stopColor="#0D9488" />
          </linearGradient>
        </defs>

        {/* Ambient radial emerald glow */}
        <rect x="0" y="0" width="420" height="260" fill="url(#nxGlowBg)" />

        {/* Subtle architectural window silhouettes */}
        <g opacity="0.22" fill="#1C3A36">
          <rect x="18" y="34" width="38" height="170" rx="2" />
          <rect x="64" y="18" width="44" height="186" rx="2" />
          <rect x="118" y="48" width="32" height="156" rx="2" />
          <rect x="330" y="28" width="42" height="176" rx="2" />
          <rect x="380" y="54" width="28" height="150" rx="2" />
        </g>

        {/* Soft potted plant left */}
        <g transform="translate(8, 128)" opacity="0.65">
          <path d="M24 72 C14 54 6 42 4 22 C18 28 24 44 26 72Z" fill="#0F4B3B" />
          <path d="M28 72 C34 48 44 34 52 16 C36 26 30 42 26 72Z" fill="#13614A" />
          <path d="M26 72 C24 46 22 24 26 4 C32 24 32 46 28 72Z" fill="#1A7A5D" />
          <path d="M16 70 H38 L34 94 H20 Z" fill="#0B1F1B" stroke="#1E3F35" strokeWidth="1" />
        </g>

        {/* Illuminated Whiteboard */}
        <g transform="translate(174, 30)">
          <rect
            x="0"
            y="0"
            width="232"
            height="172"
            rx="12"
            fill="url(#nxBoardFrame)"
            stroke="#2B5C4E"
            strokeWidth="2"
          />
          <rect x="8" y="8" width="216" height="156" rx="8" fill="url(#nxBoardSurface)" />

          {/* Subtle horizontal chart guide lines */}
          <g stroke="#B8E0D5" strokeWidth="1" strokeDasharray="3 4">
            <line x1="22" y1="36" x2="206" y2="36" />
            <line x1="22" y1="62" x2="206" y2="62" />
            <line x1="22" y1="88" x2="206" y2="88" />
          </g>

          {/* Animated ascending bars inside whiteboard */}
          <g>
            {[
              { x: 26, h: 24, fill: 'url(#nxBarSafe)', delay: 0.1 },
              { x: 54, h: 32, fill: 'url(#nxBarSafe)', delay: 0.18 },
              { x: 82, h: 40, fill: 'url(#nxBarBal)', delay: 0.26 },
              { x: 110, h: 50, fill: 'url(#nxBarBal)', delay: 0.34 },
              { x: 138, h: 62, fill: 'url(#nxBarGrow)', delay: 0.42 },
              { x: 166, h: 74, fill: 'url(#nxBarGrow)', delay: 0.5 },
            ].map((bar, idx) => (
              <motion.rect
                key={idx}
                x={bar.x}
                y={104 - bar.h}
                width="19"
                height={bar.h}
                rx="3"
                fill={bar.fill}
                initial={prefersReduced ? false : { scaleY: 0.15, opacity: 0.4 }}
                animate={{ scaleY: 1, opacity: 1 }}
                transition={{ duration: 0.7, delay: bar.delay, ease }}
                style={{ transformBox: 'fill-box', transformOrigin: 'bottom center' }}
              />
            ))}
          </g>

          {/* Animated upward trend curve + arrow */}
          <motion.path
            d="M24 68 C74 62, 128 46, 192 18"
            stroke="url(#nxArrowGrad)"
            strokeWidth="4.5"
            strokeLinecap="round"
            initial={prefersReduced ? false : { pathLength: 0, opacity: 0.2 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.0, delay: 0.45, ease }}
          />
          <motion.path
            d="M180 15 L196 16 L189 31"
            stroke="#1E40AF"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={prefersReduced ? false : { opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, delay: 1.15, ease }}
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          />

          {/* Three whiteboard pillars: Protect / Balance / Grow */}
          <motion.g
            initial={prefersReduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.65, ease }}
          >
            {/* Protect (Shield) */}
            <g transform="translate(36, 114)">
              <path d="M16 1 L28 5 V13 C28 20 22 25 16 28 C10 25 4 20 4 13 V5 Z" fill="#0B1F23" />
              <path d="M11 14 L15 18 L22 10" stroke="#34E89E" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              <text x="16" y="40" textAnchor="middle" fill="#0B1F23" fontSize="9.5" fontWeight="700" fontFamily="system-ui, sans-serif">
                Protect
              </text>
            </g>

            {/* Balance (Scale) */}
            <g transform="translate(100, 114)">
              <line x1="16" y1="3" x2="16" y2="25" stroke="#0B1F23" strokeWidth="2.2" strokeLinecap="round" />
              <line x1="4" y1="9" x2="28" y2="9" stroke="#0B1F23" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M4 9 L1 18 H9 Z" fill="#14B8A6" stroke="#0B1F23" strokeWidth="1.2" />
              <path d="M28 9 L23 18 H31 Z" fill="#14B8A6" stroke="#0B1F23" strokeWidth="1.2" />
              <rect x="9" y="24" width="14" height="3" rx="1.5" fill="#0B1F23" />
              <text x="16" y="40" textAnchor="middle" fill="#0B1F23" fontSize="9.5" fontWeight="700" fontFamily="system-ui, sans-serif">
                Balance
              </text>
            </g>

            {/* Grow (Bars + arrow) */}
            <g transform="translate(164, 114)">
              <rect x="4" y="17" width="6" height="9" rx="1" fill="#0B1F23" />
              <rect x="13" y="12" width="6" height="14" rx="1" fill="#0F766E" />
              <rect x="22" y="6" width="6" height="20" rx="1" fill="#34E89E" />
              <path d="M4 13 L15 7 L25 2" stroke="#0B1F23" strokeWidth="2" strokeLinecap="round" />
              <text x="16" y="40" textAnchor="middle" fill="#0B1F23" fontSize="9.5" fontWeight="700" fontFamily="system-ui, sans-serif">
                Grow
              </text>
            </g>
          </motion.g>
        </g>

        {/* Smart-casual adult male investor presenting */}
        <motion.g
          transform="translate(46, 22)"
          initial={prefersReduced ? false : { y: 8, opacity: 0.7 }}
          animate={prefersReduced ? { y: 0, opacity: 1 } : { y: [0, -2, 0], opacity: 1 }}
          transition={
            prefersReduced
              ? { duration: 0.3 }
              : {
                  y: { duration: 4.5, repeat: Infinity, ease: 'easeInOut' },
                  opacity: { duration: 0.5 },
                }
          }
        >
          {/* Left presenting arm extending toward whiteboard */}
          <motion.g
            style={{ transformOrigin: '92px 104px' }}
            animate={prefersReduced ? undefined : { rotate: [0, -3.5, 0] }}
            transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut' }}
          >
            <path d="M90 92 L126 116 L154 92 L162 102 L128 134 C122 138 114 136 108 130 L84 106 Z" fill="#0F1C26" />
            {/* Shirt cuff */}
            <path d="M150 93 L159 102" stroke="#E2E8F0" strokeWidth="4" strokeLinecap="round" />
            {/* Open presenting hand */}
            <path d="M157 93 C163 86 173 84 176 89 C178 93 171 101 163 103 L156 99 Z" fill="#F2C6A0" />
          </motion.g>

          {/* Torso / Dark blazer */}
          <path
            d="M42 94 C48 84 62 79 74 79 C88 79 100 84 106 96 L114 196 H34 L42 94 Z"
            fill="url(#nxSuitGrad)"
            stroke="#1F343D"
            strokeWidth="1.2"
          />
          {/* White shirt V-neck */}
          <path d="M62 80 L74 128 L86 80 Z" fill="#F1F5F9" />
          {/* Emerald tie */}
          <path d="M71 84 H77 L79 92 L76 130 L74 138 L72 130 L69 92 Z" fill="url(#nxTieGrad)" />
          {/* Blazer lapels */}
          <path d="M58 80 L74 132 L54 114 Z" fill="#1C2C38" />
          <path d="M90 80 L74 132 L94 114 Z" fill="#1C2C38" />
          {/* Pocket square accent */}
          <path d="M88 122 L99 119 L101 124 L89 125 Z" fill="#34E89E" opacity="0.85" />

          {/* Right arm resting near laptop */}
          <path d="M44 96 L32 146 L52 178 L64 170 L50 144 L56 106 Z" fill="#0C1720" />
          <circle cx="62" cy="176" r="7.5" fill="#F2C6A0" />

          {/* Neck */}
          <rect x="67" y="64" width="14" height="20" rx="6" fill="#E6B28B" />

          {/* Head */}
          <g>
            <ellipse cx="75" cy="48" rx="22" ry="25" fill="#F5CBA7" />
            {/* Ears */}
            <circle cx="53" cy="50" r="5" fill="#E6B28B" />
            <circle cx="97" cy="50" r="5" fill="#E6B28B" />
            {/* Hair */}
            <path
              d="M52 46 C50 26 62 15 80 18 C95 20 100 32 97 46 C94 34 86 30 76 31 C65 32 58 36 52 46 Z"
              fill="#0F172A"
            />
            <path d="M64 20 C72 12 89 12 97 25 C88 21 76 21 64 20 Z" fill="#1E293B" />
            {/* Glasses */}
            <rect x="61" y="42" width="13" height="9" rx="3" stroke="#0F172A" strokeWidth="1.8" fill="#E0F2FE" fillOpacity="0.18" />
            <rect x="78" y="42" width="13" height="9" rx="3" stroke="#0F172A" strokeWidth="1.8" fill="#E0F2FE" fillOpacity="0.18" />
            <line x1="74" y1="46" x2="78" y2="46" stroke="#0F172A" strokeWidth="1.8" />
            {/* Eyes */}
            <circle cx="68" cy="47" r="1.8" fill="#0F172A" />
            <circle cx="84" cy="47" r="1.8" fill="#0F172A" />
            {/* Gentle confident smile */}
            <path d="M69 60 Q76 66 84 59" stroke="#7C4D30" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          </g>
        </motion.g>

        {/* Sleek desk foreground + laptop with Nexora N mark */}
        <path d="M0 218 H420 V260 H0 Z" fill="url(#nxDeskGrad)" />
        <line x1="0" y1="218" x2="420" y2="218" stroke="#1E4D40" strokeWidth="1.5" />

        {/* Laptop */}
        <g transform="translate(106, 178)">
          <path d="M6 0 H74 L68 42 H0 Z" fill="#081415" stroke="#2D6A5A" strokeWidth="1.4" />
          {/* Subtle Nexora N on laptop lid */}
          <path
            d="M27 29 V13 L45 29 V13"
            stroke="#34E89E"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="-12" y="40" width="90" height="5" rx="2.5" fill="#1C3A33" />
        </g>

        {/* Small right decorative plant */}
        <g transform="translate(374, 172)" opacity="0.8">
          <path d="M18 32 C10 18 4 14 2 4 C14 10 18 22 20 32Z" fill="#14634C" />
          <path d="M22 32 C28 18 34 12 38 2 C26 10 22 22 20 32Z" fill="#1F8A68" />
          <path d="M12 32 H28 L25 46 H15 Z" fill="#0B1F1B" stroke="#1E3F35" strokeWidth="1" />
        </g>

        {/* Subtle drifting currency sparks */}
        {!prefersReduced && (
          <g>
            <motion.circle
              cx="154"
              cy="56"
              r="2.4"
              fill="#34E89E"
              animate={{ opacity: [0.2, 0.9, 0.2], y: [0, -6, 0] }}
              transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.circle
              cx="396"
              cy="22"
              r="2"
              fill="#14B8A6"
              animate={{ opacity: [0.25, 0.85, 0.25], y: [0, -5, 0] }}
              transition={{ duration: 2.8, delay: 0.7, repeat: Infinity, ease: 'easeInOut' }}
            />
          </g>
        )}
      </svg>
    </div>
  );
};
