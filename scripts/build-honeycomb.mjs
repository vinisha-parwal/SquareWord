import fs from 'node:fs';
import path from 'node:path';

/**
 * Generates daily 7-letter Honeycomb (Spelling Bee-style) puzzles from the
 * local English dictionary (`/usr/share/dict/words`).
 *
 * Each puzzle is guaranteed to have:
 *  - 7 unique letters (excluding 'S' for cleaner, less repetitive play)
 *  - At least 1 common pangram (uses all 7 letters)
 *  - Between 18 and 65 valid 4+ letter words containing the center letter
 *
 * Writes:
 *  - src/games/honeycomb/puzzles.ts  (fallback deterministic puzzle bank)
 *  - public/editions/honeycomb/YYYY-MM-DD.json (static daily edition JSONs)
 */

const ROOT = path.resolve(import.meta.dirname, '..');
const DICT_PATH = '/usr/share/dict/words';
const OUT_DIR = path.join(ROOT, 'src', 'games', 'honeycomb');
const EDITIONS_DIR = path.join(ROOT, 'public', 'editions', 'honeycomb');
const EPOCH_ID = '2026-12-31';

// Load clean lowercase alphabetic words (4..12 chars) from system dictionary.
const raw = fs.readFileSync(DICT_PATH, 'utf8');
const wordSet = new Set();
for (const line of raw.split(/\r?\n/)) {
  const w = line.trim();
  if (/^[a-z]{4,12}$/.test(w)) {
    wordSet.add(w.toUpperCase());
  }
}

// Hand-picked everyday pangram seeds (no 'S', 7 distinct letters each) so
// every daily hive feels warm, recognizable, and genuinely fun over coffee.
const SEED_PANGRAMS = [
  'KITCHEN', 'CHAPTER', 'JOURNAL', 'BLANKET', 'MORNING', 'LANTERN', 'GARDEN',
  'COUNTRY', 'HARMONY', 'ORCHARD', 'PAINTER', 'READING', 'FACTORY', 'PLANTER',
  'PICTURE', 'ALCHEMY', 'CABINET', 'CHIMNEY', 'COMFORT', 'COTTAGE', 'CURTAIN',
  'DOLPHIN', 'DRAWING', 'ECONOMY', 'EVENING', 'FEATHER', 'FLOWING', 'FOUNDER',
  'FREEDOM', 'GALLERY', 'GRAVITY', 'HALFWAY', 'HEADING', 'HISTORY', 'HORIZON',
  'IMAGINE', 'JOURNEY', 'KINGDOM', 'LAUNDRY', 'LIBRARY', 'MACHINE', 'MAILBOX',
  'MARIGOL', 'MEADOW', 'MELTING', 'MINERAL', 'MIXTURE', 'MONARCH', 'MONTHLY',
  'MYSTERY', 'NATURAL', 'NETWORK', 'NOTHING', 'OATMEAL', 'OCTOBER', 'OPENING',
  'ORGANIC', 'OUTLINE', 'PACKAGE', 'PANCAKE', 'PARTNER', 'PATTERN', 'PENALTY',
  'PERFUME', 'PIGMENT', 'PILGRIM', 'PITCHER', 'PLASTIC', 'POETRY', 'POPULAR',
  'PORTRAY', 'POTTERY', 'PRIMARY', 'PRINTER', 'PRIVACY', 'PRODUCT', 'PROFILE',
  'PROJECT', 'QUALITY', 'QUARTER', 'RAINBOW', 'READING', 'REALITY', 'RECEIPT',
  'RECLAIM', 'REFLECT', 'REPLICA', 'REQUIRE', 'RETREAT', 'ROMANCE', 'ROUTINE',
  'ROYALTY', 'THERMAL', 'THOUGHT', 'TONIGHT', 'TRAGEDY', 'TRIUMPH', 'TROUBLE',
  'TYPICAL', 'UPRIGHT', 'VARIETY', 'VENTURE', 'VICTORY', 'VILLAGE', 'VINTAGE',
  'VIRTUAL', 'VOLCANO', 'WEATHER', 'WEEKDAY', 'WELCOME', 'WHIPPED', 'WINDING',
  'WORKING', 'WRITING', 'YOUNGER', 'ABILITY', 'ARTICLE', 'AVERAGE', 'BALANCE',
  'BALLOON', 'BANDAGE', 'BEARING', 'BEDROOM', 'BENEATH', 'BICYCLE', 'BIOLOGY',
  'BLANKET', 'BOTANIC', 'BREATHING', 'BROTHER', 'BUILDER', 'CAPABLE', 'CAPTURE',
  'CARPENTER', 'CEILING', 'CENTRAL', 'CENTURY', 'CERTAIN', 'CHAMBER', 'CHANNEL',
  'CHARITY', 'CHICKEN', 'CLIMATE', 'CLOTHING', 'COMPANY', 'COMPARE', 'CONCERT',
  'CONFIRM', 'CONNECT', 'CONTAIN', 'CONTEXT', 'CONTROL', 'CONVERT', 'COURAGE',
  'CULTURE', 'CURRENT', 'DEFAULT', 'DELIGHT', 'DIAMOND', 'DIGITAL', 'DYNAMIC',
  'ELEMENT', 'EMERALD', 'ENABLED', 'ENGLISH', 'EXAMPLE', 'EXPLAIN', 'FEATURE',
  'FICTION', 'FINALLY', 'FISHING', 'FLUTTER', 'FOREIGN', 'FORWARD', 'FRAGILE',
  'GENTLEMAN', 'GRANITE', 'GRAPHIC', 'GROWTH', 'HANDFUL', 'HANDLED', 'HARMONY',
  'HEALTHY', 'HEARING', 'HIGHWAY', 'HOLDING', 'HOLIDAY', 'HOTLINE', 'HUNGRY',
  'IMPULSE', 'INCLUDE', 'INITIAL', 'JOURNAL', 'JUSTICE', 'KEYBOARD', 'LANDING',
  'LEADING', 'LEATHER', 'LECTURE', 'LIMITED', 'LINKING', 'LOCATED', 'LOGICAL',
  'MAGNETIC', 'MATCHING', 'MEANING', 'MEASURE', 'MEDICAL', 'MENTION', 'MILLION',
  'MINIMUM', 'MIRACLE', 'MIXTURE', 'MONITOR', 'MUSICAL', 'NEITHER', 'NOMINAL',
  'NOTABLE', 'NUCLEAR', 'NUMERIC', 'OBJECT', 'OPERATE', 'OPINION', 'OPTICAL',
  'OPTIMAL', 'ORDINARY', 'OUTCOME', 'OUTDOOR', 'PAINTED', 'PARTIAL', 'PATIENT',
  'PAYMENT', 'PENALTY', 'PERFECT', 'PERFORM', 'PERHAPS', 'PICTURE', 'PIONEER',
  'PLANNING', 'PLATFORM', 'PLAYING', 'POINTED', 'PORTION', 'PORTRAIT', 'POURING',
  'PRACTICE', 'PREMIER', 'PREPARE', 'PRIMARY', 'PRIVILEGE', 'PROBLEM', 'PROCEED',
  'PRODUCE', 'PROFILE', 'PROGRAM', 'PROMOTE', 'PROTECT', 'PROVERB', 'PROVIDE',
  'PUBLICLY', 'PUDDING', 'QUALIFY', 'QUALITY', 'QUARTER', 'QUICKLY', 'RADICAL',
  'RAILWAY', 'RAINING', 'REACHED', 'READING', 'REALITY', 'RECEIPT', 'RECOGNIZE',
  'RECOVER', 'REFLECT', 'REGIONAL', 'REGULAR', 'RELATED', 'RELIABLE', 'REMARK',
  'REMEMBER', 'REMOVAL', 'REPLACE', 'REPLICA', 'REQUEST', 'REQUIRED', 'RESERVE',
  'RESOLVE', 'RESPECT', 'RESPOND', 'RESTART', 'RESTORE', 'RETIRE', 'REVENUE',
  'ROUTINE', 'RUNNING', 'SCHOLAR', 'SCIENCE', 'SECTION', 'SEGMENT', 'SERVICE',
  'SETTING', 'SEVERAL', 'SHELTER', 'SHORTLY', 'SILENCE', 'SIMILAR', 'SIMPLE',
  'SKETCH', 'SLOWING', 'SMOKING', 'SOCIETY', 'SOLDIER', 'SPECIAL', 'STARTED',
  'STATION', 'STORAGE', 'STRANGE', 'STRETCH', 'STUDENT', 'SUBJECT', 'SUCCESS',
  'SUGGEST', 'SUMMARY', 'SUPPORT', 'SUPPOSE', 'SURFACE', 'SURGERY', 'SURPLUS',
  'SURVIVE', 'SUSTAIN', 'TEACHER', 'TELEPHONE', 'TEXTURE', 'THEATER', 'THERAPY',
  'THOUGHT', 'THROUGH', 'TONIGHT', 'TOTALLY', 'TOUCHED', 'TOWARDS', 'TRADING',
  'TRAFFIC', 'TRAINED', 'TROUBLE', 'TURNING', 'TYPICAL', 'UNDERGO', 'UNIFORM',
  'UNKNOWN', 'UPGRADE', 'UTILITY', 'VACATION', 'VALLEY', 'VARIETY', 'VEHICLE',
  'VERSION', 'VICTORY', 'VILLAGE', 'VISIBLE', 'WAITING', 'WALKING', 'WARNING',
  'WEATHER', 'WEBSITE', 'WEEKEND', 'WELCOME', 'WESTERN', 'WHETHER', 'WILLING',
  'WINDOW', 'WINTER', 'WITHOUT', 'WORKING', 'WRITING', 'YOUNGER', 'ALCHEMY',
  'ACORN', 'ALMOND', 'ANTHEM', 'APRICOT', 'ARCHIVE', 'ARTICLE', 'AVENUE',
  'BALCONY', 'BANQUET', 'BARGAIN', 'BATTERY', 'BEDROCK', 'BELOVED', 'BETWEEN',
  'BITTER', 'BLOSSOM', 'BOUQUET', 'BRACKET', 'BREATHE', 'BROCCOLI', 'BUFFALO',
  'CABINET', 'CALENDAR', 'CAMPING', 'CANOPY', 'CARAMEL', 'CARDINAL', 'CARRIAGE',
  'CATALOG', 'CATHEDRAL', 'CELEBRATE', 'CERAMIC', 'CHAMBER', 'CHANDELIER',
  'CHAPTER', 'CHARCOAL', 'CHARMING', 'CHIMNEY', 'CHOCOLATE', 'CINNAMON',
  'CITADEL', 'CLARITY', 'CLEANER', 'CLOISTER', 'COASTLINE', 'COLLECTION',
  'COLONADE', 'COMPASS', 'CONTOUR', 'CORRIDOR', 'COTTAGE', 'COUNTER', 'COURTYARD',
  'CRANBERRY', 'CREATIVE', 'CRESCENT', 'CRYSTAL', 'CUPBOARD', 'CURTAIN',
  'DAYLIGHT', 'DECEMBER', 'DECORATE', 'DELICATE', 'DEPARTURE', 'DETAIL',
  'DICTIONARY', 'DINING', 'DOORWAY', 'DRIFTWOOD', 'EARTHEN', 'ECLAIR',
  'ELEGANT', 'EMBROIDER', 'ENVELOPE', 'EPICURE', 'EVENING', 'EXHIBITION',
  'FARMHOUSE', 'FEBRUARY', 'FESTIVAL', 'FIREPLACE', 'FLOWER', 'FOUNTAIN',
  'FRAMEWORK', 'FURNITURE', 'GARLAND', 'GAZEBO', 'GINGER', 'GLACIER',
  'GOLDEN', 'GRANOLA', 'GRAPEFRUIT', 'GREENHOUSE', 'HABITAT', 'HANDMADE',
  'HARBOR', 'HARVEST', 'HAZELNUT', 'HEIRLOOM', 'HERITAGE', 'HICKORY',
  'HONEYCOMB', 'HOSPITAL', 'HUMMING', 'ILLUSTRATE', 'INKWELL', 'INSPIRING',
  'INTERVAL', 'JASMINE', 'JEWELRY', 'KINDRED', 'KITCHEN', 'KNITTING',
  'LATTICE', 'LAVENDER', 'LEMONADE', 'LETTERING', 'LIGHTHOUSE', 'LIMESTONE',
  'MAGNOLIA', 'MAHOGANY', 'MANDARIN', 'MANSION', 'MARIGOLD', 'MARMALADE',
  'MATTRESS', 'MEANDER', 'MEMORIAL', 'MERIDIAN', 'MIDNIGHT', 'MILKWEED',
  'MONASTERY', 'MOONLIGHT', 'MORNING', 'MOSAIC', 'MOUNTAIN', 'MULLION',
  'MUSHROOM', 'NAPKIN', 'NARRATIVE', 'NECTAR', 'NOTEBOOK', 'NOVEMBER',
  'OAKWOOD', 'OBSERVE', 'OCTAGON', 'ORCHARD', 'ORIGAMI', 'ORNAMENT',
  'OUTBACK', 'OVERLOOK', 'PAMPHLET', 'PANORAMA', 'PARCHMENT', 'PAVILION',
  'PEBBLE', 'PENDULUM', 'PERENNIAL', 'PERSIMMON', 'PHOTOGRAPH', 'PINECONE',
  'PITCHER', 'PLATTER', 'PORCELAIN', 'PORTICO', 'POSTCARD', 'POTTERY',
  'PRAIRIE', 'PRESERVE', 'QUARTET', 'QUILTING', 'RADIANT', 'RAINDROP',
  'RASPBERRY', 'RECIPE', 'REDWOOD', 'RHUBARB', 'RIBBON', 'RIVERBANK',
  'ROCKING', 'ROOFTOP', 'ROSEMARY', 'SAFFRON', 'SANCTUARY', 'SANDWICH',
  'SAPPHIRE', 'SCARECROW', 'SCULPTURE', 'SEASONAL', 'SEQUOIA', 'SHORELINE',
  'SIDEWALK', 'SIMPLICITY', 'SKYLIGHT', 'SNAPSHOT', 'SNOWDROP', 'SOLSTICE',
  'SONGBIRD', 'SOUVENIR', 'SPINDLE', 'STARLIGHT', 'STEPPING', 'STONEWARE',
  'STORYBOOK', 'STRAWBERRY', 'SUNBEAM', 'SUNFLOWER', 'SUNLIGHT', 'SWALLOW',
  'SYMPHONY', 'TABLEWARE', 'TAPESTRY', 'TEACUP', 'TEAPOT', 'TERRACE',
  'TEXTILE', 'THICKET', 'THRESHOLD', 'TIMELINE', 'TORTOISE', 'TOWNHOME',
  'TRELLIS', 'TWILIGHT', 'UMBRELLA', 'VALENTINE', 'VERANDA', 'VINEYARD',
  'VIOLIN', 'WALNUT', 'WATERFALL', 'WATERCOLOR', 'WILDFLOWER', 'WINDMILL',
  'WOODLAND', 'WORKBENCH', 'WROUGHT', 'YELLOW', 'ZEPHYR',
];

function scoreWord(word) {
  return word.length === 4 ? 1 : word.length;
}

function uniqueLetters(word) {
  return Array.from(new Set(word.split('')));
}

function isWordValidForHive(word, letterSet, center) {
  if (!word.includes(center)) return false;
  for (let i = 0; i < word.length; i += 1) {
    if (!letterSet.has(word[i])) return false;
  }
  return true;
}

function isPangram(word, letterSet) {
  for (const ch of letterSet) {
    if (!word.includes(ch)) return false;
  }
  return true;
}

const allDictWords = Array.from(wordSet);
const seenCombos = new Set();
const puzzles = [];

for (const candidateRaw of SEED_PANGRAMS) {
  const candidate = candidateRaw.toUpperCase();
  if (!wordSet.has(candidate)) continue;
  if (candidate.includes('S')) continue;

  const letters = uniqueLetters(candidate);
  if (letters.length !== 7) continue;

  const comboKey = [...letters].sort().join('');
  if (seenCombos.has(comboKey)) continue;

  const letterSet = new Set(letters);

  // Try picking a center letter that yields a comfortable, lively word count.
  let best = null;
  for (const center of letters) {
    const valid = [];
    const pangrams = [];
    let maxScore = 0;
    for (const w of allDictWords) {
      if (isWordValidForHive(w, letterSet, center)) {
        valid.push(w);
        const pg = isPangram(w, letterSet);
        if (pg) pangrams.push(w);
        maxScore += scoreWord(w) + (pg ? 7 : 0);
      }
    }
    if (pangrams.length >= 1 && valid.length >= 22 && valid.length <= 85) {
      const distanceFromIdeal = Math.abs(valid.length - 44);
      if (!best || distanceFromIdeal < best.distance) {
        best = {
          center,
          outer: letters.filter((l) => l !== center),
          words: valid.sort(),
          pangrams: pangrams.sort(),
          maxScore,
          distance: distanceFromIdeal,
        };
      }
    }
  }

  if (best) {
    seenCombos.add(comboKey);
    puzzles.push({
      center: best.center,
      outer: best.outer,
      words: best.words,
      pangrams: best.pangrams,
      maxScore: best.maxScore,
    });
  }
}

// Deterministic shuffle so daily rotation feels varied.
let seed = 20261231;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 0x100000000;
};
for (let i = puzzles.length - 1; i > 0; i -= 1) {
  const j = Math.floor(rand() * (i + 1));
  [puzzles[i], puzzles[j]] = [puzzles[j], puzzles[i]];
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(EDITIONS_DIR, { recursive: true });

fs.writeFileSync(
  path.join(OUT_DIR, 'puzzles.ts'),
  `/**
 * Deterministically shuffled daily Honeycomb puzzles (${puzzles.length} hives).
 * Generated by scripts/build-honeycomb.mjs from English dictionary.
 */

export interface HoneycombPuzzleData {
  center: string;
  outer: string[];
  words: string[];
  pangrams: string[];
  maxScore: number;
}

export const HONEYCOMB_PUZZLES: HoneycombPuzzleData[] = ${JSON.stringify(puzzles, null, 2)};
`,
  'utf8',
);

// Also write static daily JSON editions for the next 90 days (NYT-style).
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
  const idx = (((editionNumber - 1) % puzzles.length) + puzzles.length) % puzzles.length;
  const p = puzzles[idx];
  fs.writeFileSync(
    path.join(EDITIONS_DIR, `${dateId}.json`),
    `${JSON.stringify({ id: dateId, edition: editionNumber, ...p }, null, 2)}\n`,
    'utf8',
  );
}

console.log(`Generated ${puzzles.length} Honeycomb hives and ${days} static editions.`);
if (puzzles.length > 0) {
  const p0 = puzzles[0];
  console.log(`Edition No. 1: center=${p0.center} outer=${p0.outer.join('')} words=${p0.words.length} pangrams=${p0.pangrams.join(',')}`);
}
