import { readJSON, writeJSON } from '../../platform/storage';

const REPORTED_KEY = 'squareword.wordle.reported.v1';

export interface GlobalWordleStats {
  configured: boolean;
  editionId?: string;
  total: number;
  distribution: [number, number, number, number, number, number];
  failed: number;
}

function getReportedEditions(): string[] {
  const arr = readJSON<unknown>(REPORTED_KEY, []);
  return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
}

function markReported(editionId: string): void {
  const set = new Set(getReportedEditions());
  set.add(editionId);
  // Keep last 60 editions only.
  const trimmed = Array.from(set).slice(-60);
  writeJSON(REPORTED_KEY, trimmed);
}

export async function reportWordleResult(
  editionId: string,
  won: boolean,
  lines: number,
): Promise<GlobalWordleStats | null> {
  if (getReportedEditions().includes(editionId)) {
    return fetchGlobalWordleStats(editionId);
  }
  try {
    const res = await fetch('/api/wordle-stats', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ editionId, won, lines }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<GlobalWordleStats>;
    if (!data.configured || !Array.isArray(data.distribution)) {
      return null;
    }
    markReported(editionId);
    return {
      configured: true,
      editionId: data.editionId || editionId,
      total: typeof data.total === 'number' ? data.total : 0,
      distribution: data.distribution as [number, number, number, number, number, number],
      failed: typeof data.failed === 'number' ? data.failed : 0,
    };
  } catch {
    return null;
  }
}

export async function fetchGlobalWordleStats(
  editionId: string,
): Promise<GlobalWordleStats | null> {
  try {
    const res = await fetch(
      `/api/wordle-stats?edition=${encodeURIComponent(editionId)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<GlobalWordleStats>;
    if (!data.configured || !Array.isArray(data.distribution)) {
      return null;
    }
    return {
      configured: true,
      editionId: data.editionId || editionId,
      total: typeof data.total === 'number' ? data.total : 0,
      distribution: data.distribution as [number, number, number, number, number, number],
      failed: typeof data.failed === 'number' ? data.failed : 0,
    };
  } catch {
    return null;
  }
}
