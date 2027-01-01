import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MONTH_NUMBERS,
  TOTAL_GRAPES,
  loadStoredNickname,
  loadStoredPace,
  loadStoredWishes,
  saveStoredNickname,
  saveStoredPace,
  saveStoredWishes,
  type PaceSeconds,
} from './constants/wishes';
import {
  evaluateTimeline,
  formatCountdownParts,
  getClockPartsForOffset,
  getTargetTsForOffset,
  getTimezoneById,
  loadStoredTimezoneId,
  resolveChimeTrigger,
  saveStoredTimezoneId,
  syncBeijingTime,
  type TimeSyncResult,
  type TimezoneOption,
} from './utils/timeSync';
import { soundEngine } from './utils/soundEngine';
import { gravitySensor } from './utils/gravitySensor';
import { generatePosterDataUrl, type PosterMode } from './utils/posterGenerator';
import { useWakeLock } from './hooks/useWakeLock';
import { MinimalBell } from './components/MinimalBell';
import { FireworksCanvas } from './components/FireworksCanvas';
import { GrapeConstellation } from './components/GrapeConstellation';
import { WishEditorModal } from './components/WishEditorModal';
import { TimezoneModal } from './components/TimezoneModal';

type SessionMode = 'live' | 'rehearsal' | 'catchup';

interface ActiveSession {
  mode: SessionMode;
  /** Real UTC timestamp when preview/encore began at 23:59:55 */
  startedRealMs: number | null;
}

export const App: React.FC = () => {
  // User preferences persisted in localStorage (default pace: 3s, default tz: Beijing UTC+8)
  const [wishes, setWishes] = useState<string[]>(() => loadStoredWishes());
  const [nickname, setNickname] = useState<string>(() => loadStoredNickname());
  const [pace, setPace] = useState<PaceSeconds>(() => loadStoredPace());
  const [timezoneId, setTimezoneId] = useState<string>(() => loadStoredTimezoneId());

  // Unlock, audio, snow, and modals
  const [unlocked, setUnlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [snowEnabled, setSnowEnabled] = useState(true);
  const [audioState, setAudioState] = useState<AudioContextState | 'uninitialized'>('uninitialized');
  const [showMuteHint, setShowMuteHint] = useState(false);
  const [wishModalOpen, setWishModalOpen] = useState(false);
  const [tzModalOpen, setTzModalOpen] = useState(false);
  const [posterModalOpen, setPosterModalOpen] = useState(false);

  // Time sync state (UTC offset between server and device)
  const [timeSync, setTimeSync] = useState<TimeSyncResult>({
    offsetMs: 0,
    synced: false,
    rttMs: null,
    source: 'local',
  });
  const timeOffsetRef = useRef(0);
  const resyncPreMidnightDoneRef = useRef(false);
  const mountTimeRef = useRef<number>(Date.now());
  // Randomize pre-midnight resync lead time between 70s and 210s to eliminate synchronized 50k spikes
  const resyncLeadMsRef = useRef<number>(70_000 + Math.floor(Math.random() * 140_000));

  // Active timezone & midnight target UTC timestamp
  const activeTimezone = useMemo(() => getTimezoneById(timezoneId), [timezoneId]);
  const targetTs = useMemo(
    () => getTargetTsForOffset(activeTimezone.offsetMinutes),
    [activeTimezone.offsetMinutes],
  );
  const targetTsRef = useRef(targetTs);
  targetTsRef.current = targetTs;

  // Session state
  const [session, setSession] = useState<ActiveSession>({
    mode: 'live',
    startedRealMs: null,
  });
  const [completedThisSession, setCompletedThisSession] = useState(false);
  const [completedAtMs, setCompletedAtMs] = useState<number | null>(null);
  const [joinedMidCeremony, setJoinedMidCeremony] = useState(false);

  // High-precision animation-driven UTC timestamp
  const [realNowMs, setRealNowMs] = useState<number>(() => Date.now());
  const realNowMsRef = useRef<number>(realNowMs);
  realNowMsRef.current = realNowMs;
  const [chimeStrikeKey, setChimeStrikeKey] = useState(0);
  const [chimeBurstKey, setChimeBurstKey] = useState(0);

  // Poster state
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [posterError, setPosterError] = useState<string | null>(null);

  // Transition deduplication refs
  const lastCountdownDigitRef = useRef<number | null>(null);
  const lastProcessedGrapeRef = useRef<number>(-1);
  const celebrationPlayedRef = useRef(false);

  const { requestWakeLock } = useWakeLock();

  const runTimeSync = useCallback(async () => {
    const result = await syncBeijingTime(2500);
    timeOffsetRef.current = result.offsetMs;
    setTimeSync(result);
  }, []);

  useEffect(() => {
    void runTimeSync();
    gravitySensor.startIfUngated();
    const unsub = soundEngine.subscribeState(setAudioState);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runTimeSync();
        void soundEngine.resumeIfNeeded();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [runTimeSync]);

  useEffect(() => {
    if (!showMuteHint) return;
    const id = window.setTimeout(() => setShowMuteHint(false), 6500);
    return () => window.clearTimeout(id);
  }, [showMuteHint]);

  // Main requestAnimationFrame UTC clock loop + hidden-tab interval fallback so midnight NEVER misses in background tabs
  useEffect(() => {
    let rafId = 0;

    const advanceClock = () => {
      const current = Date.now() + timeOffsetRef.current;
      setRealNowMs(current);

      const currentTarget = targetTsRef.current;
      const leadMs = resyncLeadMsRef.current;
      // Only perform a jittered pre-midnight resync if the page has been open > 10 minutes
      if (
        !resyncPreMidnightDoneRef.current &&
        Date.now() - mountTimeRef.current > 10 * 60_000 &&
        current >= currentTarget - leadMs &&
        current < currentTarget - 30_000
      ) {
        resyncPreMidnightDoneRef.current = true;
        void runTimeSync();
      }
    };

    const tick = () => {
      advanceClock();
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    // rAF pauses when a browser tab is in the background; keep ticking while hidden so chimes fire at 00:00:00
    const bgTimerId = window.setInterval(() => {
      if (document.hidden) {
        advanceClock();
      }
    }, 250);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(bgTimerId);
    };
  }, [runTimeSync]);

  // Virtual display UTC timestamp: in live mode it is real UTC;
  // in preview/encore mode it runs live from 23:59:55 -> 00:00:00 -> 00:00:36+ in the selected timezone
  const displayNowMs = useMemo(() => {
    if (session.mode === 'live' || session.startedRealMs === null) {
      return realNowMs;
    }
    return targetTs - 5000 + Math.max(0, realNowMs - session.startedRealMs);
  }, [realNowMs, session.mode, session.startedRealMs, targetTs]);

  const timeline = useMemo(
    () => evaluateTimeline(displayNowMs, targetTs, pace),
    [displayNowMs, targetTs, pace],
  );
  const grapeProgressRef = useRef<number>(timeline.grapeProgress);
  grapeProgressRef.current = timeline.grapeProgress;

  const isPostMidnightIdle =
    unlocked &&
    session.mode === 'live' &&
    timeline.phase === 'COMPLETED' &&
    !completedThisSession;

  const isCelebrating =
    unlocked &&
    timeline.phase === 'COMPLETED' &&
    (session.mode !== 'live' || completedThisSession);

  // Drive ticks, 12 bells, in-place bell strikes, and celebration transition
  useEffect(() => {
    if (!unlocked || isPostMidnightIdle) return;

    if (timeline.phase === 'WAITING') {
      lastCountdownDigitRef.current = null;
      lastProcessedGrapeRef.current = -1;
      celebrationPlayedRef.current = false;
      return;
    }

    if (timeline.phase === 'COUNTDOWN_10S' && timeline.countdownDigit !== null) {
      if (lastCountdownDigitRef.current !== timeline.countdownDigit) {
        lastCountdownDigitRef.current = timeline.countdownDigit;
        soundEngine.playTick(timeline.countdownDigit);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(14);
          } catch {
            // Ignore unsupported vibrate
          }
        }
      }
      return;
    }

    if (timeline.phase === 'RINGING') {
      const triggerIdx = resolveChimeTrigger(
        lastProcessedGrapeRef.current,
        timeline.grapeIndex,
        grapeProgressRef.current,
        pace,
      );
      if (timeline.grapeIndex > lastProcessedGrapeRef.current) {
        lastProcessedGrapeRef.current = timeline.grapeIndex;
        if (triggerIdx !== null) {
          const isFinal = triggerIdx === TOTAL_GRAPES - 1;
          soundEngine.playBell(triggerIdx, isFinal);
          setChimeStrikeKey((k) => k + 1);
          setChimeBurstKey(triggerIdx + 1);
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try {
              navigator.vibrate(isFinal ? [35, 60, 45] : 26);
            } catch {
              // Ignore unsupported vibrate
            }
          }
        }
      }
      return;
    }

    if (timeline.phase === 'COMPLETED' && !celebrationPlayedRef.current) {
      celebrationPlayedRef.current = true;
      setCompletedThisSession(true);
      setCompletedAtMs(
        session.mode === 'catchup' ? realNowMsRef.current : timeline.completionTs,
      );
      soundEngine.playCelebration();
    }
  }, [
    unlocked,
    isPostMidnightIdle,
    timeline.phase,
    timeline.countdownDigit,
    timeline.grapeIndex,
    timeline.completionTs,
    pace,
    session.mode,
  ]);

  // Smoothly open the poster overlay 1.6s after the 12th chime finishes
  useEffect(() => {
    if (!isCelebrating) {
      setPosterModalOpen(false);
      return;
    }
    const id = window.setTimeout(() => {
      setPosterModalOpen(true);
    }, 1600);
    return () => window.clearTimeout(id);
  }, [isCelebrating]);

  // Generate native Canvas 2D poster once Goli font is ready
  useEffect(() => {
    if (!isCelebrating) return;
    let cancelled = false;

    const posterMode: PosterMode =
      session.mode === 'rehearsal'
        ? 'rehearsal'
        : session.mode === 'catchup'
          ? 'catchup'
          : 'official';
    const ts = completedAtMs ?? timeline.completionTs;

    const shareUrl = 'https://www.2027.calcdaily.cn';

    const renderPoster = async () => {
      if (typeof document !== 'undefined' && 'fonts' in document) {
        try {
          await document.fonts.load('600 120px Goli');
          await document.fonts.ready;
        } catch {
          // Proceed with fallback font if needed
        }
      }
      if (cancelled) return;
      try {
        const dataUrl = generatePosterDataUrl({
          wishes,
          nickname,
          completedAtMs: ts,
          offsetMinutes: activeTimezone.offsetMinutes,
          timezoneLabel: activeTimezone.label,
          mode: posterMode,
          shareUrl,
        });
        if (!cancelled) {
          setPosterUrl(dataUrl);
          setPosterError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setPosterError(err instanceof Error ? err.message : 'Failed to generate poster');
        }
      }
    };

    void renderPoster();
    return () => {
      cancelled = true;
    };
  }, [
    isCelebrating,
    wishes,
    nickname,
    session.mode,
    completedAtMs,
    timeline.completionTs,
    activeTimezone,
  ]);

  const resetCeremonyRefs = useCallback((initialGrape = -1) => {
    lastCountdownDigitRef.current = null;
    lastProcessedGrapeRef.current = initialGrape;
    celebrationPlayedRef.current = false;
    setChimeStrikeKey(0);
    setChimeBurstKey(0);
    setPosterUrl(null);
    setPosterError(null);
    setPosterModalOpen(false);
  }, []);

  const handleUnlock = () => {
    // Synchronously unlock both HTML5 <audio> pool and Web Audio inside user gesture BEFORE any popups/awaits
    void soundEngine.unlockAudio(true);
    void requestWakeLock();
    if (snowEnabled) {
      void gravitySensor.requestPermissionFromGesture();
    }

    const current = Date.now() + timeOffsetRef.current;
    const snap = evaluateTimeline(current, targetTs, pace);

    if (snap.phase === 'RINGING') {
      const initialGrape = snap.grapeProgress > 0.25 ? snap.grapeIndex : snap.grapeIndex - 1;
      resetCeremonyRefs(initialGrape);
      setJoinedMidCeremony(snap.grapeIndex > 0);
      setCompletedThisSession(false);
    } else if (snap.phase === 'COMPLETED') {
      resetCeremonyRefs(TOTAL_GRAPES);
      setCompletedThisSession(false);
    } else {
      resetCeremonyRefs(-1);
      setJoinedMidCeremony(false);
      setCompletedThisSession(false);
    }

    setUnlocked(true);
    setShowMuteHint(true);
  };

  const handleStartSimulated = (mode: 'rehearsal' | 'catchup') => {
    soundEngine.warmUpFromGesture();
    void requestWakeLock();
    const current = Date.now() + timeOffsetRef.current;
    resetCeremonyRefs(-1);
    setCompletedThisSession(false);
    setCompletedAtMs(null);
    setJoinedMidCeremony(false);
    setSession({
      mode,
      startedRealMs: current,
    });
  };

  const handleReturnToLive = () => {
    const current = Date.now() + timeOffsetRef.current;
    const snap = evaluateTimeline(current, targetTs, pace);
    const initialGrape =
      snap.phase === 'RINGING'
        ? snap.grapeProgress > 0.25
          ? snap.grapeIndex
          : snap.grapeIndex - 1
        : -1;
    resetCeremonyRefs(initialGrape);
    setCompletedThisSession(false);
    setCompletedAtMs(null);
    setJoinedMidCeremony(false);
    setSession({
      mode: 'live',
      startedRealMs: null,
    });
  };

  const handleSelectTimezone = (tz: TimezoneOption) => {
    setTimezoneId(tz.id);
    saveStoredTimezoneId(tz.id);
    resyncPreMidnightDoneRef.current = false;

    const nextTarget = getTargetTsForOffset(tz.offsetMinutes);
    const current = Date.now() + timeOffsetRef.current;
    const snap = evaluateTimeline(current, nextTarget, pace);
    const initialGrape =
      snap.phase === 'RINGING'
        ? snap.grapeProgress > 0.25
          ? snap.grapeIndex
          : snap.grapeIndex - 1
        : -1;
    resetCeremonyRefs(initialGrape);
    setCompletedThisSession(false);
    setCompletedAtMs(null);
    setJoinedMidCeremony(snap.phase === 'RINGING' && snap.grapeIndex > 0);
    setSession({
      mode: 'live',
      startedRealMs: null,
    });
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    soundEngine.setMuted(nextMuted);
    if (!nextMuted) {
      soundEngine.warmUpFromGesture();
      soundEngine.playPreviewBell();
    }
  };

  const handleTestBell = () => {
    if (muted) {
      setMuted(false);
      soundEngine.setMuted(false);
    }
    soundEngine.warmUpFromGesture();
    soundEngine.playPreviewBell();
  };

  const handleSaveWishes = (nextWishes: string[], nextNickname: string, nextPace: PaceSeconds) => {
    setWishes(nextWishes);
    setNickname(nextNickname);
    setPace(nextPace);
    saveStoredWishes(nextWishes);
    saveStoredNickname(nextNickname);
    saveStoredPace(nextPace);
  };

  const handleDownloadPoster = () => {
    if (!posterUrl) return;
    const link = document.createElement('a');
    link.href = posterUrl;
    link.download = `2027-12-grapes-${activeTimezone.id}-${session.mode}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const liveClock = getClockPartsForOffset(displayNowMs, activeTimezone.offsetMinutes);
  const countdown = formatCountdownParts(timeline.remainingMs);
  const audioInterrupted = unlocked && !muted && audioState !== 'running' && audioState !== 'uninitialized';

  const activeGrapeIdx = timeline.phase === 'RINGING' ? timeline.grapeIndex : -1;
  const activeWish = activeGrapeIdx >= 0 ? wishes[activeGrapeIdx] ?? '' : '';
  const litGrapes =
    timeline.phase === 'RINGING'
      ? activeGrapeIdx
      : isCelebrating
        ? TOTAL_GRAPES
        : 0;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-black text-white">
      {/* Subtle monochrome edge pulse on bell strike */}
      {timeline.phase === 'RINGING' && chimeStrikeKey > 0 && (
        <div
          key={`edge-${chimeStrikeKey}`}
          className="edge-chime-pulse pointer-events-none fixed inset-0 z-20"
          style={{ boxShadow: 'inset 0 0 56px rgba(255, 255, 255, 0.14)' }}
          aria-hidden="true"
        />
      )}

      {/* Cinema bokeh snowfall + silver-white sparks & celebration fireworks */}
      <FireworksCanvas
        chimeBurstKey={chimeBurstKey}
        celebrating={isCelebrating}
        snowEnabled={snowEnabled}
      />

      {/* STATE 0: LOCKED ENTRY */}
      {!unlocked && (
        <main className="standby-locked relative z-20 flex h-full flex-col items-center justify-between px-6 text-center">
          <div className="h-2" />

          <div className="flex flex-col items-center">
            <p className="font-goli standby-locked-year leading-[0.88] font-semibold tracking-[-0.04em] text-white">
              2027
            </p>
            <h1 className="font-goli standby-locked-subtitle mt-4 text-xs font-medium tracking-[0.26em] text-white/45">
              TWELVE GRAPES
            </h1>

            <button
              type="button"
              onClick={handleUnlock}
              className="font-goli standby-locked-cta rounded-full bg-white px-9 py-3 text-xs font-semibold tracking-[0.14em] text-black transition-transform duration-200 active:scale-[0.96] hover:bg-white/90"
            >
              ENABLE SOUND
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTzModalOpen(true)}
            className="font-goli text-[11px] tracking-[0.16em] text-white/30 transition-colors hover:text-white/70"
          >
            {activeTimezone.label} ▾
          </button>
        </main>
      )}

      {/* UNLOCKED TOP BAR — Fixed overlay so banners/headers NEVER shift the center clock */}
      {unlocked && (
        <header className="standby-header fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 pb-1">
          {/* Left: Pure UTC Timezone Selector (never shows city names on main screen) */}
          <div className="font-goli flex shrink-0 items-center whitespace-nowrap text-[11px] tracking-[0.12em]">
            {session.mode !== 'live' ? (
              <span className="flex items-center gap-1.5 text-white/75">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white" />
                <span>
                  {session.mode === 'rehearsal' ? 'PREVIEW' : 'ENCORE'} · {activeTimezone.label}
                </span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setTzModalOpen(true)}
                title="Change timezone"
                aria-label="Change timezone"
                className="flex items-center gap-1.5 text-white/45 transition-colors hover:text-white"
              >
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    timeSync.synced ? 'bg-white' : 'bg-white/30'
                  }`}
                />
                <span>{activeTimezone.label}</span>
                <span className="text-[9px] text-white/35">▾</span>
              </button>
            )}
          </div>

          {/* Right: SNOW toggle, CHIME / EXIT, Mute */}
          <div className="font-goli flex shrink-0 items-center gap-4 sm:gap-5">
            <button
              type="button"
              onClick={() => {
                const next = !snowEnabled;
                setSnowEnabled(next);
                if (next) {
                  void gravitySensor.requestPermissionFromGesture();
                }
              }}
              title={snowEnabled ? 'Turn off snow' : 'Turn on snow'}
              aria-label={snowEnabled ? 'Turn off snow' : 'Turn on snow'}
              className={`shrink-0 whitespace-nowrap text-[11px] tracking-[0.12em] transition-colors ${
                snowEnabled ? 'text-white' : 'text-white/35 hover:text-white/80'
              }`}
            >
              SNOW
            </button>

            {session.mode !== 'live' ? (
              <button
                type="button"
                onClick={handleReturnToLive}
                className="shrink-0 whitespace-nowrap text-[11px] tracking-[0.12em] text-white/65 transition-colors hover:text-white"
              >
                EXIT
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleTestBell}
                  title="Test chime"
                  aria-label="Test chime"
                  className="shrink-0 whitespace-nowrap text-[11px] tracking-[0.12em] text-white/40 transition-colors hover:text-white"
                >
                  CHIME
                </button>

                <button
                  type="button"
                  onClick={handleToggleMute}
                  title={muted ? 'Unmute' : 'Mute'}
                  aria-label={muted ? 'Unmute' : 'Mute'}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center transition-colors ${
                    muted ? 'text-white/25' : 'text-white/55 hover:text-white'
                  }`}
                >
                  {muted ? (
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.4">
                      <path d="M3 6.2h2.2L8.4 3.5v9L5.2 9.8H3V6.2Z" strokeLinejoin="round" />
                      <path d="m11 6 3 4M14 6l-3 4" strokeLinecap="round" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.4">
                      <path d="M3 6.2h2.2L8.4 3.5v9L5.2 9.8H3V6.2Z" strokeLinejoin="round" />
                      <path d="M11 5.6a3.4 3.4 0 0 1 0 4.8M12.9 3.8a6 6 0 0 1 0 8.4" strokeLinecap="round" />
                    </svg>
                  )}
                </button>
              </>
            )}
          </div>
        </header>
      )}

      {/* Floating top hints — Fixed overlay so appearing/disappearing NEVER shifts the center clock */}
      {unlocked && audioInterrupted && (
        <div className="standby-hint fixed inset-x-0 z-30 flex justify-center px-5">
          <button
            type="button"
            onClick={() => void soundEngine.unlockAudio(true)}
            className="font-goli rounded-full bg-white px-4 py-1 text-[11px] font-semibold tracking-[0.08em] text-black"
          >
            AUDIO PAUSED · TAP TO RESUME
          </button>
        </div>
      )}

      {unlocked && !audioInterrupted && showMuteHint && timeline.phase === 'WAITING' && (
        <div className="standby-hint fixed inset-x-0 z-30 flex justify-center px-5">
          <button
            type="button"
            onClick={() => setShowMuteHint(false)}
            className="font-goli text-[11px] tracking-[0.1em] text-white/35 transition-colors hover:text-white/65"
          >
            NO SOUND? TURN OFF SILENT SWITCH
          </button>
        </div>
      )}

      {/* LOCKED CENTER STANDBY CLOCK STAGE — Geometrically welded to exact viewport center (0.00px shift) */}
      {unlocked && (
        <main className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center px-4">
          <div className="relative flex flex-col items-center">
            {/* ABSOLUTE TOP ANCHOR ABOVE CLOCK: Bell during Ringing, -10S countdown, or New Year banner */}
            <div className="standby-top-anchor absolute bottom-full left-1/2 flex -translate-x-1/2 flex-col items-center whitespace-nowrap">
              {timeline.phase === 'RINGING' && activeGrapeIdx >= 0 && (
                <div className="standby-bell-stage">
                  <MinimalBell strikeKey={chimeStrikeKey} progress={timeline.grapeProgress} />
                  <div
                    key={`wish-${activeGrapeIdx}`}
                    className="standby-bell-wish wish-reveal font-goli flex items-center gap-2 text-xs tracking-[0.18em] sm:text-sm"
                  >
                    <span className="text-white/40">{MONTH_NUMBERS[activeGrapeIdx]} / 12</span>
                    <span className="text-white/20">·</span>
                    <span className="font-medium text-white">{activeWish}</span>
                  </div>
                </div>
              )}

              {timeline.phase === 'COUNTDOWN_10S' && timeline.countdownDigit !== null && (
                <div className="standby-countdown-box flex items-center justify-center">
                  <span
                    key={`cd-${timeline.countdownDigit}`}
                    data-testid="countdown-digit"
                    className="standby-countdown-digit countdown-shrink-fade font-goli leading-none font-semibold tracking-[-0.04em] text-white select-none"
                  >
                    {timeline.countdownDigit}
                  </span>
                </div>
              )}

              {isCelebrating && (
                <p className="wish-reveal font-goli text-xs font-medium tracking-[0.28em] text-white/65 sm:text-sm">
                  HAPPY NEW YEAR · 2027
                </p>
              )}
            </div>

            {/* MONUMENTAL GOLI LIVE CLOCK — Exact geometric center, 0px layout shift across all states */}
            <div
              data-testid="standby-clock"
              className="font-goli standby-clock flex items-center justify-center text-white select-none"
              aria-label={`Live ${activeTimezone.label} Time`}
            >
              <span>{liveClock.hours}</span>
              <span className="standby-colon">:</span>
              <span>{liveClock.minutes}</span>
              <span className="standby-colon">:</span>
              <span>{liveClock.seconds}</span>
            </div>

            {/* ABSOLUTE BOTTOM ANCHOR BELOW CLOCK: Date + Countdown-to-2027 + 12 monochrome dots */}
            <div className="standby-bottom-anchor absolute top-full left-1/2 flex -translate-x-1/2 items-center whitespace-nowrap">
              <p className="font-goli text-xs tracking-[0.14em] text-white/38">
                {timeline.phase === 'WAITING' ? (
                  <>
                    <span>{liveClock.dateStr}</span>
                    <span className="mx-2 text-white/20">·</span>
                    <span>
                      -{countdown.totalHours}:{countdown.minutes}:{countdown.seconds}
                    </span>
                  </>
                ) : (
                  <span>{liveClock.dateStr}</span>
                )}
              </p>
              <GrapeConstellation litCount={litGrapes} activeIndex={activeGrapeIdx} />
            </div>
          </div>
        </main>
      )}

      {/* FIXED BOTTOM CONTROLS — Pinned cleanly to viewport bottom, never shifts the clock */}
      {unlocked && (
        <footer className="standby-footer fixed inset-x-0 bottom-0 z-30 flex items-center justify-center gap-3 px-4">
          {timeline.phase === 'WAITING' && (
            <>
              <button
                type="button"
                onClick={() => handleStartSimulated('rehearsal')}
                className="standby-footer-btn font-goli whitespace-nowrap rounded-full border border-white/20 px-6 py-2 text-[11px] tracking-[0.14em] text-white/85 transition-all active:scale-[0.97] hover:border-white/50 hover:text-white"
              >
                PREVIEW
              </button>
              <button
                type="button"
                onClick={() => setWishModalOpen(true)}
                className="standby-footer-btn font-goli whitespace-nowrap rounded-full border border-white/12 px-6 py-2 text-[11px] tracking-[0.14em] text-white/50 transition-all active:scale-[0.97] hover:border-white/30 hover:text-white"
              >
                WISHES · {pace}S
              </button>
            </>
          )}

          {isPostMidnightIdle && (
            <>
              <button
                type="button"
                onClick={() => handleStartSimulated('catchup')}
                className="standby-footer-btn font-goli whitespace-nowrap rounded-full bg-white px-6 py-2 text-[11px] font-semibold tracking-[0.14em] text-black transition-transform active:scale-[0.97] hover:bg-white/90"
              >
                PLAY 12 CHIMES
              </button>
              <button
                type="button"
                onClick={() => setWishModalOpen(true)}
                className="standby-footer-btn font-goli whitespace-nowrap rounded-full border border-white/15 px-5 py-2 text-[11px] tracking-[0.14em] text-white/60 transition-colors hover:border-white/35 hover:text-white"
              >
                WISHES
              </button>
            </>
          )}

          {timeline.phase === 'RINGING' && joinedMidCeremony && session.mode === 'live' && (
            <button
              type="button"
              onClick={() => handleStartSimulated('catchup')}
              className="font-goli text-[11px] tracking-[0.14em] text-white/45 underline underline-offset-4 hover:text-white"
            >
              REPLAY FROM 01
            </button>
          )}

          {isCelebrating && !posterModalOpen && (
            <>
              <button
                type="button"
                onClick={() => setPosterModalOpen(true)}
                className="standby-footer-btn font-goli whitespace-nowrap rounded-full bg-white px-6 py-2 text-[11px] font-semibold tracking-[0.14em] text-black transition-transform active:scale-[0.97] hover:bg-white/90"
              >
                POSTER
              </button>
              <button
                type="button"
                onClick={() =>
                  handleStartSimulated(session.mode === 'catchup' ? 'catchup' : 'rehearsal')
                }
                className="standby-footer-btn font-goli whitespace-nowrap rounded-full border border-white/15 px-5 py-2 text-[11px] tracking-[0.14em] text-white/60 transition-colors hover:border-white/35 hover:text-white"
              >
                REPLAY
              </button>
            </>
          )}
        </footer>
      )}

      {/* CELEBRATION POSTER OVERLAY */}
      {isCelebrating && posterModalOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 px-5 py-6 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="2027 Twelve Grapes Poster"
          onClick={() => setPosterModalOpen(false)}
        >
          <div
            className="modal-reveal flex max-h-[92dvh] flex-col items-center justify-center text-center landscape:flex-row landscape:gap-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full max-w-[276px] sm:max-w-[308px] landscape:w-auto landscape:max-w-none">
              {posterUrl ? (
                <div className="overflow-hidden rounded-2xl border border-white/15 bg-black">
                  <img
                    src={posterUrl}
                    alt="2027 Twelve Grapes Poster"
                    className="poster-saveable block h-auto w-full landscape:h-[78dvh] landscape:w-auto"
                    draggable={false}
                  />
                </div>
              ) : posterError ? (
                <div className="rounded-2xl border border-white/12 px-5 py-12 text-xs text-white/45">
                  {posterError}
                </div>
              ) : (
                <div className="font-goli flex aspect-[9/16] w-full items-center justify-center rounded-2xl border border-white/12 text-xs tracking-[0.14em] text-white/40 landscape:h-[78dvh] landscape:w-auto">
                  RENDERING…
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-col items-center landscape:mt-0 landscape:items-start landscape:text-left">
              <p className="font-goli text-2xl font-semibold tracking-[-0.03em] text-white landscape:text-4xl">
                2027
              </p>
              <p className="font-goli mt-1 text-[11px] tracking-[0.12em] text-white/45">
                LONG PRESS POSTER TO SAVE
              </p>

              <div className="mt-4 flex items-center gap-2 landscape:mt-6 landscape:flex-col landscape:items-stretch">
                <button
                  type="button"
                  onClick={handleDownloadPoster}
                  disabled={!posterUrl}
                  className="font-goli shrink-0 whitespace-nowrap rounded-full bg-white px-5 py-2 text-[11px] font-semibold tracking-[0.12em] text-black transition-all active:scale-[0.97] disabled:opacity-35 hover:bg-white/90"
                >
                  SAVE IMAGE
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWishModalOpen(true)}
                    className="font-goli shrink-0 whitespace-nowrap rounded-full border border-white/15 px-4 py-2 text-[11px] tracking-[0.1em] text-white/75 transition-colors hover:border-white/35 hover:text-white"
                  >
                    WISHES
                  </button>
                  <button
                    type="button"
                    onClick={() => setPosterModalOpen(false)}
                    className="font-goli shrink-0 whitespace-nowrap rounded-full border border-white/12 px-4 py-2 text-[11px] tracking-[0.1em] text-white/45 transition-colors hover:border-white/30 hover:text-white"
                  >
                    CLOCK
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Timezone Selector Modal */}
      <TimezoneModal
        open={tzModalOpen}
        selectedId={timezoneId}
        nowUtcMs={realNowMs}
        onClose={() => setTzModalOpen(false)}
        onSelect={handleSelectTimezone}
      />

      {/* Minimalist English Wish & Pace Drawer */}
      <WishEditorModal
        open={wishModalOpen}
        wishes={wishes}
        nickname={nickname}
        pace={pace}
        onClose={() => setWishModalOpen(false)}
        onSave={handleSaveWishes}
      />
    </div>
  );
};
