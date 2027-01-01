import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WISHES,
  MAX_NICKNAME_LENGTH,
  MAX_WISH_LENGTH,
  loadStoredPace,
  normalizeWishList,
  sanitizeNickname,
  sanitizeWish,
} from '../constants/wishes';
import {
  TARGET_TS,
  TIMEZONE_OPTIONS,
  computeSafeServerOffset,
  evaluateTimeline,
  formatBeijingDateTime,
  formatCountdownParts,
  getBeijingClockParts,
  getClockPartsForOffset,
  getTargetTsForOffset,
  resolveChimeTrigger,
  resolveTimezoneIdForOffset,
} from './timeSync';
import { mapDeviceGravityToCanvas } from './gravitySensor';

describe('TARGET_TS, multi-timezone math, and default pace', () => {
  it('defaults chime pace strictly to 3 seconds', () => {
    expect(loadStoredPace()).toBe(3);
  });

  it('covers every whole UTC offset from UTC+14 to UTC-12 plus fractional zones', () => {
    for (let h = -12; h <= 14; h++) {
      expect(TIMEZONE_OPTIONS.some((tz) => tz.offsetMinutes === h * 60)).toBe(true);
    }
    // Verify key fractional offsets (India +5:30, Nepal +5:45, Newfoundland -3:30, Chatham +13:45)
    expect(TIMEZONE_OPTIONS.some((tz) => tz.offsetMinutes === 5 * 60 + 30)).toBe(true);
    expect(TIMEZONE_OPTIONS.some((tz) => tz.offsetMinutes === 5 * 60 + 45)).toBe(true);
    expect(TIMEZONE_OPTIONS.some((tz) => tz.offsetMinutes === -(3 * 60 + 30))).toBe(true);
    expect(TIMEZONE_OPTIONS.some((tz) => tz.offsetMinutes === 13 * 60 + 45)).toBe(true);

    for (const tz of TIMEZONE_OPTIONS) {
      const target = getTargetTsForOffset(tz.offsetMinutes);
      const parts = getClockPartsForOffset(target, tz.offsetMinutes);
      expect(parts.dateStr).toBe('2027.01.01');
      expect(parts.timeStr).toBe('00:00:00');
    }
  });

  it('locks TARGET_TS to 2027-01-01 00:00:00 UTC+8', () => {
    expect(TARGET_TS).toBe(Date.UTC(2026, 11, 31, 16, 0, 0));
    expect(formatBeijingDateTime(TARGET_TS, 'dash')).toBe('2027-01-01 00:00:00');
    expect(formatBeijingDateTime(TARGET_TS + 36_000, 'dot')).toBe('2027.01.01 00:00:36');
    expect(formatBeijingDateTime(TARGET_TS - 1_000, 'dash')).toBe('2026-12-31 23:59:59');
  });

  it('extracts live Beijing clock parts accurately for StandBy display', () => {
    const beforeMidnight = getBeijingClockParts(TARGET_TS - 5_000);
    expect(beforeMidnight.dateStr).toBe('2026.12.31');
    expect(beforeMidnight.hours).toBe('23');
    expect(beforeMidnight.minutes).toBe('59');
    expect(beforeMidnight.seconds).toBe('55');

    const midnight = getBeijingClockParts(TARGET_TS);
    expect(midnight.dateStr).toBe('2027.01.01');
    expect(midnight.hours).toBe('00');
    expect(midnight.minutes).toBe('00');
    expect(midnight.seconds).toBe('00');
  });

  it('formats countdown cleanly with totalHours and days', () => {
    const parts25h = formatCountdownParts(25 * 3600 * 1000 + 5 * 60 * 1000 + 9 * 1000);
    expect(parts25h.days).toBe(1);
    expect(parts25h.totalHours).toBe('25');
    expect(parts25h.minutes).toBe('05');
    expect(parts25h.seconds).toBe('09');
  });

  it('auto-resolves local device timezone for global users and falls back safely', () => {
    expect(resolveTimezoneIdForOffset(8 * 60)).toBe('utc+8');
    expect(resolveTimezoneIdForOffset(9 * 60)).toBe('utc+9');
    expect(resolveTimezoneIdForOffset(13 * 60)).toBe('utc+13');
    expect(resolveTimezoneIdForOffset(5 * 60 + 45)).toBe('utc+5:45');
    expect(resolveTimezoneIdForOffset(0)).toBe('utc+0');
    expect(resolveTimezoneIdForOffset(-5 * 60)).toBe('utc-5');
    expect(resolveTimezoneIdForOffset(-(3 * 60 + 30))).toBe('utc-3:30');
    expect(resolveTimezoneIdForOffset(-8 * 60)).toBe('utc-8');
    expect(resolveTimezoneIdForOffset(123)).toBe('utc+8');
  });

  it('rings all 12 chimes strictly on time at 2027-01-01 00:00:00 across all 36 timezones', () => {
    for (const tz of TIMEZONE_OPTIONS) {
      const target = getTargetTsForOffset(tz.offsetMinutes);

      // 1ms before local midnight: still 2026-12-31 23:59:59, countdown digit 1
      const beforeParts = getClockPartsForOffset(target - 1, tz.offsetMinutes);
      expect(beforeParts.dateStr).toBe('2026.12.31');
      expect(beforeParts.timeStr).toBe('23:59:59');

      for (const pace of [3, 2] as const) {
        const beforeSnap = evaluateTimeline(target - 1, target, pace);
        expect(beforeSnap.phase).toBe('COUNTDOWN_10S');
        expect(beforeSnap.countdownDigit).toBe(1);

        // Exact local midnight 2027-01-01 00:00:00: Chime #1 triggers immediately
        const atMidnightParts = getClockPartsForOffset(target, tz.offsetMinutes);
        expect(atMidnightParts.dateStr).toBe('2027.01.01');
        expect(atMidnightParts.timeStr).toBe('00:00:00');

        let lastProcessed = -1;
        const fired: number[] = [];
        for (let i = 0; i < 12; i++) {
          const strikeTs = target + i * pace * 1000 + 16; // simulate 1 rAF frame (~16ms)
          const snap = evaluateTimeline(strikeTs, target, pace);
          expect(snap.phase).toBe('RINGING');
          expect(snap.grapeIndex).toBe(i);
          const trigger = resolveChimeTrigger(lastProcessed, snap.grapeIndex, snap.grapeProgress, pace);
          expect(trigger).toBe(i);
          lastProcessed = snap.grapeIndex;
          fired.push(trigger!);
        }
        expect(fired).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

        const doneSnap = evaluateTimeline(target + 12 * pace * 1000, target, pace);
        expect(doneSnap.phase).toBe('COMPLETED');
      }
    }
  });
});

describe('evaluateTimeline state machine boundaries', () => {
  it('transitions WAITING -> COUNTDOWN_10S -> RINGING -> COMPLETED cleanly for 3s pace', () => {
    expect(evaluateTimeline(TARGET_TS - 10_001, TARGET_TS, 3).phase).toBe('WAITING');

    const at10s = evaluateTimeline(TARGET_TS - 10_000, TARGET_TS, 3);
    expect(at10s.phase).toBe('COUNTDOWN_10S');
    expect(at10s.countdownDigit).toBe(10);

    const at1msBefore = evaluateTimeline(TARGET_TS - 1, TARGET_TS, 3);
    expect(at1msBefore.phase).toBe('COUNTDOWN_10S');
    expect(at1msBefore.countdownDigit).toBe(1);

    const atZero = evaluateTimeline(TARGET_TS, TARGET_TS, 3);
    expect(atZero.phase).toBe('RINGING');
    expect(atZero.grapeIndex).toBe(0);
    expect(atZero.grapeProgress).toBe(0);

    const endOfFirst = evaluateTimeline(TARGET_TS + 2999, TARGET_TS, 3);
    expect(endOfFirst.phase).toBe('RINGING');
    expect(endOfFirst.grapeIndex).toBe(0);
    expect(endOfFirst.grapeProgress).toBeCloseTo(2999 / 3000, 4);

    const startOfSecond = evaluateTimeline(TARGET_TS + 3000, TARGET_TS, 3);
    expect(startOfSecond.phase).toBe('RINGING');
    expect(startOfSecond.grapeIndex).toBe(1);
    expect(startOfSecond.grapeProgress).toBe(0);

    const endOfTwelfth = evaluateTimeline(TARGET_TS + 35_999, TARGET_TS, 3);
    expect(endOfTwelfth.phase).toBe('RINGING');
    expect(endOfTwelfth.grapeIndex).toBe(11);

    const completed = evaluateTimeline(TARGET_TS + 36_000, TARGET_TS, 3);
    expect(completed.phase).toBe('COMPLETED');
    expect(completed.grapeIndex).toBe(12);
    expect(completed.completionTs).toBe(TARGET_TS + 36_000);
  });

  it('supports compact 2s pace completing at 00:00:24', () => {
    const mid = evaluateTimeline(TARGET_TS + 22_500, TARGET_TS, 2);
    expect(mid.phase).toBe('RINGING');
    expect(mid.grapeIndex).toBe(11);
    expect(mid.grapeProgress).toBeCloseTo(0.25, 4);

    const done = evaluateTimeline(TARGET_TS + 24_000, TARGET_TS, 2);
    expect(done.phase).toBe('COMPLETED');
    expect(done.completionTs).toBe(TARGET_TS + 24_000);
  });
});

describe('resolveChimeTrigger anti-burst guard', () => {
  it('fires on every sequential grape transition and never double-fires', () => {
    for (let i = 0; i < 12; i++) {
      expect(resolveChimeTrigger(i - 1, i, 0.05, 3)).toBe(i);
      expect(resolveChimeTrigger(i, i, 0.2, 3)).toBeNull();
    }
  });

  it('suppresses stale chimes when waking from background mid-grape', () => {
    expect(resolveChimeTrigger(1, 6, 0.5, 3)).toBeNull();
    expect(resolveChimeTrigger(1, 6, 0.1, 3)).toBe(6);
  });
});

describe('minimalist English default wishes and sanitization', () => {
  it('defaults to 12 minimalist English wishes with Freedom first', () => {
    expect(DEFAULT_WISHES).toHaveLength(12);
    expect(DEFAULT_WISHES[0]).toBe('Freedom');
    expect(DEFAULT_WISHES[11]).toBe('Bloom');
  });

  it('truncates long wishes/nicknames and falls back on blank strings', () => {
    expect(sanitizeWish('   ', 'Freedom')).toBe('Freedom');
    const longWish = 'This is a wish string that exceeds the fourteen character limit';
    expect(Array.from(sanitizeWish(longWish, 'Freedom')).length).toBe(MAX_WISH_LENGTH);

    const longName = 'A very long nickname exceeding limit';
    expect(Array.from(sanitizeNickname(longName)).length).toBe(MAX_NICKNAME_LENGTH);

    const normalized = normalizeWishList(['Custom', '', null]);
    expect(normalized).toHaveLength(12);
    expect(normalized[0]).toBe('Custom');
    expect(normalized[1]).toBe('Clarity');
    expect(normalized[2]).toBe('Courage');
  });
});

describe('mapDeviceGravityToCanvas cross-platform gravity physics', () => {
  it('maps upright portrait gravity straight down (+y) on both Android and iOS', () => {
    // Android W3C: upright portrait has +9.81 on Y
    const androidUpright = mapDeviceGravityToCanvas(0, 9.81, 0, 0, false);
    expect(androidUpright.x).toBeCloseTo(0, 3);
    expect(androidUpright.y).toBeCloseTo(1, 3);

    // iOS CoreMotion inverted: upright portrait has -9.81 on Y
    const iosUpright = mapDeviceGravityToCanvas(0, -9.81, 0, 0, true);
    expect(iosUpright.x).toBeCloseTo(0, 3);
    expect(iosUpright.y).toBeCloseTo(1, 3);
  });

  it('bends snowfall right (+x) when tilting right edge downward on both platforms', () => {
    const androidRightTilt = mapDeviceGravityToCanvas(-6.93, 6.93, 0, 0, false);
    expect(androidRightTilt.x).toBeGreaterThan(0.65);
    expect(androidRightTilt.y).toBeGreaterThan(0.65);

    const iosRightTilt = mapDeviceGravityToCanvas(6.93, -6.93, 0, 0, true);
    expect(iosRightTilt.x).toBeGreaterThan(0.65);
    expect(iosRightTilt.y).toBeGreaterThan(0.65);
  });

  it('rotates hardware gravity properly in landscape 90 deg and 270 deg', () => {
    // Level landscape-left (90 deg CCW): Earth pull is toward hardware -X
    // Android reports +9.81 on X; iOS reports -9.81 on X -> both must fall straight down (+y)
    const androidL90 = mapDeviceGravityToCanvas(9.81, 0, 0, 90, false);
    expect(androidL90.x).toBeCloseTo(0, 3);
    expect(androidL90.y).toBeCloseTo(1, 3);

    const iosL90 = mapDeviceGravityToCanvas(-9.81, 0, 0, 90, true);
    expect(iosL90.x).toBeCloseTo(0, 3);
    expect(iosL90.y).toBeCloseTo(1, 3);

    // Level landscape-right (270 deg / -90 deg CW): Earth pull is toward hardware +X
    // Android reports -9.81 on X; iOS reports +9.81 on X -> both must fall straight down (+y)
    const androidL270 = mapDeviceGravityToCanvas(-9.81, 0, 0, 270, false);
    expect(androidL270.x).toBeCloseTo(0, 3);
    expect(androidL270.y).toBeCloseTo(1, 3);

    const iosL270 = mapDeviceGravityToCanvas(9.81, 0, 0, 270, true);
    expect(iosL270.x).toBeCloseTo(0, 3);
    expect(iosL270.y).toBeCloseTo(1, 3);
  });

  it('gracefully falls back to gentle downward snow when phone lies flat on a desk', () => {
    const flatAndroid = mapDeviceGravityToCanvas(0.05, -0.05, 9.81, 0, false);
    expect(flatAndroid.x).toBeCloseTo(0, 3);
    expect(flatAndroid.y).toBeCloseTo(1, 3);

    const flatIOS = mapDeviceGravityToCanvas(0, 0, -9.81, 0, true);
    expect(flatIOS.x).toBeCloseTo(0, 3);
    expect(flatIOS.y).toBeCloseTo(1, 3);
  });
});

describe('computeSafeServerOffset CDN Date/Age protection', () => {
  it('computes accurate offset for fresh uncached edge response', () => {
    const localNow = 1_798_732_740_600;
    const serverDate = 1_798_732_740_000; // truncated whole second
    // serverDate + 500ms midpoint + 50ms (rtt/2) = 1_798_732_740_550 -> offset = -50ms
    expect(computeSafeServerOffset(serverDate, 0, 100, localNow)).toBe(-50);
  });

  it('never rings early when CDN rewrites Date to NOW while still sending Age: 3600', () => {
    const localNow = 1_798_732_740_500;
    const rewrittenEdgeDate = 1_798_732_740_000;
    // Blindly adding Age=3600s would return +3,600,000ms (1 hour early!); must return ~+20ms
    const offset = computeSafeServerOffset(rewrittenEdgeDate, 3600, 40, localNow);
    expect(offset).not.toBeNull();
    expect(Math.abs(offset!)).toBeLessThan(100);
  });

  it('correctly applies RFC 9111 Age when CDN keeps original cached Date', () => {
    const localNow = 1_798_732_740_500;
    const originCachedDate = localNow - 300_500; // 300s old origin Date
    const offset = computeSafeServerOffset(originCachedDate, 300, 40, localNow);
    expect(offset).not.toBeNull();
    expect(Math.abs(offset!)).toBeLessThan(100);
  });

  it('rejects wildly stale uncached or corrupted CDN Date headers safely', () => {
    const localNow = 1_798_732_740_500;
    const staleByTenMinutes = localNow - 10 * 60_000;
    expect(computeSafeServerOffset(staleByTenMinutes, null, 40, localNow)).toBeNull();
    expect(computeSafeServerOffset(staleByTenMinutes, 30, 40, localNow)).toBeNull();
  });
});
