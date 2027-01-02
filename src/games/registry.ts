import type { GameDefinition } from '../platform/registry';
import { crossfoldGame } from './crossfold';
import { honeycombGame } from './honeycomb';
import { proofGame } from './proof';

/**
 * Central catalog of SquareWord games.
 * To add a new game later:
 *   1. Create `src/games/<name>/index.ts` exporting a `GameDefinition`.
 *   2. Add it to `GAMES` below.
 */
export const GAMES: GameDefinition[] = [proofGame, honeycombGame, crossfoldGame];

export function getGameById(id: string): GameDefinition | undefined {
  return GAMES.find((g) => g.id === id);
}
