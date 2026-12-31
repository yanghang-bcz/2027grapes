import React, { useEffect, useState } from 'react';
import {
  DEFAULT_WISHES,
  MAX_NICKNAME_LENGTH,
  MAX_WISH_LENGTH,
  MONTH_NUMBERS,
  type PaceSeconds,
  sanitizeNickname,
  sanitizeWish,
} from '../constants/wishes';

interface WishEditorModalProps {
  open: boolean;
  wishes: string[];
  nickname: string;
  pace: PaceSeconds;
  onClose: () => void;
  onSave: (nextWishes: string[], nextNickname: string, nextPace: PaceSeconds) => void;
}

export const WishEditorModal: React.FC<WishEditorModalProps> = ({
  open,
  wishes,
  nickname,
  pace,
  onClose,
  onSave,
}) => {
  const [draftWishes, setDraftWishes] = useState<string[]>(wishes);
  const [draftNickname, setDraftNickname] = useState<string>(nickname);
  const [draftPace, setDraftPace] = useState<PaceSeconds>(pace);

  useEffect(() => {
    if (open) {
      setDraftWishes([...wishes]);
      setDraftNickname(nickname);
      setDraftPace(pace);
    }
  }, [open, wishes, nickname, pace]);

  if (!open) return null;

  const isDefault = DEFAULT_WISHES.every((w, i) => draftWishes[i] === w);

  const handleResetDefault = () => {
    setDraftWishes([...DEFAULT_WISHES]);
  };

  const handleChangeWish = (idx: number, value: string) => {
    const trimmedChars = Array.from(value).slice(0, MAX_WISH_LENGTH).join('');
    setDraftWishes((prev) => {
      const next = [...prev];
      next[idx] = trimmedChars;
      return next;
    });
  };

  const handleConfirm = () => {
    const cleaned = draftWishes.map((w, idx) => sanitizeWish(w, DEFAULT_WISHES[idx]));
    onSave(cleaned, sanitizeNickname(draftNickname), draftPace);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-md sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Edit wishes and chime pace"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86dvh] w-full max-w-md flex-col rounded-t-[28px] border border-white/12 bg-[#0C0C0C] shadow-2xl sm:rounded-[28px]"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <span className="h-1 w-9 rounded-full bg-white/20" />
        </div>

        {/* Header */}
        <div className="standby-modal-header flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-goli text-sm font-medium tracking-[0.1em] text-white">
              WISHES & PACE
            </h2>
            <p className="mt-0.5 text-[11px] text-white/40">Default or custom · Printed on poster</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="font-goli shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] tracking-[0.08em] text-white/50 transition-colors hover:text-white"
          >
            CLOSE
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Pace & Name row */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3">
              <label className="font-goli block whitespace-nowrap text-[10px] tracking-[0.12em] text-white/40">
                PACE / GRAPE
              </label>
              <div className="mt-2 flex gap-1.5">
                {([3, 2] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setDraftPace(sec)}
                    className={`font-goli flex-1 whitespace-nowrap rounded-xl py-1.5 text-xs transition-all ${
                      draftPace === sec
                        ? 'bg-white font-semibold text-black'
                        : 'text-white/50 hover:text-white'
                    }`}
                  >
                    {sec}S
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3">
              <label
                htmlFor="poster-nickname"
                className="font-goli block whitespace-nowrap text-[10px] tracking-[0.12em] text-white/40"
              >
                NAME (OPTIONAL)
              </label>
              <input
                id="poster-nickname"
                type="text"
                value={draftNickname}
                onChange={(e) =>
                  setDraftNickname(Array.from(e.target.value).slice(0, MAX_NICKNAME_LENGTH).join(''))
                }
                placeholder="Your name"
                className="mt-2 w-full bg-transparent text-xs text-white placeholder-white/25 outline-none"
              />
            </div>
          </div>

          {/* 12 months header + optional reset to default 2-char wishes */}
          <div className="flex items-center justify-between">
            <span className="font-goli text-[10px] tracking-[0.12em] text-white/40">
              12 MONTHS
            </span>
            {!isDefault && (
              <button
                type="button"
                onClick={handleResetDefault}
                className="font-goli text-[10px] tracking-[0.1em] text-white/50 transition-colors hover:text-white"
              >
                RESET DEFAULT
              </button>
            )}
          </div>

          {/* 12 months inputs */}
          <div className="grid grid-cols-2 gap-2">
            {MONTH_NUMBERS.map((num, idx) => (
              <label
                key={num}
                className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 transition-colors focus-within:border-white/40"
              >
                <span className="font-goli text-xs font-medium text-white/35">{num}</span>
                <input
                  type="text"
                  value={draftWishes[idx] ?? ''}
                  onChange={(e) => handleChangeWish(idx, e.target.value)}
                  placeholder={DEFAULT_WISHES[idx]}
                  className="min-w-0 flex-1 bg-transparent text-sm font-normal text-white placeholder-white/25 outline-none"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="standby-modal-footer border-t border-white/[0.08] px-5 pt-4">
          <button
            type="button"
            onClick={handleConfirm}
            className="font-goli w-full rounded-full bg-white py-3 text-xs font-semibold tracking-[0.14em] text-black transition-all active:scale-[0.98] hover:bg-white/90"
          >
            DONE
          </button>
        </div>
      </div>
    </div>
  );
};
