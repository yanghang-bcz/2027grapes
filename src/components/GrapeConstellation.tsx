import React from 'react';
import { TOTAL_GRAPES } from '../constants/wishes';

interface GrapeConstellationProps {
  /** Number of grapes already illuminated (0..12) */
  litCount: number;
  /** Currently active grape index (0..11) during ringing, or -1 */
  activeIndex?: number;
}

export const GrapeConstellation: React.FC<GrapeConstellationProps> = ({
  litCount,
  activeIndex = -1,
}) => {
  return (
    <div
      className="flex items-center justify-center gap-2.5 sm:gap-3"
      aria-label={`${Math.max(0, litCount)} of ${TOTAL_GRAPES} grapes`}
    >
      {Array.from({ length: TOTAL_GRAPES }, (_, idx) => {
        const isActive = idx === activeIndex;
        const isLit = idx < litCount || isActive;

        return (
          <span
            key={idx}
            className="relative flex items-center justify-center transition-all duration-300"
            style={{
              width: isActive ? 10 : 7,
              height: isActive ? 10 : 7,
            }}
          >
            {isActive && (
              <span
                className="absolute -inset-1.5 animate-ping rounded-full bg-white/35"
                style={{ animationDuration: '2s' }}
              />
            )}
            <span
              className="block h-full w-full rounded-full transition-all duration-300"
              style={{
                backgroundColor: isLit ? '#FFFFFF' : 'rgba(255, 255, 255, 0.16)',
              }}
            />
          </span>
        );
      })}
    </div>
  );
};
