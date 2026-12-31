/**
 * Namespaced, versioned browser storage with in-memory fallback for private
 * browsing or restricted storage environments, plus cross-tab sync and a
 * portable "Press Pass" export/import string.
 */

export const STORAGE_PREFIX = 'squareword.';
const PREFS_KEY = `${STORAGE_PREFIX}platform.prefs.v1`;

export interface PlatformPrefs {
  sound: boolean;
  highContrast: boolean;
  penName: string;
}

export const DEFAULT_PREFS: PlatformPrefs = {
  sound: false,
  highContrast: false,
  penName: '',
};

const memoryFallback = new Map<string, string>();
let storageAvailable: boolean | null = null;

function canUseLocalStorage(): boolean {
  if (storageAvailable !== null) return storageAvailable;
  try {
    const testKey = '__squareword_storage_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    storageAvailable = true;
  } catch {
    storageAvailable = false;
  }
  return storageAvailable;
}

export function readRaw(key: string): string | null {
  if (canUseLocalStorage()) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memoryFallback.get(key) ?? null;
    }
  }
  return memoryFallback.get(key) ?? null;
}

export function writeRaw(key: string, value: string): void {
  if (canUseLocalStorage()) {
    try {
      window.localStorage.setItem(key, value);
      return;
    } catch {
      // Fall back to memory if quota exceeded.
    }
  }
  memoryFallback.set(key, value);
}

export function removeRaw(key: string): void {
  if (canUseLocalStorage()) {
    try {
      window.localStorage.removeItem(key);
      return;
    } catch {
      // Ignore.
    }
  }
  memoryFallback.delete(key);
}

export function readJSON<T>(key: string, fallback: T): T {
  const raw = readRaw(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJSON<T>(key: string, value: T): void {
  try {
    writeRaw(key, JSON.stringify(value));
  } catch {
    // Ignore serialization errors.
  }
}

export function gameStateKey(gameId: string): string {
  return `${STORAGE_PREFIX}${gameId}.game.v1`;
}

export function gameStatsKey(gameId: string): string {
  return `${STORAGE_PREFIX}${gameId}.stats.v1`;
}

export function loadPrefs(): PlatformPrefs {
  const saved = readJSON<Partial<PlatformPrefs>>(PREFS_KEY, {});
  return {
    sound: typeof saved.sound === 'boolean' ? saved.sound : DEFAULT_PREFS.sound,
    highContrast:
      typeof saved.highContrast === 'boolean'
        ? saved.highContrast
        : DEFAULT_PREFS.highContrast,
    penName: typeof saved.penName === 'string' ? saved.penName.slice(0, 28) : '',
  };
}

export function savePrefs(prefs: PlatformPrefs): void {
  writeJSON(PREFS_KEY, prefs);
}

export function isStoragePersistent(): boolean {
  return canUseLocalStorage();
}

export function onCrossTabStorageChange(
  prefix: string,
  callback: (key: string) => void,
): () => void {
  const handler = (event: StorageEvent) => {
    if (event.key && event.key.startsWith(prefix)) {
      callback(event.key);
    }
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}

function listStorageKeys(): string[] {
  const keys = new Set<string>();
  if (canUseLocalStorage()) {
    try {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(STORAGE_PREFIX)) keys.add(k);
      }
    } catch {
      // Ignore.
    }
  }
  for (const k of memoryFallback.keys()) {
    if (k.startsWith(STORAGE_PREFIX)) keys.add(k);
  }
  return Array.from(keys);
}

function encodeBase64Unicode(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function decodeBase64Unicode(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function exportPressPass(): string {
  const data: Record<string, string> = {};
  for (const key of listStorageKeys()) {
    const val = readRaw(key);
    if (val !== null) data[key] = val;
  }
  const payload = JSON.stringify({
    v: 1,
    exportedAt: new Date().toISOString(),
    data,
  });
  return `SQUAREWORD1-${encodeBase64Unicode(payload)}`;
}

export function importPressPass(code: string): {
  ok: boolean;
  error?: string;
  importedKeys: number;
} {
  const trimmed = code.trim();
  if (!trimmed.startsWith('SQUAREWORD1-')) {
    return {
      ok: false,
      error: 'That does not look like a SquareWord Press Pass code.',
      importedKeys: 0,
    };
  }
  try {
    const json = decodeBase64Unicode(trimmed.slice('SQUAREWORD1-'.length));
    const parsed = JSON.parse(json) as { v?: number; data?: Record<string, unknown> };
    if (parsed.v !== 1 || !parsed.data || typeof parsed.data !== 'object') {
      return { ok: false, error: 'The Press Pass code is incomplete.', importedKeys: 0 };
    }
    let count = 0;
    for (const [k, v] of Object.entries(parsed.data)) {
      if (k.startsWith(STORAGE_PREFIX) && typeof v === 'string') {
        writeRaw(k, v);
        count += 1;
      }
    }
    return { ok: true, importedKeys: count };
  } catch {
    return { ok: false, error: 'Could not read that Press Pass code.', importedKeys: 0 };
  }
}
