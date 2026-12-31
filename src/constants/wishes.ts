export const TOTAL_GRAPES = 12;
export const MAX_WISH_LENGTH = 14;
export const MAX_NICKNAME_LENGTH = 14;

export const MONTH_NUMBERS = [
  '01', '02', '03', '04', '05', '06',
  '07', '08', '09', '10', '11', '12',
] as const;

/** Default minimalist personal English wishes (Freedom first) */
export const DEFAULT_WISHES: readonly string[] = [
  'Freedom',
  'Clarity',
  'Courage',
  'Flow',
  'Wander',
  'Wonder',
  'Spark',
  'Rest',
  'Energy',
  'Luck',
  'Joy',
  'Bloom',
] as const;

const STORAGE_KEYS = {
  wishes: 'lucky_grapes_2027_wishes_v4',
  nickname: 'lucky_grapes_2027_nickname_v3',
  pace: 'lucky_grapes_2027_pace_v2',
} as const;

export function sanitizeWish(raw: string, fallback: string): string {
  const trimmed = raw.replace(/[\r\n\t]+/g, ' ').trim();
  if (!trimmed) return fallback;
  return Array.from(trimmed).slice(0, MAX_WISH_LENGTH).join('');
}

export function sanitizeNickname(raw: string): string {
  const trimmed = raw.replace(/[\r\n\t]+/g, ' ').trim();
  return Array.from(trimmed).slice(0, MAX_NICKNAME_LENGTH).join('');
}

export function normalizeWishList(input: unknown): string[] {
  if (!Array.isArray(input)) {
    return [...DEFAULT_WISHES];
  }
  return DEFAULT_WISHES.map((fallback, idx) => {
    const val = input[idx];
    return typeof val === 'string' ? sanitizeWish(val, fallback) : fallback;
  });
}

export function loadStoredWishes(): string[] {
  if (typeof window === 'undefined') return [...DEFAULT_WISHES];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.wishes);
    if (!raw) return [...DEFAULT_WISHES];
    return normalizeWishList(JSON.parse(raw));
  } catch (err) {
    if (err instanceof SyntaxError || err instanceof DOMException) {
      return [...DEFAULT_WISHES];
    }
    throw err;
  }
}

export function saveStoredWishes(wishes: readonly string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.wishes, JSON.stringify(normalizeWishList([...wishes])));
  } catch (err) {
    if (!(err instanceof DOMException)) throw err;
  }
}

export function loadStoredNickname(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.nickname);
    return raw ? sanitizeNickname(raw) : '';
  } catch (err) {
    if (err instanceof DOMException) return '';
    throw err;
  }
}

export function saveStoredNickname(nickname: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.nickname, sanitizeNickname(nickname));
  } catch (err) {
    if (!(err instanceof DOMException)) throw err;
  }
}

export type PaceSeconds = 2 | 3;

export function loadStoredPace(): PaceSeconds {
  if (typeof window === 'undefined') return 3;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.pace);
    return raw === '2' ? 2 : 3;
  } catch (err) {
    if (err instanceof DOMException) return 3;
    throw err;
  }
}

export function saveStoredPace(pace: PaceSeconds): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.pace, String(pace));
  } catch (err) {
    if (!(err instanceof DOMException)) throw err;
  }
}
