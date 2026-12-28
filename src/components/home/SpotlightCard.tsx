import React, { useCallback, useRef } from 'react';

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  accentColor?: string;
  radiusClass?: string;
  as?: 'div' | 'section' | 'article';
  ariaLabel?: string;
  onMouseEnter?: React.MouseEventHandler<HTMLElement>;
  onMouseLeave?: React.MouseEventHandler<HTMLElement>;
}

/**
 * Surface-attached specular border & internal glass bloom that tracks pointer coordinates
 * directly via CSS custom properties (zero React re-renders during pointer movement).
 */
export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = '',
  style,
  accentColor = 'rgba(52, 232, 158, 0.55)',
  radiusClass = 'rounded-[22px]',
  as = 'div',
  ariaLabel,
  onMouseEnter,
  onMouseLeave,
}) => {
  const ref = useRef<HTMLElement | null>(null);

  const handleMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el || e.pointerType !== 'mouse') return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--nx-mx', `${e.clientX - rect.left}px`);
    el.style.setProperty('--nx-my', `${e.clientY - rect.top}px`);
    el.style.setProperty('--nx-spot', '1');
  }, []);

  const handleLeave = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const el = ref.current;
      if (el) {
        el.style.setProperty('--nx-spot', '0');
      }
      onMouseLeave?.(e);
    },
    [onMouseLeave]
  );

  const handleEnter = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      onMouseEnter?.(e);
    },
    [onMouseEnter]
  );

  const Tag = as as React.ElementType;

  return (
    <Tag
      ref={ref}
      aria-label={ariaLabel}
      onPointerMove={handleMove}
      onPointerEnter={handleEnter}
      onPointerLeave={handleLeave}
      className={`group/spot relative overflow-hidden ${radiusClass} ${className}`}
      style={{
        ['--nx-mx' as string]: '50%',
        ['--nx-my' as string]: '0%',
        ['--nx-spot' as string]: '0',
        ...style,
      }}
    >
      {/* Internal surface glass reflection bound to pointer */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-[1] ${radiusClass} transition-opacity duration-300`}
        style={{
          opacity: 'var(--nx-spot)',
          background: `radial-gradient(280px circle at var(--nx-mx) var(--nx-my), ${accentColor.replace(
            /0\.\d+\)/,
            '0.11)'
          )}, transparent 72%)`,
        }}
      />

      {/* Precision 1px specular border rim highlight bound to pointer */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-[2] p-[1px] ${radiusClass} transition-opacity duration-300`}
        style={{
          opacity: 'var(--nx-spot)',
          background: `radial-gradient(220px circle at var(--nx-mx) var(--nx-my), ${accentColor}, transparent 68%)`,
          WebkitMask:
            'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
        }}
      />

      <div className="relative z-[3] h-full">{children}</div>
    </Tag>
  );
};
