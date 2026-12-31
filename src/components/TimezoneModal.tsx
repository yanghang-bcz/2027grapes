import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  TIMEZONE_OPTIONS,
  getClockPartsForOffset,
  getDeviceNewYearOffsetMinutes,
  type TimezoneOption,
} from '../utils/timeSync';

interface TimezoneModalProps {
  open: boolean;
  selectedId: string;
  nowUtcMs: number;
  onClose: () => void;
  onSelect: (tz: TimezoneOption) => void;
}

export const TimezoneModal: React.FC<TimezoneModalProps> = ({
  open,
  selectedId,
  nowUtcMs,
  onClose,
  onSelect,
}) => {
  const [query, setQuery] = useState('');
  const selectedRef = useRef<HTMLButtonElement | null>(null);
  const deviceOffset = useMemo(() => getDeviceNewYearOffsetMinutes(), []);

  useEffect(() => {
    if (open) {
      setQuery('');
      // Smoothly bring the currently selected UTC offset into view
      window.requestAnimationFrame(() => {
        selectedRef.current?.scrollIntoView({ block: 'center' });
      });
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TIMEZONE_OPTIONS;
    return TIMEZONE_OPTIONS.filter(
      (tz) =>
        tz.label.toLowerCase().includes(q) ||
        tz.cities.toLowerCase().includes(q),
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-md sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Select timezone"
      onClick={onClose}
    >
      <div
        className="flex max-h-[84dvh] w-full max-w-sm flex-col rounded-t-[28px] border border-white/12 bg-[#0C0C0C] shadow-2xl sm:rounded-[28px]"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <span className="h-1 w-9 rounded-full bg-white/20" />
        </div>

        {/* Header */}
        <div className="standby-modal-header flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div>
            <h2 className="font-goli text-sm font-medium tracking-[0.12em] text-white">
              TIMEZONE
            </h2>
            <p className="mt-0.5 text-[11px] text-white/40">UTC+14 to UTC-12</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="font-goli rounded-full px-2.5 py-1 text-[11px] tracking-[0.08em] text-white/50 transition-colors hover:text-white"
          >
            CLOSE
          </button>
        </div>

        {/* Minimal search input for city or UTC offset */}
        <div className="border-b border-white/[0.06] px-4 py-2.5">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search UTC or city…"
            className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2 text-xs text-white placeholder-white/30 outline-none focus:border-white/30"
          />
        </div>

        {/* Complete global timezone list */}
        <div className="flex-1 space-y-1.5 overflow-y-auto px-4 py-3">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-white/35">No matching timezone</p>
          ) : (
            filtered.map((tz) => {
              const isSelected = tz.id === selectedId;
              const isDeviceLocal = tz.offsetMinutes === deviceOffset;
              const parts = getClockPartsForOffset(nowUtcMs, tz.offsetMinutes);
              return (
                <button
                  key={tz.id}
                  ref={isSelected ? selectedRef : null}
                  type="button"
                  onClick={() => {
                    onSelect(tz);
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-all ${
                    isSelected
                      ? 'bg-white text-black'
                      : 'bg-white/[0.025] text-white hover:bg-white/[0.07]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-goli text-xs font-semibold tracking-[0.08em]">
                        {tz.label}
                      </span>
                      {isDeviceLocal && (
                        <span
                          className={`font-goli rounded-full px-1.5 py-0.5 text-[9px] font-medium tracking-[0.08em] ${
                            isSelected
                              ? 'bg-black/10 text-black/65'
                              : 'bg-white/10 text-white/55'
                          }`}
                        >
                          LOCAL
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-0.5 truncate text-[11px] ${
                        isSelected ? 'text-black/55' : 'text-white/38'
                      }`}
                    >
                      {tz.cities}
                    </p>
                  </div>

                  <span
                    className={`font-goli shrink-0 text-xs font-medium tracking-[0.06em] ${
                      isSelected ? 'text-black/85' : 'text-white/55'
                    }`}
                  >
                    {parts.hours}:{parts.minutes}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
