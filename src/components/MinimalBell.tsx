import React from 'react';

interface MinimalBellProps {
  /** Increments on each chime to trigger physical swing & concentric ripples */
  strikeKey: number;
  /** 0..1 progress for the circular outer halo during ringing */
  progress?: number;
}

export const MinimalBell: React.FC<MinimalBellProps> = ({
  strikeKey,
  progress,
}) => {
  const ringRadius = 46;
  const circumference = 2 * Math.PI * ringRadius;
  const clampedProgress = progress === undefined ? 0 : Math.min(1, Math.max(0, progress));
  const dashOffset = circumference * (1 - clampedProgress);

  const angleRad = clampedProgress * Math.PI * 2 - Math.PI / 2;
  const tipX = 52 + ringRadius * Math.cos(angleRad);
  const tipY = 52 + ringRadius * Math.sin(angleRad);

  return (
    <div
      data-testid="ceremony-bell"
      className="standby-bell-box relative flex items-center justify-center select-none"
      aria-hidden="true"
    >
      {/* Expanding monochrome hairline sound ripples per strike */}
      {strikeKey > 0 && (
        <div key={`ripples-${strikeKey}`} className="pointer-events-none absolute inset-0">
          <span className="bell-ripple absolute inset-1.5 rounded-full border border-white/40" />
          <span className="bell-ripple-delayed absolute inset-1.5 rounded-full border border-white/20" />
        </div>
      )}

      {/* Precision circular 3s/2s progress ring */}
      {progress !== undefined && (
        <svg viewBox="0 0 104 104" className="pointer-events-none absolute inset-0 h-full w-full">
          <circle
            cx="52"
            cy="52"
            r={ringRadius}
            fill="none"
            stroke="rgba(255, 255, 255, 0.14)"
            strokeWidth="1.2"
          />
          <circle
            cx="52"
            cy="52"
            r={ringRadius}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 52 52)"
          />
          {clampedProgress > 0.01 && clampedProgress < 0.995 && (
            <circle cx={tipX} cy={tipY} r="2.6" fill="#FFFFFF" />
          )}
        </svg>
      )}

      {/* Architectural Monochrome Line-Art Bell SVG with physical damped swing */}
      <svg
        key={`bell-${strikeKey}`}
        viewBox="0 0 120 120"
        className={strikeKey > 0 ? 'bell-swing-active relative z-10' : 'relative z-10'}
        style={{
          width: '48%',
          height: '48%',
          transformOrigin: '60px 18px',
        }}
      >
        <circle cx="60" cy="21" r="5" fill="none" stroke="#FFFFFF" strokeWidth="2.4" />
        <line
          x1="60"
          y1="11"
          x2="60"
          y2="16"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M60 27 C40 27 36 47 32 67 C30 76 26 81 21 84 L99 84 C94 81 90 76 88 67 C84 47 80 27 60 27 Z"
          fill="rgba(255,255,255,0.04)"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M35 76 L85 76"
          stroke="rgba(255,255,255,0.32)"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <g
          className={strikeKey > 0 ? 'bell-clapper-active' : ''}
          style={{ transformOrigin: '60px 66px' }}
        >
          <line
            x1="60"
            y1="84"
            x2="60"
            y2="92"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="60" cy="95" r="4.5" fill="#FFFFFF" />
        </g>
      </svg>
    </div>
  );
};
