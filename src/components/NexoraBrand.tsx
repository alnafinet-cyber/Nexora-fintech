import React, { useState } from 'react';

export const NEXORA_LOGO_URL =
  '/assets/aistudio/file_0000000054908211b045ce449bcf6f76_5ba17b73.png';

export const NEXORA_HOME_BANNER_URL =
  '/assets/aistudio/file_00000000d9d49211a720f32832f2906a_08af71e0.png';

interface NexoraLogoMarkProps {
  size?: number;
  className?: string;
  bare?: boolean;
}

export const NexoraLogoMark: React.FC<NexoraLogoMarkProps> = ({
  size = 34,
  className = '',
  bare = false,
}) => {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <rect x="2" y="2" width="60" height="60" rx="14" fill="#06110E" stroke="#1E352F" strokeWidth="1.5" />
        <path
          d="M21 43V21L43 43V21"
          stroke="#34E89E"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // Tightly frame and feather the official glowing 3D "N" emblem so the white outer canvas disappears on dark surfaces.
  const imgStyle: React.CSSProperties = {
    maskImage: 'radial-gradient(ellipse 64% 58% at 50% 50%, black 52%, transparent 95%)',
    WebkitMaskImage: 'radial-gradient(ellipse 64% 58% at 50% 50%, black 52%, transparent 95%)',
  };

  if (bare) {
    return (
      <span
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full select-none ${className}`}
        style={{ width: size, height: size }}
      >
        <img
          src={NEXORA_LOGO_URL}
          alt="Nexora fin-calculator official logo"
          width={size}
          height={size}
          onError={() => setImgError(true)}
          draggable={false}
          style={imgStyle}
          className="h-full w-full scale-[1.52] object-contain"
        />
      </span>
    );
  }

  return (
    <span
      className={`nx-brand-keep-dark relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[#1E3B33] bg-[#06110E] shadow-[0_0_16px_rgba(52,232,158,0.16)] select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src={NEXORA_LOGO_URL}
        alt="Nexora fin-calculator official logo"
        width={size}
        height={size}
        onError={() => setImgError(true)}
        draggable={false}
        style={imgStyle}
        className="h-full w-full scale-[1.46] object-contain"
      />
    </span>
  );
};

export const NexoraWordmark: React.FC<{ compact?: boolean; stacked?: boolean }> = ({
  compact = false,
  stacked = false,
}) => {
  if (stacked) {
    return (
      <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
        <NexoraLogoMark size={compact ? 36 : 40} />
        <span className="flex flex-col leading-none">
          <span className="text-[18px] font-bold tracking-[-0.02em] text-[var(--nx-text)]">
            Nexora
          </span>
          <span className="mt-0.5 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[var(--nx-text-secondary)]">
            fin-calculator
          </span>
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <NexoraLogoMark size={compact ? 32 : 36} />
      <span className="text-[17px] font-bold tracking-[-0.02em] text-[var(--nx-text)]">
        Nexora fin-calculator
      </span>
    </span>
  );
};

export const NexoraBrandBanner: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [imgError, setImgError] = useState(false);

  if (imgError) return null;

  return (
    <div
      className={`nx-brand-keep-dark relative overflow-hidden rounded-[22px] border border-[#1E352F] bg-[#040907] shadow-[0_12px_32px_rgba(0,0,0,0.22)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.42)] ${className}`}
    >
      <div className="relative flex aspect-[16/9] w-full items-center justify-center overflow-hidden sm:aspect-[21/9]">
        <img
          src={NEXORA_HOME_BANNER_URL}
          alt="Nexora fin-calculator — Calculate Smarter. Plan Better."
          onError={() => setImgError(true)}
          draggable={false}
          className="h-full w-full scale-[1.03] object-cover object-center select-none"
          style={{
            maskImage:
              'linear-gradient(90deg, transparent 0%, black 14%, black 86%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(90deg, transparent 0%, black 14%, black 86%, transparent 100%)',
          }}
        />
        {/* Soft vignette to hide outer matte edges seamlessly against the obsidian-teal card frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(4,9,7,0.72) 0%, transparent 18%, transparent 82%, rgba(4,9,7,0.82) 100%), radial-gradient(ellipse 88% 82% at 50% 50%, transparent 62%, rgba(4,9,7,0.92) 96%, #040907 100%)',
          }}
        />
      </div>
    </div>
  );
};
