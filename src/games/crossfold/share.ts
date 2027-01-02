import {
  renderCertificateCanvas,
  type CertificateFormat,
  type CertificatePalette,
} from '../../platform/certificate';
import { getEditionNumber } from '../../platform/edition';
import type { CrossFoldEdition } from './puzzle';
import {
  formatElapsed,
  type CrossFoldGameState,
  type CrossFoldStats,
} from './state';

function drawMiniCrosswordGrid(
  ctx: CanvasRenderingContext2D,
  area: { x: number; y: number; width: number; height: number },
  palette: CertificatePalette,
  grid: string[],
): void {
  const size = 5;
  const gap = 6;
  const cell = Math.floor(
    (Math.min(area.width, area.height) - gap * (size - 1)) / size,
  );
  const total = cell * size + gap * (size - 1);
  const sx = area.x + (area.width - total) / 2;
  const sy = area.y + (area.height - total) / 2;

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const x = sx + c * (cell + gap);
      const y = sy + r * (cell + gap);
      if (grid[r][c] === '#') {
        ctx.fillStyle = palette.ink;
        ctx.fillRect(x, y, cell, cell);
      } else {
        ctx.fillStyle = palette.exact;
        ctx.fillRect(x, y, cell, cell);
      }
    }
  }
}

export function buildCrossFoldShareText(state: CrossFoldGameState): string {
  const edNo = getEditionNumber(state.puzzleId);
  return `SQUAREWORD · Cross-Fold No. ${edNo}\nSolved in ${formatElapsed(state.elapsedSeconds)}`;
}

export async function renderCrossFoldCertificate(
  state: CrossFoldGameState,
  edition: CrossFoldEdition,
  stats: CrossFoldStats,
  opts: {
    format: CertificateFormat;
    penName: string;
    highContrast: boolean;
  },
): Promise<HTMLCanvasElement> {
  const editionNumber = getEditionNumber(state.puzzleId);
  const timeStr = formatElapsed(state.elapsedSeconds);

  return renderCertificateCanvas({
    format: opts.format,
    publicationName: 'SQUAREWORD',
    gameTitle: 'Cross-Fold',
    editionNumber,
    dateId: state.puzzleId,
    heading: `Solved in ${timeStr}`,
    sublabel:
      stats.currentStreak > 1
        ? `Reader’s Proof · Day ${stats.currentStreak} Streak`
        : 'Reader’s Proof · 5×5 Mini Crossword',
    stampTop: 'CROSS-FOLD',
    stampMain: timeStr,
    stampBottom: `NO. ${editionNumber}`,
    penName: opts.penName,
    highContrast: opts.highContrast,
    stats: [
      { label: 'Time', value: timeStr },
      { label: 'Streak', value: String(stats.currentStreak) },
      {
        label: 'Best',
        value: stats.bestSeconds !== null ? formatElapsed(stats.bestSeconds) : timeStr,
      },
    ],
    drawVisual: (ctx, area, palette) =>
      drawMiniCrosswordGrid(ctx, area, palette, edition.grid),
  });
}
