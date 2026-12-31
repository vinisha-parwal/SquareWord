import {
  renderCertificateCanvas,
  type CertificateFormat,
  type CertificatePalette,
} from '../../platform/certificate';
import { getEditionNumber } from '../../platform/edition';
import type { HoneycombEdition } from './puzzle';
import {
  getRankForScore,
  type HoneycombGameState,
  type HoneycombStats,
} from './state';

function drawHex(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  stroke: string,
  letter: string,
  textColor: string,
): void {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 3) * i;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = stroke;
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.font = `700 ${Math.round(r * 0.72)}px "IBM Plex Mono", ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, cx, cy + 2);
  ctx.restore();
}

function drawHiveVisual(
  ctx: CanvasRenderingContext2D,
  area: { x: number; y: number; width: number; height: number },
  palette: CertificatePalette,
  center: string,
  outer: string[],
): void {
  const cx = area.x + area.width / 2;
  const cy = area.y + area.height / 2;
  const r = Math.min(area.width, area.height) * 0.165;
  const gap = r * 1.84;

  // Flat-top hexagon offsets.
  const offsets: [number, number][] = [
    [0, -gap],
    [gap * Math.cos(Math.PI / 6), -gap * Math.sin(Math.PI / 6)],
    [gap * Math.cos(Math.PI / 6), gap * Math.sin(Math.PI / 6)],
    [0, gap],
    [-gap * Math.cos(Math.PI / 6), gap * Math.sin(Math.PI / 6)],
    [-gap * Math.cos(Math.PI / 6), -gap * Math.sin(Math.PI / 6)],
  ];

  drawHex(ctx, cx, cy, r, palette.present, palette.ink, center, '#FBFAF6');
  outer.slice(0, 6).forEach((letter, i) => {
    const [dx, dy] = offsets[i];
    drawHex(ctx, cx + dx, cy + dy, r, '#FAF7F2', palette.rule, letter, palette.ink);
  });
}

export function buildHoneycombShareText(
  state: HoneycombGameState,
  edition: HoneycombEdition,
): string {
  const edNo = getEditionNumber(state.puzzleId);
  const rank = getRankForScore(state.score, edition.maxScore).current.label;
  const pgCount = state.foundWords.filter((w) =>
    edition.pangrams.includes(w),
  ).length;
  const pgNote = pgCount > 0 ? ` · ${pgCount} Pangram${pgCount > 1 ? 's' : ''}` : '';
  return `SQUAREWORD · Honeycomb No. ${edNo}\n${rank} · ${state.foundWords.length} words · ${state.score} pts${pgNote}`;
}

export async function renderHoneycombCertificate(
  state: HoneycombGameState,
  edition: HoneycombEdition,
  stats: HoneycombStats,
  opts: {
    format: CertificateFormat;
    penName: string;
    highContrast: boolean;
  },
): Promise<HTMLCanvasElement> {
  const editionNumber = getEditionNumber(state.puzzleId);
  const rankInfo = getRankForScore(state.score, edition.maxScore);
  const pgCount = state.foundWords.filter((w) =>
    edition.pangrams.includes(w),
  ).length;

  return renderCertificateCanvas({
    format: opts.format,
    publicationName: 'SQUAREWORD',
    gameTitle: 'Honeycomb',
    editionNumber,
    dateId: state.puzzleId,
    heading: rankInfo.current.label,
    sublabel:
      pgCount > 0
        ? `Reader’s Proof · ${pgCount} Pangram${pgCount > 1 ? 's' : ''} Found`
        : 'Reader’s Proof · Daily Hive',
    stampTop: 'HONEYCOMB',
    stampMain: `${state.foundWords.length} WORDS`,
    stampBottom: `${state.score} PTS`,
    penName: opts.penName,
    highContrast: opts.highContrast,
    stats: [
      { label: 'Words', value: String(state.foundWords.length) },
      { label: 'Score', value: String(state.score) },
      { label: 'Streak', value: String(stats.currentStreak) },
    ],
    drawVisual: (ctx, area, palette) =>
      drawHiveVisual(ctx, area, palette, edition.center, state.outerOrder),
  });
}
