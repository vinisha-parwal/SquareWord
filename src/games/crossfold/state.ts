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

export const CROSSFOLD_GAME_ID = 'crossfold';

export interface CrossFoldGameState {
  puzzleId: string;
  /** 5x5 grid of user-entered uppercase letters or '' (black cells ignored). */
  entries: string[][];
  elapsedSeconds: number;
  solved: boolean;
  usedCheck: boolean;
  lastUpdatedAt: number;
}

export interface CrossFoldStats {
  played: number;
  solved: number;
  currentStreak: number;
  maxStreak: number;
  bestSeconds: number | null;
  lastSolvedPuzzleId: string | null;
  lastPlayedPuzzleId: string | null;
  keepsakes: EarnedKeepsake[];
}

export function createEmptyEntries(): string[][] {
  return Array.from({ length: 5 }, () => Array(5).fill(''));
}

export function createEmptyCrossFoldState(puzzleId: string): CrossFoldGameState {
  return {
    puzzleId,
    entries: createEmptyEntries(),
    elapsedSeconds: 0,
    solved: false,
    usedCheck: false,
    lastUpdatedAt: Date.now(),
  };
}

export function loadCrossFoldStats(): CrossFoldStats {
  const raw = readJSON<Partial<CrossFoldStats>>(gameStatsKey(CROSSFOLD_GAME_ID), {});
  return {
    played: typeof raw.played === 'number' ? raw.played : 0,
    solved: typeof raw.solved === 'number' ? raw.solved : 0,
    currentStreak: typeof raw.currentStreak === 'number' ? raw.currentStreak : 0,
    maxStreak: typeof raw.maxStreak === 'number' ? raw.maxStreak : 0,
    bestSeconds: typeof raw.bestSeconds === 'number' ? raw.bestSeconds : null,
    lastSolvedPuzzleId:
      typeof raw.lastSolvedPuzzleId === 'string' ? raw.lastSolvedPuzzleId : null,
    lastPlayedPuzzleId:
      typeof raw.lastPlayedPuzzleId === 'string' ? raw.lastPlayedPuzzleId : null,
    keepsakes: Array.isArray(raw.keepsakes) ? raw.keepsakes : [],
  };
}

export function saveCrossFoldStats(stats: CrossFoldStats): void {
  writeJSON(gameStatsKey(CROSSFOLD_GAME_ID), stats);
}

export function saveCrossFoldState(state: CrossFoldGameState): void {
  state.lastUpdatedAt = Date.now();
  writeJSON(gameStateKey(CROSSFOLD_GAME_ID), state);
}

export function loadAndReconcileCrossFoldState(todayId: string): {
  state: CrossFoldGameState;
  stats: CrossFoldStats;
  didExpire: boolean;
} {
  const stats = loadCrossFoldStats();
  const saved = readJSON<Partial<CrossFoldGameState> | null>(
    gameStateKey(CROSSFOLD_GAME_ID),
    null,
  );

  if (stats.lastSolvedPuzzleId) {
    const gap = daysBetween(stats.lastSolvedPuzzleId, todayId);
    if (gap > 1 && stats.currentStreak !== 0) {
      stats.currentStreak = 0;
      saveCrossFoldStats(stats);
    }
  }

  if (saved && saved.puzzleId === todayId && Array.isArray(saved.entries)) {
    const entries = Array.from({ length: 5 }, (_, r) =>
      Array.from({ length: 5 }, (_, c) => {
        const val = saved.entries?.[r]?.[c];
        return typeof val === 'string' ? val.toUpperCase().slice(0, 1) : '';
      }),
    );
    return {
      state: {
        puzzleId: todayId,
        entries,
        elapsedSeconds:
          typeof saved.elapsedSeconds === 'number' ? saved.elapsedSeconds : 0,
        solved: Boolean(saved.solved),
        usedCheck: Boolean(saved.usedCheck),
        lastUpdatedAt:
          typeof saved.lastUpdatedAt === 'number' ? saved.lastUpdatedAt : Date.now(),
      },
      stats,
      didExpire: false,
    };
  }

  const didExpire = Boolean(saved && saved.puzzleId && saved.puzzleId !== todayId);
  const fresh = createEmptyCrossFoldState(todayId);
  saveCrossFoldState(fresh);
  return { state: fresh, stats, didExpire };
}

export function recordCrossFoldSolve(
  stats: CrossFoldStats,
  puzzleId: string,
  elapsedSeconds: number,
): { stats: CrossFoldStats; newKeepsake: EarnedKeepsake | null } {
  const next: CrossFoldStats = {
    ...stats,
    keepsakes: [...stats.keepsakes],
  };

  if (next.lastSolvedPuzzleId === puzzleId) {
    return { stats: next, newKeepsake: null };
  }

  if (next.lastPlayedPuzzleId !== puzzleId) {
    next.played += 1;
    next.lastPlayedPuzzleId = puzzleId;
  }
  next.solved += 1;

  const isConsecutive =
    next.lastSolvedPuzzleId !== null &&
    daysBetween(next.lastSolvedPuzzleId, puzzleId) === 1;
  next.currentStreak = isConsecutive ? next.currentStreak + 1 : 1;
  next.maxStreak = Math.max(next.maxStreak, next.currentStreak);
  next.lastSolvedPuzzleId = puzzleId;
  next.bestSeconds =
    next.bestSeconds === null
      ? elapsedSeconds
      : Math.min(next.bestSeconds, elapsedSeconds);

  let newKeepsake: EarnedKeepsake | null = null;
  const ms = getExactMilestone(next.currentStreak);
  if (ms) {
    const exists = next.keepsakes.some(
      (k) => k.gameId === CROSSFOLD_GAME_ID && k.days === ms.days,
    );
    if (!exists) {
      newKeepsake = {
        gameId: CROSSFOLD_GAME_ID,
        gameTitle: 'Cross-Fold',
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

  saveCrossFoldStats(next);
  return { stats: next, newKeepsake };
}

export function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
