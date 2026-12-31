import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DICT_PATH = '/usr/share/dict/words';
const OUT_DIR = path.join(ROOT, 'src', 'games', 'proof');

// Read macOS system dictionary (lowercase alphabetic 5-letter words only).
const raw = fs.readFileSync(DICT_PATH, 'utf8');
const dictWords = new Set();
for (const line of raw.split(/\r?\n/)) {
  const w = line.trim();
  if (/^[a-z]{5}$/.test(w)) {
    dictWords.add(w.toUpperCase());
  }
}

// Hand-curated everyday, warm, newspaper-friendly 5-letter answers.
// Every word is checked for exact length 5, uniqueness, and dictionary membership.
const CURATED_CANDIDATES = [
  // Paper, press & study
  'PRESS', 'PAPER', 'QUIET', 'TABLE', 'PORCH', 'LIGHT', 'GLASS', 'STONE',
  'CLOUD', 'GRAIN', 'MAPLE', 'CLOCK', 'CHAIR', 'BREAD', 'HONEY', 'CEDAR',
  'LINEN', 'STAMP', 'DRAFT', 'FOLIO', 'STORY', 'NOVEL', 'VERSE', 'SHORE',
  'FIELD', 'WATER', 'RIVER', 'TRAIL', 'BRUSH', 'PAINT', 'CHALK', 'SLATE',
  'PRINT', 'SHEET', 'QUILL', 'INDEX', 'WRITE', 'SPEAK', 'VOICE', 'SOUND',
  'MUSIC', 'PIANO', 'FLUTE', 'CHORD', 'TEMPO', 'DANCE', 'WALTZ', 'STAGE',
  'DRAMA', 'SCENE', 'PHOTO', 'ALBUM', 'DIARY', 'CHART', 'ATLAS', 'NORTH',
  'SOUTH', 'NOTES', 'BOOKS', 'PAGES', 'TITLE', 'STYLE', 'THEME', 'FABLE',
  'ESSAY', 'PROSE', 'WORDS', 'BLURB', 'BENCH', 'FRAME', 'SHELF', 'TRUNK',
  'CHEST', 'QUILT', 'BLANK', 'PATCH', 'WEAVE', 'TWILL', 'PLAID', 'SUEDE',
  'CLOTH', 'TWEED', 'DENIM', 'SCARF', 'SHAWL', 'APRON', 'GLOVE', 'WATCH',
  'JEWEL', 'PEARL', 'AMBER', 'CORAL', 'TOPAZ', 'IVORY', 'EBONY', 'OCHRE',
  'UMBER', 'SEPIA', 'CREAM', 'BEIGE', 'TAUPE', 'BLUSH', 'MAUVE', 'LILAC',
  'AZURE', 'STEEL', 'BRASS', 'LABEL', 'REPLY', 'PROOF', 'CHECK', 'MATCH',
  'ORDER', 'ALIGN', 'FOCUS', 'GUIDE', 'SOLVE', 'COUNT', 'LEARN', 'TEACH',
  'THINK', 'DREAM', 'TRUST', 'SHARE', 'LAUGH', 'BUILD', 'CRAFT', 'FORGE',
  'SHAPE', 'CARVE', 'TRACE', 'BLEND', 'SHIFT', 'SLIDE', 'GLIDE', 'FLOAT',
  'CLIMB', 'REACH', 'GRASP', 'CARRY', 'BRING', 'OFFER', 'GRANT', 'CLAIM',
  'GREET', 'VISIT', 'DRIFT', 'SLEEP', 'SHINE', 'GLEAM', 'BLINK', 'PAUSE',
  'STARE', 'SMELL', 'TASTE', 'TOUCH', 'SENSE', 'PROVE', 'GROUP', 'STACK',
  'STORE', 'RINSE', 'SWEEP', 'MEND', 'RHYME', 'METER', 'CHOIR', 'SOLO',
  // Kitchen & table
  'CANDY', 'PEACH', 'LEMON', 'BERRY', 'OLIVE', 'THYME', 'BASIL', 'SPICE',
  'TOAST', 'CRUMB', 'PLATE', 'SPOON', 'KNIFE', 'LADLE', 'WHISK', 'SIEVE',
  'GRATE', 'BROIL', 'ROAST', 'APPLE', 'MANGO', 'GRAPE', 'MELON', 'GUAVA',
  'CIDER', 'JUICE', 'BROTH', 'SYRUP', 'SUGAR', 'FLOUR', 'YEAST', 'DOUGH',
  'CRUST', 'JELLY', 'SALTY', 'SWEET', 'TANGY', 'SOUR', 'SPICY', 'SMOKY',
  'SALAD', 'PASTA', 'WHEAT', 'MAIZE', 'CLOVE', 'ANISE', 'CUMIN', 'CHILI',
  'ONION', 'CHIVE', 'GOURD', 'CACAO', 'COCOA', 'LATTE', 'MOCHA', 'STEAM',
  'STOVE', 'FEAST', 'DINER', 'BISTRO', 'TABLE', 'MUG', 'FLASK', 'CARAF',
  // Home & architecture
  'LODGE', 'CABIN', 'ATTIC', 'STAIR', 'ENTRY', 'LOBBY', 'FOYER', 'PATIO',
  'MANOR', 'VILLA', 'PLAZA', 'COURT', 'FORUM', 'ABBEY', 'SPIRE', 'VAULT',
  'TOWER', 'BLIND', 'SHADE', 'DRAPE', 'BRICK', 'ADOBE', 'PLANK', 'JOIST',
  'LATCH', 'HINGE', 'DRILL', 'PLANE', 'AUGER', 'LEVEL', 'PLUMB', 'RULER',
  'SCALE', 'RATIO', 'ANGLE', 'CURVE', 'POINT', 'SOLID', 'PRISM', 'ROUND',
  'CROSS', 'STRIP', 'SWIRL', 'SPARK', 'FLAME', 'EMBER', 'SMOKE', 'WHEEL',
  'SPOKE', 'PEDAL', 'BRAKE', 'TRACK', 'TRAIN', 'COACH', 'DEPOT', 'CARGO',
  'BERTH', 'HOTEL', 'MOTEL', 'FERRY', 'CANOE', 'YACHT', 'SLOOP', 'BARGE',
  'WHARF', 'HOUSE', 'FLOOR', 'ROOF', 'DOOR', 'WALL', 'FENCE', 'HEDGE',
  'GROVE', 'PORCH', 'EAVES', 'GABLE', 'CELLAR', 'TOWER', 'STONE', 'MASON',
  // Nature & weather
  'FROST', 'STORM', 'BLOOM', 'PETAL', 'PLANT', 'STALK', 'BIRCH', 'ASPEN',
  'ALDER', 'GRASS', 'MOSSY', 'EARTH', 'LOAMY', 'SANDY', 'ROCKY', 'CLIFF',
  'RIDGE', 'CREEK', 'BROOK', 'MARSH', 'OASIS', 'COAST', 'BEACH', 'SHOAL',
  'CRANE', 'EGRET', 'HERON', 'ROBIN', 'FINCH', 'STORK', 'RAVEN', 'EAGLE',
  'OTTER', 'BISON', 'MOOSE', 'WHALE', 'SHARK', 'TROUT', 'PERCH', 'SHELL',
  'CONCH', 'SNARE', 'VIOLA', 'CELLO', 'ORGAN', 'CHIME', 'ACORN', 'TULIP',
  'DAISY', 'ASTER', 'PEONY', 'PANSY', 'POPPY', 'LOTUS', 'THORN', 'BRIAR',
  'SHRUB', 'HEATH', 'GLADE', 'PLAIN', 'DELTA', 'FJORD', 'BAYOU', 'CLOUD',
  'SLEET', 'GUSTY', 'SUNNY', 'MISTY', 'FOGGY', 'WINDY', 'RAINY', 'SNOWY',
  'COMET', 'ORBIT', 'SOLAR', 'LUNAR', 'PHASE', 'NIGHT', 'EARLY', 'LATER',
  'DAILY', 'MONTH', 'EPOCH', 'BRIEF', 'SHORT', 'CLOSE', 'APART', 'ALIVE',
  'ALONE', 'AWAKE', 'BRAVE', 'CLEAR', 'CRISP', 'EAGER', 'FAINT', 'FRESH',
  'GRAND', 'HAPPY', 'HEAVY', 'JOLLY', 'LOYAL', 'MERRY', 'NOBLE', 'PEACE',
  'PROUD', 'QUICK', 'READY', 'RIGHT', 'SHARP', 'SHINY', 'SILLY', 'SMART',
  'SMILE', 'STILL', 'SWIFT', 'THICK', 'TIDAL', 'TIGHT', 'TIMID', 'TOUGH',
  'VIVID', 'YOUNG', 'ZESTY', 'CLEAN', 'GRACE', 'HASTY', 'INNER', 'LUCKY',
  'MINOR', 'OUTER', 'PRIME', 'REALM', 'RELAX', 'ROUGH', 'SOBER', 'SPARE',
  'STERN', 'STOUT', 'SUPER', 'TRULY', 'UPPER', 'USUAL', 'UTTER', 'VAGUE',
  'VALID', 'VALUE', 'WHICH', 'WHOLE', 'WORTH', 'AMBER', 'CHEST', 'CORAL',
  'CYPRESS', 'FLORA', 'FAUNA', 'FRUIT', 'FUNGI', 'GREEN', 'GROWN', 'HAVEN',
  'HILLS', 'HORSES', 'ISLAND', 'IVORY', 'JOINT', 'KNOT', 'LEDGE', 'LIGHT',
  'LILAC', 'MEADOW', 'MIRTH', 'MORAL', 'MOTIF', 'MOUNT', 'MUSIC', 'NAVAL',
  'OASIS', 'OCEAN', 'OLIVE', 'OPERA', 'OUTER', 'OZONE', 'PANEL', 'PARKA',
  'PARTY', 'PAUSE', 'PEARL', 'PENNY', 'PIANO', 'PILOT', 'PINES', 'PITCH',
  'PIXEL', 'PLANT', 'PLAZA', 'PLUCK', 'PLUME', 'POINT', 'POLAR', 'POISE',
  'POND', 'PRIDE', 'PRIME', 'PRIZE', 'PROUD', 'PRUNE', 'PULSE', 'PUPIL',
  'PURSE', 'QUART', 'QUEEN', 'QUEST', 'QUEUE', 'QUICK', 'QUILT', 'QUITE',
  'QUOTE', 'RADAR', 'RADIO', 'RAINY', 'RAISE', 'RALLY', 'RANCH', 'RANGE',
  'RAPID', 'RATIO', 'REACH', 'REACT', 'READY', 'REBEL', 'REIGN', 'RELAX',
  'RELAY', 'RELIC', 'REMIT', 'RENEW', 'REPAY', 'RERUN', 'RESET', 'RIDER',
  'RIDGE', 'RIFLE', 'RIGHT', 'RIGID', 'RINSE', 'RISEN', 'RIVAL', 'RIVER',
  'ROAST', 'ROBIN', 'ROBOT', 'ROCKY', 'RODEO', 'ROMAN', 'ROOST', 'ROOTS',
  'ROTOR', 'ROUGE', 'ROUND', 'ROUTE', 'ROYAL', 'RUGBY', 'RULER', 'RUMOR',
  'RURAL', 'RUSTY', 'SAINT', 'SALAD', 'SALON', 'SALSA', 'SALTY', 'SANDY',
  'SATIN', 'SAUCE', 'SAUNA', 'SCARF', 'SCENT', 'SCOLD', 'SCONE', 'SCOOP',
  'SCOPE', 'SCORE', 'SCORN', 'SCOUT', 'SCRAP', 'SCREW', 'SCRUB', 'SEIZE',
  'SENSE', 'SEPIA', 'SERENE', 'SERVE', 'SETUP', 'SEVEN', 'SHADE', 'SHADY',
  'SHAFT', 'SHAKE', 'SHALLOW', 'SHAME', 'SHAPE', 'SHARD', 'SHARE', 'SHARK',
  'SHARP', 'SHAVE', 'SHAWL', 'SHEEP', 'SHEER', 'SHEET', 'SHELF', 'SHELL',
  'SHIFT', 'SHINE', 'SHINY', 'SHIRE', 'SHIRT', 'SHOCK', 'SHORE', 'SHORT',
  'SHOUT', 'SHOVE', 'SHOWN', 'SHOWY', 'SHRUB', 'SHRUG', 'SHYLY', 'SIGHT',
  'SIGMA', 'SILLY', 'SINCE', 'SINEW', 'SIREN', 'SIXTH', 'SIXTY', 'SKATE',
  'SKETCH', 'SKILL', 'SKIRT', 'SKULL', 'SLANT', 'SLASH', 'SLATE', 'SLEEK',
  'SLEEP', 'SLEET', 'SLEPT', 'SLICE', 'SLICK', 'SLIDE', 'SLOPE', 'SLOTH',
  'SMALL', 'SMART', 'SMASH', 'SMEAR', 'SMELL', 'SMILE', 'SMOKE', 'SMOKY',
  'SNACK', 'SNAIL', 'SNAKE', 'SNARE', 'SNEAK', 'SNIFF', 'SNORE', 'SNOWY',
  'SOAPY', 'SOBER', 'SOGGY', 'SOLAR', 'SOLID', 'SOLVE', 'SONIC', 'SONNET',
  'SOOTH', 'SORRY', 'SOUND', 'SOUTH', 'SPACE', 'SPADE', 'SPARE', 'SPARK',
  'SPAWN', 'SPEAK', 'SPEAR', 'SPECK', 'SPEED', 'SPELL', 'SPEND', 'SPENT',
  'SPICE', 'SPICY', 'SPILL', 'SPINE', 'SPIRE', 'SPITE', 'SPLIT', 'SPOIL',
  'SPOKE', 'SPOON', 'SPORT', 'SPRAY', 'SPREE', 'SPRIG', 'SQUAD', 'SQUAT',
  'STACK', 'STAFF', 'STAGE', 'STAIN', 'STAIR', 'STAKE', 'STALE', 'STALK',
  'STALL', 'STAMP', 'STAND', 'STARE', 'STARK', 'START', 'STASH', 'STATE',
  'STAVE', 'STEAD', 'STEAK', 'STEAL', 'STEAM', 'STEEL', 'STEEP', 'STEER',
  'STERN', 'STICK', 'STIFF', 'STILL', 'STILT', 'STING', 'STINT', 'STOCK',
  'STOIC', 'STOKE', 'STOLE', 'STOMP', 'STONE', 'STONY', 'STOOD', 'STOOL',
  'STOOP', 'STORE', 'STORK', 'STORM', 'STORY', 'STOUT', 'STOVE', 'STRAP',
  'STRAW', 'STRAY', 'STRIP', 'STRUT', 'STUDY', 'STUFF', 'STUMP', 'STUNG',
  'STUNK', 'STUNT', 'STYLE', 'SUAVE', 'SUGAR', 'SUITE', 'SULKY', 'SUNNY',
  'SUPER', 'SURGE', 'SUSHI', 'SWAMP', 'SWARM', 'SWEAR', 'SWEAT', 'SWEEP',
  'SWEET', 'SWELL', 'SWEPT', 'SWIFT', 'SWINE', 'SWING', 'SWIRL', 'SWISH',
  'SWORD', 'SWORE', 'SWORN', 'SWUNG', 'SYRUP', 'TABBY', 'TABLE', 'TABOO',
  'TACIT', 'TACKY', 'TAFFY', 'TAINT', 'TAKEN', 'TALON', 'TANGO', 'TANGY',
  'TAPER', 'TAPIR', 'TARDY', 'TAROT', 'TASTE', 'TASTY', 'TAUNT', 'TAUPE',
  'TAWNY', 'TEACH', 'TEARY', 'TEASE', 'TEMPO', 'TENOR', 'TENSE', 'TENTH',
  'TEPID', 'TERRA', 'TERSE', 'THANK', 'THEFT', 'THEIR', 'THEME', 'THERE',
  'THESE', 'THICK', 'THIEF', 'THIGH', 'THING', 'THINK', 'THIRD', 'THONG',
  'THORN', 'THOSE', 'THREE', 'THREW', 'THROB', 'THROW', 'THRUM', 'THUMB',
  'THUMP', 'THYME', 'TIARA', 'TIBIA', 'TIDAL', 'TIGER', 'TIGHT', 'TILDE',
  'TIMER', 'TIMID', 'TIPSY', 'TITLE', 'TOAST', 'TODAY', 'TODDY', 'TOKEN',
  'TONAL', 'TONGA', 'TONIC', 'TOOTH', 'TOPAZ', 'TOPIC', 'TORCH', 'TORSO',
  'TOTEM', 'TOUCH', 'TOUGH', 'TOWEL', 'TOWER', 'TOXIC', 'TRACE', 'TRACK',
  'TRACT', 'TRADE', 'TRAIL', 'TRAIN', 'TRAIT', 'TRAMP', 'TRASH', 'TRAWL',
  'TREAD', 'TREAT', 'TREND', 'TRIAD', 'TRIAL', 'TRIBE', 'TRICE', 'TRICK',
  'TRIED', 'TRIPE', 'TRITE', 'TROLL', 'TROOP', 'TROPE', 'TROUT', 'TROVE',
  'TRUCE', 'TRUCK', 'TRUER', 'TRULY', 'TRUMP', 'TRUNK', 'TRUSS', 'TRUST',
  'TRUTH', 'TRYST', 'TUBAL', 'TUBER', 'TULIP', 'TUMOR', 'TUNIC', 'TURBO',
  'TUTOR', 'TWANG', 'TWEAK', 'TWEED', 'TWEET', 'TWICE', 'TWINE', 'TWIRL',
  'TWIST', 'TWIXT', 'TYING', 'UDDER', 'ULCER', 'ULTRA', 'UMBER', 'UMBRA',
  'UNCLE', 'UNCUT', 'UNDER', 'UNDID', 'UNDUE', 'UNFED', 'UNFIT', 'UNIFY',
  'UNION', 'UNITE', 'UNITY', 'UNLIT', 'UNMET', 'UNSET', 'UNTIE', 'UNTIL',
  'UNWED', 'UNZIP', 'UPPER', 'UPSET', 'URBAN', 'URINE', 'USAGE', 'USHER',
  'USING', 'USUAL', 'USURP', 'UTILE', 'UTTER', 'VAGUE', 'VALET', 'VALID',
  'VALOR', 'VALUE', 'VALVE', 'VAPID', 'VAPOR', 'VAULT', 'VAUNT', 'VEGAN',
  'VENOM', 'VENUE', 'VERGE', 'VERSE', 'VERSO', 'VERVE', 'VICAR', 'VIDEO',
  'VIGIL', 'VIGOR', 'VILLA', 'VINYL', 'VIOLA', 'VIPER', 'VIRAL', 'VIRUS',
  'VISIT', 'VISOR', 'VISTA', 'VITAL', 'VIVID', 'VIXEN', 'VOCAL', 'VODKA',
  'VOGUE', 'VOICE', 'VOILA', 'VOTER', 'VOUCH', 'VOWEL', 'VYING', 'WACKY',
  'WAFER', 'WAGER', 'WAGON', 'WAIST', 'WAIVE', 'WALTZ', 'WARTY', 'WASTE',
  'WATCH', 'WATER', 'WAVER', 'WAXEN', 'WEARY', 'WEAVE', 'WEDGE', 'WEEDY',
  'WEIGH', 'WEIRD', 'WELCH', 'WELSH', 'WENCH', 'WHACK', 'WHALE', 'WHARF',
  'WHEAT', 'WHEEL', 'WHELP', 'WHERE', 'WHICH', 'WHIFF', 'WHILE', 'WHINE',
  'WHINY', 'WHIRL', 'WHISK', 'WHITE', 'WHOLE', 'WHOOP', 'WHOSE', 'WIDEN',
  'WIDER', 'WIDOW', 'WIDTH', 'WIELD', 'WIGHT', 'WILLY', 'WIMPY', 'WINCE',
  'WINCH', 'WINDY', 'WISER', 'WISPY', 'WITCH', 'WITTY', 'WOKEN', 'WOMAN',
  'WOMEN', 'WOODY', 'WOOER', 'WOOLY', 'WORDY', 'WORLD', 'WORRY', 'WORSE',
  'WORST', 'WORTH', 'WOULD', 'WOUND', 'WOVEN', 'WRACK', 'WRATH', 'WREAK',
  'WRECK', 'WREST', 'WRING', 'WRIST', 'WRITE', 'WRONG', 'WROTE', 'WRUNG',
  'WRYLY', 'YACHT', 'YEARN', 'YEAST', 'YIELD', 'YOUNG', 'YOUTH', 'ZEBRA',
  'ZESTY', 'ZONAL',
];

// Exclude harsh/unpleasant words from a calm morning paper.
const EXCLUDE_FROM_ANSWERS = new Set([
  'ULCER', 'TUMOR', 'URINE', 'VODKA', 'VENOM', 'VIRUS', 'VIXEN', 'THONG',
  'WENCH', 'STINK', 'STUNK', 'SHAME', 'CRAP', 'DUNG', 'CORPSE', 'SCREW',
  'TRAMP', 'SLIME', 'TRASH', 'CRIME', 'THIEF', 'THEFT', 'TOXIC', 'TABOO',
]);

// Deduplicate and verify every answer word exists in the real dictionary.
const seen = new Set();
const answers = [];
for (const word of CURATED_CANDIDATES) {
  if (/^[A-Z]{5}$/.test(word) && dictWords.has(word) && !seen.has(word) && !EXCLUDE_FROM_ANSWERS.has(word)) {
    seen.add(word);
    answers.push(word);
    dictWords.add(word);
  }
}

// Deterministic Fisher-Yates shuffle so every reader gets the exact same daily sequence.
let seed = 20261231;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 0x100000000;
};
for (let i = answers.length - 1; i > 0; i -= 1) {
  const j = Math.floor(rand() * (i + 1));
  [answers[i], answers[j]] = [answers[j], answers[i]];
}

// Also ensure common modern 5-letter guesses (plurals/verbs not always in web2) are included.
const EXTRA_VALID = ['NOTES', 'BOOKS', 'PAGES', 'WORDS', 'ROOTS', 'LAKES', 'TREES', 'BIRDS', 'WINDS', 'STARS', 'WAVES', 'TIDES', 'DUNES', 'PIERS', 'HILLS', 'PINES', 'AUDIO', 'ADIEU', 'CRANE', 'SLATE', 'STARE', 'RAISE', 'ROATE', 'SOARE', 'IRATE', 'TARES', 'EMAIL', 'EMOJI', 'INBOX', 'LOGIN', 'CACHE', 'PIXEL', 'RETRO', 'VINYL', 'INDIE', 'LATTE', 'MOCHA', 'SUSHI', 'BENTO', 'RAMEN', 'PASTA', 'TACOS', 'SALSA', 'BAGEL', 'CREPE', 'DONUT', 'PIZZA', 'CHAI', 'MATCH', 'PROOF'];
for (const w of EXTRA_VALID) {
  if (/^[A-Z]{5}$/.test(w)) dictWords.add(w);
}

const sortedValid = Array.from(dictWords).sort();

fs.writeFileSync(
  path.join(OUT_DIR, 'answers.ts'),
  `/**
 * Deterministically shuffled daily answer list for Proof (${answers.length} words).
 * Generated by scripts/build-dictionary.mjs — verified against English dictionary.
 */
export const ANSWER_WORDS: string[] = ${JSON.stringify(answers, null, 2)};
`,
  'utf8',
);

fs.writeFileSync(
  path.join(OUT_DIR, 'validGuesses.ts'),
  `/**
 * Accepted 5-letter English guesses for Proof (${sortedValid.length} words).
 * Generated locally by scripts/build-dictionary.mjs.
 */
const PACKED_WORDS =
  '${sortedValid.join(' ')}';

export const VALID_GUESSES: Set<string> = new Set(PACKED_WORDS.split(' '));
`,
  'utf8',
);

console.log(`Wrote ${answers.length} answers and ${sortedValid.length} valid guesses.`);
