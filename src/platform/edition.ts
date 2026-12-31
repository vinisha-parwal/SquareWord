/**
 * Calendar edition math using local wall-clock time so every reader gets
 * their morning paper at midnight in their own timezone.
 */

export const EPOCH_DATE_ID = '2026-12-31';

const DAY_MS = 24 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getLocalDateId(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateId(id: string): { year: number; month: number; day: number } {
  const [y, m, d] = id.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function isValidDateId(id: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(id);
}

/** DST-safe calendar day difference (toId - fromId). */
export function daysBetween(fromId: string, toId: string): number {
  const a = parseDateId(fromId);
  const b = parseDateId(toId);
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcB - utcA) / DAY_MS);
}

export function addDays(id: string, delta: number): string {
  const { year, month, day } = parseDateId(id);
  const d = new Date(Date.UTC(year, month - 1, day + delta));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** 1-indexed edition number starting from EPOCH_DATE_ID. */
export function getEditionNumber(id: string, epochId: string = EPOCH_DATE_ID): number {
  return daysBetween(epochId, id) + 1;
}

export function toRoman(num: number): string {
  if (num <= 0) return 'I';
  const table: [number, string][] = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let n = Math.floor(num);
  let out = '';
  for (const [val, sym] of table) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

export function getVolumeNumber(editionNumber: number): number {
  if (editionNumber <= 0) return 1;
  return Math.floor((editionNumber - 1) / 365) + 1;
}

export function formatDateline(id: string): string {
  const { year, month, day } = parseDateId(id);
  const date = new Date(year, month - 1, day);
  return date
    .toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
    .toUpperCase();
}

export function formatShortDate(id: string): string {
  const { year, month, day } = parseDateId(id);
  const date = new Date(year, month - 1, day);
  return date
    .toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
    .toUpperCase();
}

export function getMsUntilNextMidnight(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 50);
  return Math.max(1000, next.getTime() - now.getTime());
}

export function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

/**
 * Watches for the local calendar date turning over, including when a browser
 * tab stays open overnight or wakes from sleep.
 */
export function createMidnightWatcher(
  initialDateId: string,
  onRollover: (newDateId: string, previousDateId: string) => void,
): () => void {
  let currentId = initialDateId;
  let timer: number | undefined;
  let stopped = false;

  const check = () => {
    if (stopped) return;
    const nowId = getLocalDateId();
    if (nowId !== currentId) {
      const prev = currentId;
      currentId = nowId;
      onRollover(nowId, prev);
    }
    schedule();
  };

  const schedule = () => {
    if (timer !== undefined) window.clearTimeout(timer);
    // Cap timer to 1 hour so sleep/wake clock skew is always caught quickly.
    const delay = Math.min(getMsUntilNextMidnight() + 250, 60 * 60 * 1000);
    timer = window.setTimeout(check, delay);
  };

  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      check();
    }
  };

  const onFocus = () => check();

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('focus', onFocus);
  schedule();

  return () => {
    stopped = true;
    if (timer !== undefined) window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('focus', onFocus);
  };
}
