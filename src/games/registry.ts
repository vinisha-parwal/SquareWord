import type { GameDefinition } from '../platform/registry';
import { honeycombGame } from './honeycomb';
import { proofGame } from './proof';

/**
 * Central catalog of SquareWord games.
 * To add a new game later:
 *   1. Create `src/games/<name>/index.ts` exporting a `GameDefinition`.
 *   2. Add it to `GAMES` below.
 * The masthead, Front Page menu, midnight expiry watcher, Keepsakes drawer,
 * and Press Pass backup will pick it up automatically.
 */
export const GAMES: GameDefinition[] = [proofGame, honeycombGame];

export function getGameById(id: string): GameDefinition | undefined {
  return GAMES.find((g) => g.id === id);
}
