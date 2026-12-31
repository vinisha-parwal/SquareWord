/**
 * Two-pass Wordle letter scoring algorithm (exact matches first, then present
 * matches with count consumption) so duplicate letters color accurately.
 */

export type LetterStatus = 'exact' | 'present' | 'absent';

export const STATUS_PRIORITY: Record<LetterStatus, number> = {
  absent: 1,
  present: 2,
  exact: 3,
};

export function evaluateGuess(guess: string, solution: string): LetterStatus[] {
  const g = guess.toUpperCase().split('');
  const s = solution.toUpperCase().split('');
  const result: LetterStatus[] = Array(s.length).fill('absent');
  const remaining: (string | null)[] = [...s];

  // Pass 1: exact positional matches.
  for (let i = 0; i < g.length; i += 1) {
    if (g[i] === remaining[i]) {
      result[i] = 'exact';
      remaining[i] = null;
    }
  }

  // Pass 2: letters present elsewhere.
  for (let i = 0; i < g.length; i += 1) {
    if (result[i] === 'exact') continue;
    const matchIdx = remaining.indexOf(g[i]);
    if (matchIdx !== -1) {
      result[i] = 'present';
      remaining[matchIdx] = null;
    }
  }

  return result;
}

export function buildKeyboardStatuses(
  guesses: string[],
  solution: string,
): Record<string, LetterStatus> {
  const map: Record<string, LetterStatus> = {};
  for (const guess of guesses) {
    const evals = evaluateGuess(guess, solution);
    for (let i = 0; i < guess.length; i += 1) {
      const ch = guess[i].toUpperCase();
      const next = evals[i];
      const prev = map[ch];
      if (!prev || STATUS_PRIORITY[next] > STATUS_PRIORITY[prev]) {
        map[ch] = next;
      }
    }
  }
  return map;
}

/**
 * Validates "Strict Proof" (hard mode): revealed exact letters must remain in
 * place, and revealed present letters must appear somewhere in the next guess.
 */
export function checkHardMode(
  nextGuess: string,
  previousGuesses: string[],
  solution: string,
): string | null {
  if (previousGuesses.length === 0) return null;

  const last = previousGuesses[previousGuesses.length - 1].toUpperCase();
  const evals = evaluateGuess(last, solution);
  const candidate = nextGuess.toUpperCase();

  for (let i = 0; i < evals.length; i += 1) {
    if (evals[i] === 'exact' && candidate[i] !== last[i]) {
      return `${ordinal(i + 1)} letter must be ${last[i]}`;
    }
  }

  for (let i = 0; i < evals.length; i += 1) {
    if (evals[i] === 'present' && !candidate.includes(last[i])) {
      return `Guess must contain ${last[i]}`;
    }
  }

  return null;
}

function ordinal(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}
