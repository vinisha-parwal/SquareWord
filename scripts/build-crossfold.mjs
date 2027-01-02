import fs from 'node:fs';
import path from 'node:path';

/**
 * Compiles verified 5x5 Cross-Fold mini crosswords, automatically assigning
 * standard newspaper clue numbers and generating static daily editions.
 */

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT, 'src', 'games', 'crossfold');
const EDITIONS_DIR = path.join(ROOT, 'public', 'editions', 'crossfold');
const EPOCH_ID = '2026-12-31';

// Clues keyed by word for crisp, consistent broadsheet style.
const CLUES = {
  RUM: 'Pirate’s drink of choice',
  TONE: 'Shade of color or voice',
  TRAIN: 'Morning commuter on rails',
  EAST: 'Where the sun rises',
  APT: 'Quick-witted or well-suited',
  TEA: 'Steeped afternoon cup',
  TRAP: 'Snare for the unwary',
  ROAST: 'Sunday oven centerpiece',
  UNIT: 'Single standard measure',
  MEN: 'Chess pieces or gentlemen',
  SOB: 'Cry audibly',
  TIRE: 'Rubber ring on a rim',
  WINCE: 'Flinch slightly',
  IDEA: 'Sudden spark of thought',
  NEW: 'Fresh off the press',
  WIN: 'Come out on top',
  TIDE: 'Ocean rise and fall',
  SINEW: 'Tough tendon',
  ORCA: 'Black-and-white ocean whale',
  BEE: 'Spelling contest or honey maker',
  WHO: 'Question of identity',
  VIEW: 'Window’s scenic outlook',
  TIDAL: 'Driven by the moon and sea',
  USED: 'Secondhand, like a vintage book',
  BAN: 'Official prohibition',
  TUB: 'Soaking vessel',
  VISA: 'Passport stamp for entry',
  WIDEN: 'Make broader',
  HEAD: 'Front of the line or top',
  OWL: 'Night-flying bird',
  TWO: 'Pair’s count',
  GRIP: 'Firm hold on a handle',
  PAINT: 'Coat on a canvas or wall',
  RIPE: 'Ready to pick from the tree',
  ONE: 'Singular digit',
  PRO: 'Seasoned specialist',
  GAIN: 'Net increase',
  TRIPE: 'Nonsense, colloquially',
  WINE: 'Vineyard vintage',
  OPT: 'Choose one path',
  GOOD: 'Above average',
  TRIBE: 'Close-knit clan',
  POINT: 'Sharp tip or main idea',
  ROBE: 'Cozy morning garment',
  ODE: 'Lyric poem of praise',
  SHE: 'Pronoun for a heroine',
  THEN: 'At that earlier time',
  WEIRD: 'Uncanny or offbeat',
  HARD: 'Difficult or firm',
  ORE: 'Unrefined mineral rock',
  TEAR: 'Rip in paper, or a drop of sorrow',
  SHIRE: 'English county',
  HERD: 'Group of grazing cattle',
  END: 'Final page',
  SKI: 'Glide down snowy slopes',
  STIR: 'Mix with a wooden spoon',
  SPACE: 'Room between paragraphs',
  PARK: 'Green square in the city',
  ANT: 'Tiny picnic visitor',
  SPA: 'Mineral bathhouse',
  SPAN: 'Bridge’s reach',
  START: 'First step',
  KICK: 'Boot strike',
  IRE: 'Quiet anger',
  THE: 'Most common English word',
  THEY: 'Plural pronoun',
  WHOLE: 'Complete, unbroken',
  HARP: 'Stringed instrument',
  OWN: 'Possess outright',
  THAW: 'Springtime melt',
  THORN: 'Rose stem’s defense',
  HELP: 'Lend a hand',
  EYE: 'Organ of sight',
  SHOW: 'Stage performance',
  SPOKE: 'Wheel rod, or uttered',
  EASE: 'Comfort without strain',
  ARE: 'Exist in the plural',
  SEA: 'Salty expanse',
  SPAR: 'Practice-box lightly',
  THOSE: 'Items over there',
  WOKE: 'Roused from sleep',
  OWE: 'Have a debt to settle',
  FINE: 'Delicate or satisfactory',
  TRADE: 'Swap goods',
  HERO: 'Story’s protagonist',
  YEA: 'Affirmative vote',
  THY: 'Old poetic “your”',
  FREE: 'At no cost',
  TIARA: 'Jeweled crown',
  UNDO: 'Reverse a keystroke',
  THAN: 'Word used in comparisons',
  BRAVE: 'Courageous',
  TRAY: 'Cafeteria carrier',
  PHASE: 'Stage of the moon',
  RAVE: 'Glowing review',
};

const GRIDS = [
  ['##RUM', '#TONE', 'TRAIN', 'EAST#', 'APT##'],
  ['##SOB', '#TIRE', 'WINCE', 'IDEA#', 'NEW##'],
  ['##WHO', '#VIEW', 'TIDAL', 'USED#', 'BAN##'],
  ['##TWO', '#GRIP', 'PAINT', 'RIPE#', 'ONE##'],
  ['##PRO', '#GOOD', 'TRIBE', 'WINE#', 'OPT##'],
  ['##SHE', '#THEN', 'WEIRD', 'HARD#', 'ORE##'],
  ['##SKI', '#STIR', 'SPACE', 'PARK#', 'ANT##'],
  ['##THE', '#THEY', 'WHOLE', 'HARP#', 'OWN##'],
  ['##TWO', '#SHOW', 'SPOKE', 'EASE#', 'ARE##'],
  ['##TUB', '#FINE', 'TRADE', 'HERO#', 'YEA##'],
  ['##PRO', '#THAN', 'BRAVE', 'EASE#', 'EYE##'],
];

function compilePuzzle(grid) {
  const size = 5;
  const numbers = Array.from({ length: size }, () => Array(size).fill(0));
  const across = [];
  const down = [];
  let nextNum = 1;

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (grid[r][c] === '#') continue;

      const startsAcross =
        (c === 0 || grid[r][c - 1] === '#') &&
        c + 1 < size &&
        grid[r][c + 1] !== '#';
      const startsDown =
        (r === 0 || grid[r - 1][c] === '#') &&
        r + 1 < size &&
        grid[r + 1][c] !== '#';

      if (startsAcross || startsDown) {
        const num = nextNum++;
        numbers[r][c] = num;

        if (startsAcross) {
          let answer = '';
          let cc = c;
          while (cc < size && grid[r][cc] !== '#') {
            answer += grid[r][cc];
            cc += 1;
          }
          const clue = CLUES[answer];
          if (!clue) throw new Error(`Missing clue for ${answer}`);
          across.push({ num, row: r, col: c, answer, clue });
        }

        if (startsDown) {
          let answer = '';
          let rr = r;
          while (rr < size && grid[rr][c] !== '#') {
            answer += grid[rr][c];
            rr += 1;
          }
          const clue = CLUES[answer];
          if (!clue) throw new Error(`Missing clue for ${answer}`);
          down.push({ num, row: r, col: c, answer, clue });
        }
      }
    }
  }

  return { grid, numbers, across, down };
}

const compiled = GRIDS.map(compilePuzzle);

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(EDITIONS_DIR, { recursive: true });

fs.writeFileSync(
  path.join(OUT_DIR, 'puzzles.ts'),
  `/**
 * Verified 5x5 Cross-Fold mini crosswords (${compiled.length} editions).
 * Generated by scripts/build-crossfold.mjs.
 */

export interface CrossFoldClue {
  num: number;
  row: number;
  col: number;
  answer: string;
  clue: string;
}

export interface CrossFoldPuzzleData {
  grid: string[];
  numbers: number[][];
  across: CrossFoldClue[];
  down: CrossFoldClue[];
}

export const CROSSFOLD_PUZZLES: CrossFoldPuzzleData[] = ${JSON.stringify(compiled, null, 2)};
`,
  'utf8',
);

function pad2(n) {
  return String(n).padStart(2, '0');
}
function daysBetween(fromId, toId) {
  const [fy, fm, fd] = fromId.split('-').map(Number);
  const [ty, tm, td] = toId.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
}
function addDays(id, delta) {
  const [y, m, d] = id.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

const start = '2026-12-25';
const days = 90;
for (let i = 0; i < days; i += 1) {
  const dateId = addDays(start, i);
  const editionNumber = daysBetween(EPOCH_ID, dateId) + 1;
  const idx = (((editionNumber - 1) % compiled.length) + compiled.length) % compiled.length;
  fs.writeFileSync(
    path.join(EDITIONS_DIR, `${dateId}.json`),
    `${JSON.stringify({ id: dateId, edition: editionNumber, ...compiled[idx] }, null, 2)}\n`,
    'utf8',
  );
}

console.log(`Compiled ${compiled.length} Cross-Fold puzzles and ${days} static editions.`);
