import fs from 'node:fs';
import path from 'node:path';

/**
 * Generates static NYT-style daily edition JSON files under:
 *   public/editions/proof/YYYY-MM-DD.json
 *
 * Usage:
 *   node scripts/generate-editions.mjs
 *   node scripts/generate-editions.mjs --start 2026-12-25 --days 180
 */

const ROOT = path.resolve(import.meta.dirname, '..');
const ANSWERS_FILE = path.join(ROOT, 'src', 'games', 'proof', 'answers.ts');
const OUT_DIR = path.join(ROOT, 'public', 'editions', 'proof');

const EPOCH_ID = '2026-12-31';

function parseArgs() {
  const args = process.argv.slice(2);
  let start = '2026-12-25';
  let days = 120;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--start' && args[i + 1]) start = args[i + 1];
    if (args[i] === '--days' && args[i + 1]) days = Number(args[i + 1]) || 120;
  }
  return { start, days };
}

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

function loadAnswers() {
  const src = fs.readFileSync(ANSWERS_FILE, 'utf8');
  const match = src.match(/=\s*(\[[\s\S]*?\]);/);
  if (!match) throw new Error('Could not parse ANSWER_WORDS array.');
  return JSON.parse(match[1]);
}

const { start, days } = parseArgs();
const answers = loadAnswers();
fs.mkdirSync(OUT_DIR, { recursive: true });

for (let i = 0; i < days; i += 1) {
  const dateId = addDays(start, i);
  const editionNumber = daysBetween(EPOCH_ID, dateId) + 1;
  const idx = ((editionNumber - 1) % answers.length + answers.length) % answers.length;
  const payload = {
    id: dateId,
    edition: editionNumber,
    solution: answers[idx],
    printDate: dateId,
  };
  fs.writeFileSync(
    path.join(OUT_DIR, `${dateId}.json`),
    `${JSON.stringify(payload, null, 2)}\n`,
    'utf8',
  );
}

console.log(`Generated ${days} static Proof editions from ${start} in public/editions/proof/.`);
