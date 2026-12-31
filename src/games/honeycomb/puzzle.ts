import { getEditionNumber } from '../../platform/edition';
import { HONEYCOMB_PUZZLES, type HoneycombPuzzleData } from './puzzles';

export interface HoneycombEdition extends HoneycombPuzzleData {
  id: string;
  edition: number;
  source: 'json' | 'fallback';
}

const cache = new Map<string, HoneycombEdition>();

function getFallbackEdition(dateId: string): HoneycombEdition {
  const edition = getEditionNumber(dateId);
  const len = HONEYCOMB_PUZZLES.length;
  const idx = (((edition - 1) % len) + len) % len;
  return {
    id: dateId,
    edition,
    ...HONEYCOMB_PUZZLES[idx],
    source: 'fallback',
  };
}

export async function fetchHoneycombEdition(
  dateId: string,
): Promise<HoneycombEdition> {
  const cached = cache.get(dateId);
  if (cached) return cached;

  try {
    const res = await fetch(`./editions/honeycomb/${dateId}.json`, {
      cache: 'no-cache',
    });
    if (res.ok) {
      const data = (await res.json()) as Partial<HoneycombEdition>;
      if (
        typeof data.center === 'string' &&
        Array.isArray(data.outer) &&
        data.outer.length === 6 &&
        Array.isArray(data.words) &&
        Array.isArray(data.pangrams)
      ) {
        const edition: HoneycombEdition = {
          id: data.id || dateId,
          edition:
            typeof data.edition === 'number'
              ? data.edition
              : getEditionNumber(dateId),
          center: data.center.toUpperCase(),
          outer: data.outer.map((l) => l.toUpperCase()),
          words: data.words.map((w) => w.toUpperCase()),
          pangrams: data.pangrams.map((w) => w.toUpperCase()),
          maxScore: typeof data.maxScore === 'number' ? data.maxScore : 60,
          source: 'json',
        };
        cache.set(dateId, edition);
        return edition;
      }
    }
  } catch {
    // Fall back gracefully.
  }

  const fb = getFallbackEdition(dateId);
  cache.set(dateId, fb);
  return fb;
}

export function peekHoneycombEdition(dateId: string): HoneycombEdition {
  return cache.get(dateId) ?? getFallbackEdition(dateId);
}
