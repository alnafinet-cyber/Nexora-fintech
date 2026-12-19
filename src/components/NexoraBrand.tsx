import React, { useState } from 'react';

export const NEXORA_LOGO_URL =
  '/assets/aistudio/file_0000000054908211b045ce449bcf6f76_5ba17b73.png';

export const NEXORA_HOME_BANNER_URL =
  '/assets/aistudio/file_0000000077b08211b6e359899e607cf3_6818ef62.png';

interface NexoraLogoMarkProps {
  size?: number;
  className?: string;
  bare?: boolean;
}

export const NexoraLogoMark: React.FC<NexoraLogoMarkProps> = ({
  size = 32,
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
        <rect x="2" y="2" width="60" height="60" rx="14" fill="#080C0A" stroke="#24342B" strokeWidth="1.5" />
        <path
          d="M21 43V21L43 43V21"
          stroke="#00C982"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (bare) {
    return (
      <img
        src={NEXORA_LOGO_URL}
        alt="Nexora Financial logo"
        width={size}
        height={size}
        onError={() => setImgError(true)}
        draggable={false}
        className={`shrink-0 object-contain select-none scale-[1.28] ${className}`}
      />
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-[#24342B] bg-[#080C0A] select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src={NEXORA_LOGO_URL}
        alt="Nexora Financial logo"
        width={size}
        height={size}
        onError={() => setImgError(true)}
        draggable={false}
        className="h-full w-full object-contain scale-[1.32]"
      />
    </span>
  );
};

export const NexoraWordmark: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
    <NexoraLogoMark size={compact ? 30 : 34} />
    <span className="text-[17px] font-bold tracking-[-0.02em] text-[var(--nx-text)]">
      Nexora Financial
    </span>
  </span>
);
