/**
 * Daily puzzle resolver for Proof.
 *
 * Follows the NYT-style static JSON pattern first:
 *   ./editions/proof/{YYYY-MM-DD}.json
 * If that file is missing (offline or past the pre-generated window), falls
 * back gracefully to the deterministic shuffled answer list so the paper
 * never breaks.
 *
 * Set `ALLOW_CLIENT_FALLBACK = false` if you later switch to a daily CI job
 * and want zero answers shipped in the client bundle.
 */

import { getEditionNumber } from '../../platform/edition';
import { ANSWER_WORDS } from './answers';

export const ALLOW_CLIENT_FALLBACK = true;

export interface ProofEdition {
  id: string;
  edition: number;
  solution: string;
  source: 'json' | 'fallback';
}

const cache = new Map<string, ProofEdition>();

function getFallbackEdition(dateId: string): ProofEdition {
  const edition = getEditionNumber(dateId);
  const len = ANSWER_WORDS.length;
  const idx = (((edition - 1) % len) + len) % len;
  return {
    id: dateId,
    edition,
    solution: ANSWER_WORDS[idx].toUpperCase(),
    source: 'fallback',
  };
}

export async function fetchProofEdition(dateId: string): Promise<ProofEdition> {
  const cached = cache.get(dateId);
  if (cached) return cached;

  try {
    const res = await fetch(`./editions/proof/${dateId}.json`, {
      cache: 'no-cache',
    });
    if (res.ok) {
      const data = (await res.json()) as {
        id?: string;
        edition?: number;
        solution?: string;
      };
      if (data.solution && /^[a-zA-Z]{5}$/.test(data.solution)) {
        const edition: ProofEdition = {
          id: data.id || dateId,
          edition:
            typeof data.edition === 'number'
              ? data.edition
              : getEditionNumber(dateId),
          solution: data.solution.toUpperCase(),
          source: 'json',
        };
        cache.set(dateId, edition);
        return edition;
      }
    }
  } catch {
    // Fall through to deterministic fallback below.
  }

  if (!ALLOW_CLIENT_FALLBACK) {
    throw new Error(`No published Proof edition found for ${dateId}.`);
  }

  const fallback = getFallbackEdition(dateId);
  cache.set(dateId, fallback);
  return fallback;
}

/** Synchronous peek for summaries/yesterday slip (uses cache or fallback). */
export function peekProofEdition(dateId: string): ProofEdition {
  const cached = cache.get(dateId);
  if (cached) return cached;
  return getFallbackEdition(dateId);
}
