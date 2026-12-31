import {
  renderCertificateCanvas,
  type CertificateFormat,
  type CertificatePalette,
} from '../../platform/certificate';
import { getEditionNumber } from '../../platform/edition';
import {
  getHighestUnlockedMilestone,
  type EarnedKeepsake,
} from '../../platform/milestones';
import { evaluateGuess, type LetterStatus } from './evaluate';
import { MAX_GUESSES, WORD_LENGTH, type ProofGameState, type ProofStats } from './state';

function drawProofGrid(
  ctx: CanvasRenderingContext2D,
  area: { x: number; y: number; width: number; height: number },
  palette: CertificatePalette,
  rows: LetterStatus[][],
): void {
  const cols = WORD_LENGTH;
  const maxRows = MAX_GUESSES;
  const gap = Math.round(area.width * 0.036);
  const cellW = Math.floor((area.width - gap * (cols - 1)) / cols);
  const cellH = Math.floor((area.height - gap * (maxRows - 1)) / maxRows);
  const size = Math.min(cellW, cellH);

  const gridW = size * cols + gap * (cols - 1);
  const gridH = size * maxRows + gap * (maxRows - 1);
  const startX = area.x + (area.width - gridW) / 2;
  const startY = area.y + (area.height - gridH) / 2;

  for (let r = 0; r < maxRows; r += 1) {
    const evalRow = rows[r];
    for (let c = 0; c < cols; c += 1) {
      const x = startX + c * (size + gap);
      const y = startY + r * (size + gap);
      const status = evalRow ? evalRow[c] : null;

      if (status === 'exact') {
        ctx.fillStyle = palette.exact;
        ctx.fillRect(x, y, size, size);
      } else if (status === 'present') {
        ctx.fillStyle = palette.present;
        ctx.fillRect(x, y, size, size);
      } else if (status === 'absent') {
        ctx.fillStyle = palette.absent;
        ctx.fillRect(x, y, size, size);
      } else {
        ctx.strokeStyle = palette.rule;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);
      }
    }
  }
}

export function buildSpoilerFreeText(
  state: ProofGameState,
  solution: string,
  stats: ProofStats,
  highContrast: boolean,
): string {
  const edNo = getEditionNumber(state.puzzleId);
  const score = state.status === 'won' ? `${state.guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
  const hard = stats.hardMode ? '*' : '';

  const exact = highContrast ? '🟦' : '🟩';
  const present = highContrast ? '🟧' : '🟨';
  const absent = '⬜';

  const lines = state.guesses.map((g) =>
    evaluateGuess(g, solution)
      .map((st) => (st === 'exact' ? exact : st === 'present' ? present : absent))
      .join(''),
  );

  const milestone = getHighestUnlockedMilestone(stats.currentStreak);
  const suffix =
    stats.currentStreak >= 2
      ? `\nStreak: ${stats.currentStreak}${milestone ? ` · ${milestone.title}` : ''}`
      : '';

  return `SQUAREWORD · Wordle No. ${edNo} — ${score}${hard}\n\n${lines.join('\n')}${suffix}`;
}

export async function renderDailyProofCertificate(
  state: ProofGameState,
  solution: string,
  stats: ProofStats,
  opts: {
    format: CertificateFormat;
    penName: string;
    highContrast: boolean;
  },
): Promise<HTMLCanvasElement> {
  const editionNumber = getEditionNumber(state.puzzleId);
  const rows = state.guesses.map((g) => evaluateGuess(g, solution));
  const won = state.status === 'won';
  const highest = getHighestUnlockedMilestone(stats.currentStreak);

  const stampTop = won ? 'EDITION' : 'FILED';
  const stampMain = won ? `${state.guesses.length} OF ${MAX_GUESSES}` : 'RECORD';
  const stampBottom = highest && won ? highest.title : `NO. ${editionNumber}`;

  const heading = won
    ? highest && stats.currentStreak >= highest.days && stats.currentStreak === highest.days
      ? highest.title
      : 'Edition Solved'
    : 'Edition Filed';

  const sublabel = won
    ? stats.currentStreak > 1
      ? `Reader’s Proof · Day ${stats.currentStreak} Streak`
      : 'Reader’s Proof · Daily Edition'
    : 'Reader’s Proof · Attempt Logged';

  return renderCertificateCanvas({
    format: opts.format,
    publicationName: 'SQUAREWORD',
    gameTitle: 'Wordle',
    editionNumber,
    dateId: state.puzzleId,
    heading,
    sublabel,
    stampTop,
    stampMain,
    stampBottom,
    penName: opts.penName,
    highContrast: opts.highContrast,
    stats: [
      {
        label: 'Score',
        value: won ? `${state.guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`,
      },
      { label: 'Streak', value: String(stats.currentStreak) },
      { label: 'Best', value: String(stats.maxStreak) },
    ],
    drawVisual: (ctx, area, palette) => drawProofGrid(ctx, area, palette, rows),
  });
}

export async function renderMilestoneCertificate(
  keepsake: EarnedKeepsake,
  stats: ProofStats,
  opts: {
    format: CertificateFormat;
    penName: string;
    highContrast: boolean;
  },
): Promise<HTMLCanvasElement> {
  return renderCertificateCanvas({
    format: opts.format,
    publicationName: 'SQUAREWORD',
    gameTitle: keepsake.gameTitle,
    editionNumber: keepsake.editionNumber,
    dateId: keepsake.earnedDateId,
    heading: keepsake.title,
    sublabel: `Subscriber Citation · ${keepsake.days} Consecutive Editions`,
    stampTop: 'READER PROOF',
    stampMain: keepsake.roman,
    stampBottom: `${keepsake.days} DAYS`,
    penName: opts.penName,
    highContrast: opts.highContrast,
    stats: [
      { label: 'Milestone', value: `${keepsake.days}d` },
      { label: 'Best', value: String(stats.maxStreak) },
      { label: 'Solved', value: String(stats.won) },
    ],
  });
}
