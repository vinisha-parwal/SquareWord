import { daysBetween, getEditionNumber } from '../../platform/edition';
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

export const HONEYCOMB_GAME_ID = 'honeycomb';
export const DAILY_TARGET_WORDS = 10;

export interface RankTier {
  label: string;
  threshold: number;
}

/**
 * Calibrated for real everyday play so readers reach "Genius" with ~12–15
 * familiar words instead of needing obscure dictionary entries.
 */
export function getRanks(maxScore: number): RankTier[] {
  const genius = Math.max(24, Math.min(60, Math.round(maxScore * 0.25)));
  return [
    { label: 'Beginner', threshold: 0 },
    { label: 'Good Start', threshold: Math.max(2, Math.round(genius * 0.08)) },
    { label: 'Moving Up', threshold: Math.max(4, Math.round(genius * 0.16)) },
    { label: 'Good', threshold: Math.max(7, Math.round(genius * 0.28)) },
    { label: 'Solid', threshold: Math.max(10, Math.round(genius * 0.42)) },
    { label: 'Nice', threshold: Math.max(14, Math.round(genius * 0.58)) },
    { label: 'Great', threshold: Math.max(18, Math.round(genius * 0.74)) },
    { label: 'Amazing', threshold: Math.max(21, Math.round(genius * 0.88)) },
    { label: 'Genius', threshold: genius },
  ];
}

export function scoreHoneycombWord(word: string, pangrams: string[]): number {
  const base = word.length === 4 ? 1 : word.length;
  return pangrams.includes(word) ? base + 7 : base;
}

export function getRankForScore(score: number, maxScore: number): {
  current: RankTier;
  next: RankTier | null;
  geniusScore: number;
  pct: number;
} {
  const ranks = getRanks(maxScore);
  const geniusScore = ranks[ranks.length - 1].threshold;
  let current = ranks[0];
  let next: RankTier | null = ranks[1] ?? null;

  for (let i = 0; i < ranks.length; i += 1) {
    if (score >= ranks[i].threshold) {
      current = ranks[i];
      next = ranks[i + 1] ?? null;
    }
  }

  const pct = Math.min(100, Math.round((score / Math.max(1, geniusScore)) * 100));
  return { current, next, geniusScore, pct };
}

export interface HoneycombGameState {
  puzzleId: string;
  foundWords: string[];
  score: number;
  currentInput: string;
  outerOrder: string[];
  completedGoal: boolean;
  lastUpdatedAt: number;
}

export interface HoneycombStats {
  played: number;
  completedDays: number;
  currentStreak: number;
  maxStreak: number;
  lastCompletedPuzzleId: string | null;
  totalWordsFound: number;
  totalPangrams: number;
  keepsakes: EarnedKeepsake[];
}

export function createEmptyHoneycombState(
  puzzleId: string,
  outer: string[],
): HoneycombGameState {
  return {
    puzzleId,
    foundWords: [],
    score: 0,
    currentInput: '',
    outerOrder: [...outer],
    completedGoal: false,
    lastUpdatedAt: Date.now(),
  };
}

export function loadHoneycombStats(): HoneycombStats {
  const raw = readJSON<Partial<HoneycombStats>>(gameStatsKey(HONEYCOMB_GAME_ID), {});
  return {
    played: typeof raw.played === 'number' ? raw.played : 0,
    completedDays: typeof raw.completedDays === 'number' ? raw.completedDays : 0,
    currentStreak: typeof raw.currentStreak === 'number' ? raw.currentStreak : 0,
    maxStreak: typeof raw.maxStreak === 'number' ? raw.maxStreak : 0,
    lastCompletedPuzzleId:
      typeof raw.lastCompletedPuzzleId === 'string'
        ? raw.lastCompletedPuzzleId
        : null,
    totalWordsFound:
      typeof raw.totalWordsFound === 'number' ? raw.totalWordsFound : 0,
    totalPangrams: typeof raw.totalPangrams === 'number' ? raw.totalPangrams : 0,
    keepsakes: Array.isArray(raw.keepsakes) ? raw.keepsakes : [],
  };
}

export function saveHoneycombStats(stats: HoneycombStats): void {
  writeJSON(gameStatsKey(HONEYCOMB_GAME_ID), stats);
}

export function saveHoneycombState(state: HoneycombGameState): void {
  state.lastUpdatedAt = Date.now();
  writeJSON(gameStateKey(HONEYCOMB_GAME_ID), state);
}

export function loadAndReconcileHoneycombState(
  todayId: string,
  outerFallback: string[],
): {
  state: HoneycombGameState;
  stats: HoneycombStats;
  didExpire: boolean;
} {
  const stats = loadHoneycombStats();
  const saved = readJSON<Partial<HoneycombGameState> | null>(
    gameStateKey(HONEYCOMB_GAME_ID),
    null,
  );

  // Reset streak gently if last completed edition is older than yesterday.
  if (stats.lastCompletedPuzzleId) {
    const gap = daysBetween(stats.lastCompletedPuzzleId, todayId);
    if (gap > 1 && stats.currentStreak !== 0) {
      stats.currentStreak = 0;
      saveHoneycombStats(stats);
    }
  }

  if (saved && saved.puzzleId === todayId) {
    const outerOrder =
      Array.isArray(saved.outerOrder) && saved.outerOrder.length === 6
        ? saved.outerOrder
        : [...outerFallback];

    return {
      state: {
        puzzleId: todayId,
        foundWords: Array.isArray(saved.foundWords) ? saved.foundWords : [],
        score: typeof saved.score === 'number' ? saved.score : 0,
        currentInput:
          typeof saved.currentInput === 'string'
            ? saved.currentInput.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 18)
            : '',
        outerOrder,
        completedGoal: Boolean(saved.completedGoal),
        lastUpdatedAt:
          typeof saved.lastUpdatedAt === 'number' ? saved.lastUpdatedAt : Date.now(),
      },
      stats,
      didExpire: false,
    };
  }

  const didExpire = Boolean(saved && saved.puzzleId && saved.puzzleId !== todayId);
  const fresh = createEmptyHoneycombState(todayId, outerFallback);
  saveHoneycombState(fresh);
  return { state: fresh, stats, didExpire };
}

export function recordHoneycombWord(
  stats: HoneycombStats,
  puzzleId: string,
  isPangram: boolean,
  isFirstWordToday: boolean,
  justReachedGoal: boolean,
): { stats: HoneycombStats; newKeepsake: EarnedKeepsake | null } {
  const next: HoneycombStats = {
    ...stats,
    keepsakes: [...stats.keepsakes],
  };

  if (isFirstWordToday) {
    next.played += 1;
  }
  next.totalWordsFound += 1;
  if (isPangram) next.totalPangrams += 1;

  let newKeepsake: EarnedKeepsake | null = null;
  if (justReachedGoal && next.lastCompletedPuzzleId !== puzzleId) {
    next.completedDays += 1;
    const isConsecutive =
      next.lastCompletedPuzzleId !== null &&
      daysBetween(next.lastCompletedPuzzleId, puzzleId) === 1;
    next.currentStreak = isConsecutive ? next.currentStreak + 1 : 1;
    next.maxStreak = Math.max(next.maxStreak, next.currentStreak);
    next.lastCompletedPuzzleId = puzzleId;

    const ms = getExactMilestone(next.currentStreak);
    if (ms) {
      const exists = next.keepsakes.some(
        (k) => k.gameId === HONEYCOMB_GAME_ID && k.days === ms.days,
      );
      if (!exists) {
        newKeepsake = {
          gameId: HONEYCOMB_GAME_ID,
          gameTitle: 'Honeycomb',
          days: ms.days,
          title: ms.title,
          roman: ms.roman,
          earnedDateId: puzzleId,
          editionNumber: getEditionNumber(puzzleId),
        };
        next.keepsakes.push(newKeepsake);
        next.keepsakes.sort((a, b) => a.days - b.days);
      }
    }
  }

  saveHoneycombStats(next);
  return { stats: next, newKeepsake };
}
