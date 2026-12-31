/**
 * Browser-level session state, resume logic, expiry rollover, and streak
 * persistence for Proof.
 */

import { addDays, daysBetween, getEditionNumber } from '../../platform/edition';
import {
  getExactMilestone,
  type EarnedKeepsake,
} from '../../platform/milestones';
import {
  gameStateKey,
  gameStatsKey,
  readJSON,
  writeJSON,
} from '../../platform/storage';

export const PROOF_GAME_ID = 'wordle';
export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;

export type GameStatus = 'in_progress' | 'won' | 'lost';

export interface ProofGameState {
  puzzleId: string;
  guesses: string[];
  currentInput: string;
  status: GameStatus;
  startedAt: number;
  completedAt: number | null;
  lastUpdatedAt: number;
}

export interface ProofStats {
  played: number;
  won: number;
  currentStreak: number;
  maxStreak: number;
  lastPlayedPuzzleId: string | null;
  lastWonPuzzleId: string | null;
  distribution: [number, number, number, number, number, number];
  hardMode: boolean;
  keepsakes: EarnedKeepsake[];
  /** Previous day's unfinished or completed edition slip (kept quietly for 1 day). */
  previousEdition: {
    puzzleId: string;
    status: GameStatus;
    guessesCount: number;
  } | null;
}

export function createEmptyGameState(puzzleId: string): ProofGameState {
  const now = Date.now();
  return {
    puzzleId,
    guesses: [],
    currentInput: '',
    status: 'in_progress',
    startedAt: now,
    completedAt: null,
    lastUpdatedAt: now,
  };
}

export function createDefaultStats(): ProofStats {
  return {
    played: 0,
    won: 0,
    currentStreak: 0,
    maxStreak: 0,
    lastPlayedPuzzleId: null,
    lastWonPuzzleId: null,
    distribution: [0, 0, 0, 0, 0, 0],
    hardMode: false,
    keepsakes: [],
    previousEdition: null,
  };
}

export function loadProofStats(): ProofStats {
  const raw = readJSON<Partial<ProofStats>>(gameStatsKey(PROOF_GAME_ID), {});
  const dist =
    Array.isArray(raw.distribution) && raw.distribution.length === 6
      ? (raw.distribution.map((n) => (typeof n === 'number' && n >= 0 ? n : 0)) as [
          number,
          number,
          number,
          number,
          number,
          number,
        ])
      : ([0, 0, 0, 0, 0, 0] as [number, number, number, number, number, number]);

  return {
    played: typeof raw.played === 'number' ? raw.played : 0,
    won: typeof raw.won === 'number' ? raw.won : 0,
    currentStreak: typeof raw.currentStreak === 'number' ? raw.currentStreak : 0,
    maxStreak: typeof raw.maxStreak === 'number' ? raw.maxStreak : 0,
    lastPlayedPuzzleId:
      typeof raw.lastPlayedPuzzleId === 'string' ? raw.lastPlayedPuzzleId : null,
    lastWonPuzzleId:
      typeof raw.lastWonPuzzleId === 'string' ? raw.lastWonPuzzleId : null,
    distribution: dist,
    hardMode: Boolean(raw.hardMode),
    keepsakes: Array.isArray(raw.keepsakes) ? raw.keepsakes : [],
    previousEdition: raw.previousEdition ?? null,
  };
}

export function saveProofStats(stats: ProofStats): void {
  writeJSON(gameStatsKey(PROOF_GAME_ID), stats);
}

export function saveProofGameState(state: ProofGameState): void {
  state.lastUpdatedAt = Date.now();
  writeJSON(gameStateKey(PROOF_GAME_ID), state);
}

/**
 * Loads today's state. If the stored board belongs to an earlier (expired)
 * calendar day, archives it quietly, adjusts streak if a day was missed, and
 * issues a fresh sheet for `todayId`.
 */
export function loadAndReconcileProofState(todayId: string): {
  state: ProofGameState;
  stats: ProofStats;
  didExpire: boolean;
  expiredPuzzleId: string | null;
} {
  const stats = loadProofStats();
  const saved = readJSON<Partial<ProofGameState> | null>(
    gameStateKey(PROOF_GAME_ID),
    null,
  );

  // Reconcile streak on load: if the last win is older than yesterday, reset softly.
  if (stats.lastWonPuzzleId) {
    const gap = daysBetween(stats.lastWonPuzzleId, todayId);
    if (gap > 1 && stats.currentStreak !== 0) {
      stats.currentStreak = 0;
      saveProofStats(stats);
    }
  }

  // Same edition -> resume exactly where the reader left off (even mid-row).
  if (saved && saved.puzzleId === todayId) {
    const guesses = Array.isArray(saved.guesses)
      ? saved.guesses
          .filter((g): g is string => typeof g === 'string' && g.length === WORD_LENGTH)
          .slice(0, MAX_GUESSES)
      : [];
    const currentInput =
      typeof saved.currentInput === 'string'
        ? saved.currentInput.toUpperCase().replace(/[^A-Z]/g, '').slice(0, WORD_LENGTH)
        : '';
    const status: GameStatus =
      saved.status === 'won' || saved.status === 'lost' ? saved.status : 'in_progress';

    return {
      state: {
        puzzleId: todayId,
        guesses,
        currentInput: status === 'in_progress' ? currentInput : '',
        status,
        startedAt: typeof saved.startedAt === 'number' ? saved.startedAt : Date.now(),
        completedAt: typeof saved.completedAt === 'number' ? saved.completedAt : null,
        lastUpdatedAt:
          typeof saved.lastUpdatedAt === 'number' ? saved.lastUpdatedAt : Date.now(),
      },
      stats,
      didExpire: false,
      expiredPuzzleId: null,
    };
  }

  // Expired edition from a previous day -> tuck away quietly and open today's.
  let didExpire = false;
  let expiredPuzzleId: string | null = null;
  if (saved && typeof saved.puzzleId === 'string' && saved.puzzleId !== todayId) {
    didExpire = true;
    expiredPuzzleId = saved.puzzleId;
    const yesterdayId = addDays(todayId, -1);
    const prevGuesses = Array.isArray(saved.guesses) ? saved.guesses : [];
    if (saved.puzzleId === yesterdayId && prevGuesses.length > 0) {
      stats.previousEdition = {
        puzzleId: saved.puzzleId,
        status:
          saved.status === 'won' || saved.status === 'lost'
            ? saved.status
            : 'in_progress',
        guessesCount: prevGuesses.length,
      };
    } else if (
      stats.previousEdition &&
      stats.previousEdition.puzzleId !== yesterdayId
    ) {
      stats.previousEdition = null;
    }

    // If yesterday's puzzle was started and never finished, record it quietly as played.
    if (
      saved.status === 'in_progress' &&
      prevGuesses.length > 0 &&
      stats.lastPlayedPuzzleId !== saved.puzzleId
    ) {
      stats.played += 1;
      stats.lastPlayedPuzzleId = saved.puzzleId;
      stats.currentStreak = 0;
    }
    saveProofStats(stats);
  } else if (
    stats.previousEdition &&
    stats.previousEdition.puzzleId !== addDays(todayId, -1)
  ) {
    stats.previousEdition = null;
    saveProofStats(stats);
  }

  const fresh = createEmptyGameState(todayId);
  saveProofGameState(fresh);
  return { state: fresh, stats, didExpire, expiredPuzzleId };
}

/**
 * Records a completed game and awards a Reader's Proof keepsake if the player
 * reaches a milestone streak.
 */
export function recordProofCompletion(
  stats: ProofStats,
  puzzleId: string,
  won: boolean,
  guessCount: number,
): { stats: ProofStats; newKeepsake: EarnedKeepsake | null } {
  const next: ProofStats = {
    ...stats,
    distribution: [...stats.distribution] as [
      number,
      number,
      number,
      number,
      number,
      number,
    ],
    keepsakes: [...stats.keepsakes],
  };

  if (next.lastPlayedPuzzleId === puzzleId) {
    return { stats: next, newKeepsake: null };
  }

  next.played += 1;
  next.lastPlayedPuzzleId = puzzleId;

  let newKeepsake: EarnedKeepsake | null = null;

  if (won) {
    next.won += 1;
    const isConsecutive =
      next.lastWonPuzzleId !== null && daysBetween(next.lastWonPuzzleId, puzzleId) === 1;
    next.currentStreak = isConsecutive ? next.currentStreak + 1 : 1;
    next.maxStreak = Math.max(next.maxStreak, next.currentStreak);
    next.lastWonPuzzleId = puzzleId;

    const bucket = Math.min(Math.max(guessCount - 1, 0), 5);
    next.distribution[bucket] += 1;

    const milestone = getExactMilestone(next.currentStreak);
    if (milestone) {
      const alreadyEarned = next.keepsakes.some(
        (k) => k.gameId === PROOF_GAME_ID && k.days === milestone.days,
      );
      if (!alreadyEarned) {
        newKeepsake = {
          gameId: PROOF_GAME_ID,
          gameTitle: 'Wordle',
          days: milestone.days,
          title: milestone.title,
          roman: milestone.roman,
          earnedDateId: puzzleId,
          editionNumber: getEditionNumber(puzzleId),
        };
        next.keepsakes.push(newKeepsake);
        next.keepsakes.sort((a, b) => a.days - b.days);
      }
    }
  } else {
    next.currentStreak = 0;
  }

  saveProofStats(next);
  return { stats: next, newKeepsake };
}
