import { getEditionNumber } from '../../platform/edition';
import { CROSSFOLD_PUZZLES, type CrossFoldPuzzleData } from './puzzles';

export interface CrossFoldEdition extends CrossFoldPuzzleData {
  id: string;
  edition: number;
}

const cache = new Map<string, CrossFoldEdition>();

function getFallbackEdition(dateId: string): CrossFoldEdition {
  const edition = getEditionNumber(dateId);
  const len = CROSSFOLD_PUZZLES.length;
  const idx = (((edition - 1) % len) + len) % len;
  return {
    id: dateId,
    edition,
    ...CROSSFOLD_PUZZLES[idx],
  };
}

export async function fetchCrossFoldEdition(
  dateId: string,
): Promise<CrossFoldEdition> {
  const cached = cache.get(dateId);
  if (cached) return cached;

  try {
    const res = await fetch(`./editions/crossfold/${dateId}.json`, {
      cache: 'no-cache',
    });
    if (res.ok) {
      const data = (await res.json()) as Partial<CrossFoldEdition>;
      if (
        Array.isArray(data.grid) &&
        data.grid.length === 5 &&
        Array.isArray(data.across) &&
        Array.isArray(data.down)
      ) {
        const edition: CrossFoldEdition = {
          id: data.id || dateId,
          edition:
            typeof data.edition === 'number'
              ? data.edition
              : getEditionNumber(dateId),
          grid: data.grid,
          numbers: data.numbers || [],
          across: data.across,
          down: data.down,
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

export function peekCrossFoldEdition(dateId: string): CrossFoldEdition {
  return cache.get(dateId) ?? getFallbackEdition(dateId);
}
