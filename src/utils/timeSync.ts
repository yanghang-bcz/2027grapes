import { TOTAL_GRAPES, type PaceSeconds } from '../constants/wishes';

export interface TimezoneOption {
  id: string;
  /** Pure UTC offset shown on main clock & poster (never shows a city name) */
  label: string;
  /** Reference cities shown ONLY inside the timezone selector modal */
  cities: string;
  /** Fixed UTC offset in minutes on Dec 31 -> Jan 1 */
  offsetMinutes: number;
}

/**
 * Complete global New Year's Eve UTC timezone catalog (UTC+14 down to UTC-12),
 * including all populated half-hour and 45-minute zones.
 */
export const TIMEZONE_OPTIONS: readonly TimezoneOption[] = [
  { id: 'utc+14', label: 'UTC+14', cities: 'Kiritimati', offsetMinutes: 14 * 60 },
  { id: 'utc+13:45', label: 'UTC+13:45', cities: 'Chatham Islands', offsetMinutes: 13 * 60 + 45 },
  { id: 'utc+13', label: 'UTC+13', cities: 'Auckland, Apia, Nukuʻalofa', offsetMinutes: 13 * 60 },
  { id: 'utc+12', label: 'UTC+12', cities: 'Suva, Tarawa, Kamchatka', offsetMinutes: 12 * 60 },
  { id: 'utc+11', label: 'UTC+11', cities: 'Sydney, Melbourne, Nouméa', offsetMinutes: 11 * 60 },
  { id: 'utc+10:30', label: 'UTC+10:30', cities: 'Adelaide', offsetMinutes: 10 * 60 + 30 },
  { id: 'utc+10', label: 'UTC+10', cities: 'Brisbane, Guam, Vladivostok', offsetMinutes: 10 * 60 },
  { id: 'utc+9:30', label: 'UTC+9:30', cities: 'Darwin', offsetMinutes: 9 * 60 + 30 },
  { id: 'utc+9', label: 'UTC+9', cities: 'Tokyo, Seoul, Pyongyang', offsetMinutes: 9 * 60 },
  { id: 'utc+8', label: 'UTC+8', cities: 'Beijing, Shanghai, Taipei, Singapore, Perth', offsetMinutes: 8 * 60 },
  { id: 'utc+7', label: 'UTC+7', cities: 'Bangkok, Ho Chi Minh, Jakarta', offsetMinutes: 7 * 60 },
  { id: 'utc+6:30', label: 'UTC+6:30', cities: 'Yangon', offsetMinutes: 6 * 60 + 30 },
  { id: 'utc+6', label: 'UTC+6', cities: 'Dhaka, Bishkek', offsetMinutes: 6 * 60 },
  { id: 'utc+5:45', label: 'UTC+5:45', cities: 'Kathmandu', offsetMinutes: 5 * 60 + 45 },
  { id: 'utc+5:30', label: 'UTC+5:30', cities: 'Mumbai, New Delhi, Colombo', offsetMinutes: 5 * 60 + 30 },
  { id: 'utc+5', label: 'UTC+5', cities: 'Karachi, Tashkent, Almaty', offsetMinutes: 5 * 60 },
  { id: 'utc+4:30', label: 'UTC+4:30', cities: 'Kabul', offsetMinutes: 4 * 60 + 30 },
  { id: 'utc+4', label: 'UTC+4', cities: 'Dubai, Baku, Tbilisi', offsetMinutes: 4 * 60 },
  { id: 'utc+3:30', label: 'UTC+3:30', cities: 'Tehran', offsetMinutes: 3 * 60 + 30 },
  { id: 'utc+3', label: 'UTC+3', cities: 'Istanbul, Moscow, Riyadh, Nairobi', offsetMinutes: 3 * 60 },
  { id: 'utc+2', label: 'UTC+2', cities: 'Cairo, Athens, Helsinki, Johannesburg', offsetMinutes: 2 * 60 },
  { id: 'utc+1', label: 'UTC+1', cities: 'Madrid, Paris, Berlin, Rome, Amsterdam', offsetMinutes: 1 * 60 },
  { id: 'utc+0', label: 'UTC+0', cities: 'London, Lisbon, Dublin, Reykjavik', offsetMinutes: 0 },
  { id: 'utc-1', label: 'UTC-1', cities: 'Azores, Praia', offsetMinutes: -1 * 60 },
  { id: 'utc-2', label: 'UTC-2', cities: 'South Georgia, Fernando de Noronha', offsetMinutes: -2 * 60 },
  { id: 'utc-3', label: 'UTC-3', cities: 'São Paulo, Buenos Aires, Santiago', offsetMinutes: -3 * 60 },
  { id: 'utc-3:30', label: 'UTC-3:30', cities: "St. John's", offsetMinutes: -(3 * 60 + 30) },
  { id: 'utc-4', label: 'UTC-4', cities: 'Halifax, San Juan, Caracas', offsetMinutes: -4 * 60 },
  { id: 'utc-5', label: 'UTC-5', cities: 'New York, Toronto, Miami, Lima', offsetMinutes: -5 * 60 },
  { id: 'utc-6', label: 'UTC-6', cities: 'Chicago, Mexico City, Dallas', offsetMinutes: -6 * 60 },
  { id: 'utc-7', label: 'UTC-7', cities: 'Denver, Phoenix, Calgary', offsetMinutes: -7 * 60 },
  { id: 'utc-8', label: 'UTC-8', cities: 'Los Angeles, Vancouver, Seattle', offsetMinutes: -8 * 60 },
  { id: 'utc-9', label: 'UTC-9', cities: 'Anchorage', offsetMinutes: -9 * 60 },
  { id: 'utc-10', label: 'UTC-10', cities: 'Honolulu, Papeete', offsetMinutes: -10 * 60 },
  { id: 'utc-11', label: 'UTC-11', cities: 'Pago Pago, Niue', offsetMinutes: -11 * 60 },
  { id: 'utc-12', label: 'UTC-12', cities: 'Baker Island', offsetMinutes: -12 * 60 },
] as const;

export const DEFAULT_TIMEZONE_ID = 'utc+8';

const TZ_STORAGE_KEY = 'lucky_grapes_2027_tz_v2';

export function getTimezoneById(id: string): TimezoneOption {
  return (
    TIMEZONE_OPTIONS.find((tz) => tz.id === id) ??
    TIMEZONE_OPTIONS.find((tz) => tz.id === DEFAULT_TIMEZONE_ID)!
  );
}

/** Returns device's own UTC offset (in minutes) on 2027-01-01 to highlight matching option */
export function getDeviceNewYearOffsetMinutes(): number {
  return -new Date(Date.UTC(2027, 0, 1, 0, 0, 0)).getTimezoneOffset();
}

/** Resolves the best matching catalog timezone ID for any UTC offset (minutes) */
export function resolveTimezoneIdForOffset(offsetMinutes: number): string {
  const match = TIMEZONE_OPTIONS.find((tz) => tz.offsetMinutes === offsetMinutes);
  return match ? match.id : DEFAULT_TIMEZONE_ID;
}

export function loadStoredTimezoneId(): string {
  if (typeof window === 'undefined') return DEFAULT_TIMEZONE_ID;
  const deviceDefault = resolveTimezoneIdForOffset(getDeviceNewYearOffsetMinutes());
  try {
    const raw = window.localStorage.getItem(TZ_STORAGE_KEY);
    if (raw && TIMEZONE_OPTIONS.some((tz) => tz.id === raw)) {
      return raw;
    }
    return deviceDefault;
  } catch (err) {
    if (err instanceof DOMException) return deviceDefault;
    throw err;
  }
}

export function saveStoredTimezoneId(id: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TZ_STORAGE_KEY, getTimezoneById(id).id);
  } catch (err) {
    if (!(err instanceof DOMException)) throw err;
  }
}

/** Exact UTC timestamp of 2027-01-01 00:00:00 in any given UTC offset (minutes) */
export function getTargetTsForOffset(offsetMinutes: number): number {
  return Date.UTC(2027, 0, 1, 0, 0, 0) - offsetMinutes * 60_000;
}

/** Default target: 2027-01-01 00:00:00 UTC+8 */
export const TARGET_TS = getTargetTsForOffset(8 * 60);

const BEIJING_OFFSET_MINUTES = 8 * 60;
const COUNTDOWN_WINDOW_MS = 10_000;

export type TimelinePhase = 'WAITING' | 'COUNTDOWN_10S' | 'RINGING' | 'COMPLETED';

export interface TimelineSnapshot {
  phase: TimelinePhase;
  nowMs: number;
  targetTs: number;
  remainingMs: number;
  elapsedSinceTargetMs: number;
  countdownDigit: number | null;
  grapeIndex: number;
  grapeProgress: number;
  ceremonyDurationMs: number;
  completionTs: number;
}

export function evaluateTimeline(
  nowMs: number,
  targetTs: number,
  intervalSec: PaceSeconds,
): TimelineSnapshot {
  const intervalMs = intervalSec * 1000;
  const ceremonyDurationMs = TOTAL_GRAPES * intervalMs;
  const completionTs = targetTs + ceremonyDurationMs;
  const diffMs = targetTs - nowMs;

  if (diffMs > COUNTDOWN_WINDOW_MS) {
    return {
      phase: 'WAITING',
      nowMs,
      targetTs,
      remainingMs: diffMs,
      elapsedSinceTargetMs: -diffMs,
      countdownDigit: null,
      grapeIndex: -1,
      grapeProgress: 0,
      ceremonyDurationMs,
      completionTs,
    };
  }

  if (diffMs > 0) {
    const countdownDigit = Math.min(10, Math.max(1, Math.ceil(diffMs / 1000)));
    return {
      phase: 'COUNTDOWN_10S',
      nowMs,
      targetTs,
      remainingMs: diffMs,
      elapsedSinceTargetMs: -diffMs,
      countdownDigit,
      grapeIndex: -1,
      grapeProgress: 0,
      ceremonyDurationMs,
      completionTs,
    };
  }

  const elapsed = nowMs - targetTs;
  if (elapsed < ceremonyDurationMs) {
    const grapeIndex = Math.min(TOTAL_GRAPES - 1, Math.floor(elapsed / intervalMs));
    const withinMs = elapsed - grapeIndex * intervalMs;
    const grapeProgress = Math.min(1, Math.max(0, withinMs / intervalMs));
    return {
      phase: 'RINGING',
      nowMs,
      targetTs,
      remainingMs: 0,
      elapsedSinceTargetMs: elapsed,
      countdownDigit: null,
      grapeIndex,
      grapeProgress,
      ceremonyDurationMs,
      completionTs,
    };
  }

  return {
    phase: 'COMPLETED',
    nowMs,
    targetTs,
    remainingMs: 0,
    elapsedSinceTargetMs: elapsed,
    countdownDigit: null,
    grapeIndex: TOTAL_GRAPES,
    grapeProgress: 1,
    ceremonyDurationMs,
    completionTs,
  };
}

export function resolveChimeTrigger(
  lastProcessedGrape: number,
  currentGrape: number,
  grapeProgress: number,
  intervalSec: PaceSeconds,
): number | null {
  if (currentGrape < 0 || currentGrape >= TOTAL_GRAPES) {
    return null;
  }
  if (currentGrape <= lastProcessedGrape) {
    return null;
  }

  if (currentGrape === lastProcessedGrape + 1) {
    return currentGrape;
  }

  const withinMs = grapeProgress * intervalSec * 1000;
  if (withinMs <= 650) {
    return currentGrape;
  }
  return null;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export interface CountdownParts {
  days: number;
  hours: string;
  minutes: string;
  seconds: string;
  totalHours: string;
}

export function formatCountdownParts(remainingMs: number): CountdownParts {
  const clampedSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const days = Math.floor(clampedSec / 86400);
  const remAfterDays = clampedSec % 86400;
  const hoursNum = Math.floor(remAfterDays / 3600);
  const totalHoursNum = Math.floor(clampedSec / 3600);
  const minutesNum = Math.floor((remAfterDays % 3600) / 60);
  const secondsNum = clampedSec % 60;

  return {
    days,
    hours: pad2(hoursNum),
    minutes: pad2(minutesNum),
    seconds: pad2(secondsNum),
    totalHours: pad2(totalHoursNum),
  };
}

export interface ClockParts {
  year: string;
  month: string;
  day: string;
  hours: string;
  minutes: string;
  seconds: string;
  dateStr: string;
  timeStr: string;
}

export function getClockPartsForOffset(utcMs: number, offsetMinutes: number): ClockParts {
  const d = new Date(utcMs + offsetMinutes * 60_000);
  const year = String(d.getUTCFullYear());
  const month = pad2(d.getUTCMonth() + 1);
  const day = pad2(d.getUTCDate());
  const hours = pad2(d.getUTCHours());
  const minutes = pad2(d.getUTCMinutes());
  const seconds = pad2(d.getUTCSeconds());
  return {
    year,
    month,
    day,
    hours,
    minutes,
    seconds,
    dateStr: `${year}.${month}.${day}`,
    timeStr: `${hours}:${minutes}:${seconds}`,
  };
}

export function getBeijingClockParts(utcMs: number): ClockParts {
  return getClockPartsForOffset(utcMs, BEIJING_OFFSET_MINUTES);
}

export function formatDateTimeForOffset(
  utcMs: number,
  offsetMinutes: number,
  style: 'dash' | 'dot' = 'dash',
): string {
  const p = getClockPartsForOffset(utcMs, offsetMinutes);
  const sep = style === 'dot' ? '.' : '-';
  return `${p.year}${sep}${p.month}${sep}${p.day} ${p.hours}:${p.minutes}:${p.seconds}`;
}

export function formatBeijingDateTime(utcMs: number, style: 'dash' | 'dot' = 'dash'): string {
  return formatDateTimeForOffset(utcMs, BEIJING_OFFSET_MINUTES, style);
}

export interface TimeSyncResult {
  offsetMs: number;
  synced: boolean;
  rttMs: number | null;
  source: 'server' | 'local';
}

const MAX_TRUSTED_UNCACHED_OFFSET_MS = 120_000;
const MAX_TRUSTED_CACHED_OFFSET_MS = 30_000;
const MIN_RESYNC_COOLDOWN_MS = 5 * 60 * 1000;

/**
 * Computes a safe server clock offset while defending against CDN `Date` + `Age` double-counting.
 * - Some CDNs rewrite `Date` to current edge time while still sending a large `Age` header;
 *   blindly adding `Age` would make midnight ring minutes or hours early.
 * - Returns null if the response looks stale/corrupted so caller safely keeps local clock.
 */
export function computeSafeServerOffset(
  serverDateMs: number,
  ageSec: number | null,
  rttMs: number,
  localNowMs: number,
): number | null {
  if (!Number.isFinite(serverDateMs) || !Number.isFinite(localNowMs)) {
    return null;
  }

  const safeRtt = Math.max(0, Math.min(5000, Number.isFinite(rttMs) ? rttMs : 0));
  const halfSecMidpoint = 500 + safeRtt / 2;
  const rawOffset = serverDateMs + halfSecMidpoint - localNowMs;
  const ageMs =
    ageSec !== null && Number.isFinite(ageSec) && ageSec > 0 ? ageSec * 1000 : 0;

  if (ageMs <= 2000) {
    const offset = rawOffset + ageMs;
    return Math.abs(offset) <= MAX_TRUSTED_UNCACHED_OFFSET_MS ? Math.round(offset) : null;
  }

  // Cached response (Age > 2s): disambiguate whether CDN rewrote `Date` or preserved origin `Date`
  const ageAdjustedOffset = rawOffset + ageMs;
  const rawAbs = Math.abs(rawOffset);
  const adjAbs = Math.abs(ageAdjustedOffset);

  if (rawAbs <= adjAbs && rawAbs <= MAX_TRUSTED_CACHED_OFFSET_MS) {
    // CDN already updated `Date` to current edge time; do NOT add `Age`
    return Math.round(rawOffset);
  }
  if (adjAbs < rawAbs && adjAbs <= MAX_TRUSTED_CACHED_OFFSET_MS) {
    // RFC 9111 origin `Date` + `Age`
    return Math.round(ageAdjustedOffset);
  }

  // Stale or inconsistent CDN timestamp — reject rather than corrupting midnight
  return null;
}

interface Sample {
  offsetMs: number;
  rttMs: number;
}

async function fetchServerTimeSample(url: string, timeoutMs: number): Promise<Sample | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller.signal,
    });
    const t1 = performance.now();
    const dateHeader = res.headers.get('Date');
    if (!dateHeader) return null;

    const serverDateMs = Date.parse(dateHeader);
    if (!Number.isFinite(serverDateMs)) return null;

    const ageHeader = res.headers.get('Age');
    const ageSec = ageHeader !== null ? Number.parseFloat(ageHeader) : null;
    const rttMs = Math.max(0, t1 - t0);

    const safeOffset = computeSafeServerOffset(serverDateMs, ageSec, rttMs, Date.now());
    if (safeOffset === null) return null;

    return {
      offsetMs: safeOffset,
      rttMs,
    };
  } catch (err) {
    if (err instanceof TypeError || (err instanceof DOMException && err.name === 'AbortError')) {
      return null;
    }
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

let inflightSync: Promise<TimeSyncResult> | null = null;
let lastSuccessfulSyncAt = 0;
let lastResult: TimeSyncResult | null = null;

/**
 * Thundering-herd-safe time sync:
 * - Quantizes query string to 1-second buckets (`?_s=epochSec`) so 50k concurrent users share
 *   a single CDN edge cache entry per second (origin sees <= 1 req/s).
 * - Enforces a 5-minute cooldown between successful syncs to prevent visibilitychange storms.
 * - Uses single request + safe Date/Age validation.
 */
export async function syncBeijingTime(
  timeoutMs = 2500,
  force = false,
): Promise<TimeSyncResult> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return { offsetMs: 0, synced: false, rttMs: null, source: 'local' };
  }

  if (
    !force &&
    lastResult?.synced &&
    Date.now() - lastSuccessfulSyncAt < MIN_RESYNC_COOLDOWN_MS
  ) {
    return lastResult;
  }

  if (inflightSync) return inflightSync;

  inflightSync = (async () => {
    const epochSec = Math.floor(Date.now() / 1000);
    const basePing = new URL('./ping.txt', window.location.href).toString();
    const bucketUrl = `${basePing}${basePing.includes('?') ? '&' : '?'}_s=${epochSec}`;

    let sample = await fetchServerTimeSample(bucketUrl, timeoutMs);
    if (!sample) {
      const docUrl = `${window.location.origin}${window.location.pathname}?_s=${epochSec}`;
      sample = await fetchServerTimeSample(docUrl, timeoutMs);
    }

    if (!sample) {
      return lastResult ?? { offsetMs: 0, synced: false, rttMs: null, source: 'local' as const };
    }

    const result: TimeSyncResult = {
      offsetMs: sample.offsetMs,
      synced: true,
      rttMs: Math.round(sample.rttMs),
      source: 'server',
    };
    lastSuccessfulSyncAt = Date.now();
    lastResult = result;
    return result;
  })().finally(() => {
    inflightSync = null;
  });

  return inflightSync;
}
