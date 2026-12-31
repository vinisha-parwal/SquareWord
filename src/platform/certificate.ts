/**
 * Renders understated, nostalgic newspaper "Reader's Proof" cards to an HTML
 * <canvas> sized for Instagram Stories (1080×1920) or Square posts (1080×1080).
 * Works across every game in SquareWord via an optional `drawVisual` hook.
 */

import { formatDateline, getVolumeNumber, toRoman } from './edition';

export type CertificateFormat = 'story' | 'square';

export interface CertificatePalette {
  paper: string;
  paperEdge: string;
  ink: string;
  inkMuted: string;
  rule: string;
  exact: string;
  present: string;
  absent: string;
  stamp: string;
}

export function getCertificatePalette(highContrast: boolean): CertificatePalette {
  if (highContrast) {
    return {
      paper: '#F6F3EC',
      paperEdge: '#EAE4D8',
      ink: '#171513',
      inkMuted: '#5C554C',
      rule: '#C6BEB0',
      exact: '#2F6C8F',
      present: '#C86D2D',
      absent: '#78726B',
      stamp: '#1E4D6B',
    };
  }
  return {
    paper: '#F4F0E8',
    paperEdge: '#E8E1D4',
    ink: '#1C1917',
    inkMuted: '#655E54',
    rule: '#CBC2B2',
    exact: '#5B7A5E',
    present: '#C28D38',
    absent: '#8C857B',
    stamp: '#7A3E3E',
  };
}

export interface CertificateOptions {
  format: CertificateFormat;
  publicationName?: string;
  gameTitle: string;
  editionNumber: number;
  dateId: string;
  heading: string;
  sublabel: string;
  stampTop: string;
  stampMain: string;
  stampBottom: string;
  penName?: string;
  stats: { label: string; value: string }[];
  footnote?: string;
  highContrast?: boolean;
  drawVisual?: (
    ctx: CanvasRenderingContext2D,
    area: { x: number; y: number; width: number; height: number },
    palette: CertificatePalette,
  ) => void;
}

function drawPaperTexture(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: CertificatePalette,
): void {
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    width * 0.1,
    width * 0.5,
    height * 0.5,
    height * 0.72,
  );
  grad.addColorStop(0, palette.paper);
  grad.addColorStop(1, palette.paperEdge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle deterministic paper grain specks.
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  ctx.save();
  for (let i = 0; i < 1800; i += 1) {
    const x = rand() * width;
    const y = rand() * height;
    const size = rand() < 0.75 ? 1.5 : 2.5;
    ctx.fillStyle =
      rand() < 0.5 ? 'rgba(28, 25, 23, 0.025)' : 'rgba(255, 252, 246, 0.08)';
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();
}

function drawStamp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  topText: string,
  mainText: string,
  bottomText: string,
  color: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.11); // Gentle hand-stamped tilt.
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.88;

  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 11, 0, Math.PI * 2);
  ctx.stroke();

  // Horizontal ink bars flanking the center label.
  const barY = radius * 0.28;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-radius + 26, -barY);
  ctx.lineTo(radius - 26, -barY);
  ctx.moveTo(-radius + 26, barY);
  ctx.lineTo(radius - 26, barY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '600 17px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillText(topText.toUpperCase(), 0, -radius * 0.5);

  ctx.font = '700 32px "Libre Baskerville", Georgia, serif';
  ctx.fillText(mainText.toUpperCase(), 0, 2);

  ctx.font = '500 16px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillText(bottomText.toUpperCase(), 0, radius * 0.5);

  ctx.restore();
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  tracking: number,
): void {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((sum, w) => sum + w, 0) + Math.max(0, chars.length - 1) * tracking;
  let cursor = cx - totalWidth / 2;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cursor, y);
    cursor += widths[i] + tracking;
  }
}

export async function renderCertificateCanvas(
  opts: CertificateOptions,
): Promise<HTMLCanvasElement> {
  if ('fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback fonts if font loading fails.
    }
  }

  const isStory = opts.format === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;
  const palette = getCertificatePalette(Boolean(opts.highContrast));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  drawPaperTexture(ctx, width, height, palette);

  // Double hairline press border.
  const margin = isStory ? 64 : 46;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(margin, margin, width - margin * 2, height - margin * 2);
  ctx.strokeStyle = palette.rule;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(
    margin + 16,
    margin + 16,
    width - (margin + 16) * 2,
    height - (margin + 16) * 2,
  );

  const innerLeft = margin + 62;
  const innerRight = width - margin - 62;
  const centerX = width / 2;
  const volRoman = toRoman(getVolumeNumber(opts.editionNumber));
  const editionStr = String(Math.max(1, opts.editionNumber)).padStart(2, '0');
  const pubName = (opts.publicationName || 'SQUAREWORD').toUpperCase();

  // Header masthead bar.
  const topY = isStory ? margin + 88 : margin + 66;
  ctx.fillStyle = palette.inkMuted;
  ctx.font = '500 20px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(`VOL. ${volRoman}  ·  NO. ${editionStr}`, innerLeft, topY);
  ctx.textAlign = 'right';
  ctx.fillText(opts.gameTitle.toUpperCase(), innerRight, topY);

  // Double rule beneath masthead.
  const ruleY1 = topY + 34;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(innerLeft, ruleY1);
  ctx.lineTo(innerRight, ruleY1);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerLeft, ruleY1 + 8);
  ctx.lineTo(innerRight, ruleY1 + 8);
  ctx.stroke();

  // Publication name (scale down slightly for longer masthead words).
  const mastY = isStory ? ruleY1 + 112 : ruleY1 + 70;
  ctx.fillStyle = palette.ink;
  const maxMastWidth = innerRight - innerLeft;
  const baseFontSize = isStory ? 96 : 62;
  const baseTracking = isStory ? 8 : 5;
  ctx.font = `700 ${baseFontSize}px "Newsreader", "Libre Baskerville", Georgia, serif`;
  const estWidth =
    ctx.measureText(pubName).width + Math.max(0, pubName.length - 1) * baseTracking;
  const scale = estWidth > maxMastWidth ? maxMastWidth / estWidth : 1;
  ctx.font = `700 ${Math.round(baseFontSize * scale)}px "Newsreader", "Libre Baskerville", Georgia, serif`;
  drawTrackedText(ctx, pubName, centerX, mastY, baseTracking * scale);

  // Date line.
  const dateY = mastY + (isStory ? 80 : 54);
  ctx.fillStyle = palette.inkMuted;
  ctx.font = isStory
    ? '500 22px "IBM Plex Mono", ui-monospace, monospace'
    : '500 18px "IBM Plex Mono", ui-monospace, monospace';
  drawTrackedText(ctx, formatDateline(opts.dateId), centerX, dateY, 2.2);

  // Thin divider rule.
  const divY = dateY + (isStory ? 54 : 36);
  ctx.strokeStyle = palette.rule;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(centerX - 180, divY);
  ctx.lineTo(centerX + 180, divY);
  ctx.stroke();

  // Reader's Proof heading & optional pen name.
  const headY = divY + (isStory ? 105 : 64);
  ctx.fillStyle = palette.inkMuted;
  ctx.font = isStory
    ? '400 italic 30px "Newsreader", "Libre Baskerville", Georgia, serif'
    : '400 italic 24px "Newsreader", "Libre Baskerville", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(opts.sublabel, centerX, headY);

  const titleY = headY + (isStory ? 74 : 50);
  ctx.fillStyle = palette.ink;
  ctx.font = isStory
    ? '700 62px "Libre Baskerville", Georgia, serif'
    : '700 44px "Libre Baskerville", Georgia, serif';
  ctx.fillText(opts.heading, centerX, titleY);

  let afterTitleY = titleY;
  if (opts.penName && opts.penName.trim()) {
    afterTitleY = titleY + (isStory ? 56 : 38);
    ctx.fillStyle = palette.inkMuted;
    ctx.font = isStory
      ? '400 italic 28px "Newsreader", "Libre Baskerville", Georgia, serif'
      : '400 italic 22px "Newsreader", "Libre Baskerville", Georgia, serif';
    ctx.fillText(`Presented to ${opts.penName.trim()}`, centerX, afterTitleY);
  }

  // Visual area + ink stamp.
  if (opts.drawVisual) {
    const visualTop = afterTitleY + (isStory ? 84 : 44);
    const visualHeight = isStory ? 540 : 320;
    const visualWidth = isStory ? 500 : 300;
    opts.drawVisual(
      ctx,
      {
        x: centerX - visualWidth / 2,
        y: visualTop,
        width: visualWidth,
        height: visualHeight,
      },
      palette,
    );

    // Stamp tucked to the lower-right corner of the visual clipping.
    const stampRadius = isStory ? 104 : 76;
    drawStamp(
      ctx,
      isStory ? centerX + 265 : centerX + 255,
      visualTop + visualHeight - (isStory ? 44 : 115),
      stampRadius,
      opts.stampTop,
      opts.stampMain,
      opts.stampBottom,
      palette.stamp,
    );
  } else {
    const stampY = afterTitleY + (isStory ? 280 : 160);
    drawStamp(
      ctx,
      centerX,
      stampY,
      isStory ? 132 : 98,
      opts.stampTop,
      opts.stampMain,
      opts.stampBottom,
      palette.stamp,
    );
  }

  // Stats ledger strip.
  const statsY = isStory ? height - 350 : height - 210;
  ctx.strokeStyle = palette.rule;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerLeft, statsY - 46);
  ctx.lineTo(innerRight, statsY - 46);
  ctx.moveTo(innerLeft, statsY + 72);
  ctx.lineTo(innerRight, statsY + 72);
  ctx.stroke();

  const cols = opts.stats.length;
  if (cols > 0) {
    const colWidth = (innerRight - innerLeft) / cols;
    opts.stats.forEach((stat, idx) => {
      const x = innerLeft + colWidth * idx + colWidth / 2;
      ctx.fillStyle = palette.ink;
      ctx.textAlign = 'center';
      ctx.font = isStory
        ? '600 44px "IBM Plex Mono", ui-monospace, monospace'
        : '600 32px "IBM Plex Mono", ui-monospace, monospace';
      ctx.fillText(stat.value, x, statsY);

      ctx.fillStyle = palette.inkMuted;
      ctx.font = isStory
        ? '500 18px "IBM Plex Mono", ui-monospace, monospace'
        : '500 14px "IBM Plex Mono", ui-monospace, monospace';
      drawTrackedText(ctx, stat.label.toUpperCase(), x, statsY + 40, 2);

      if (idx < cols - 1) {
        ctx.strokeStyle = palette.rule;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(innerLeft + colWidth * (idx + 1), statsY - 22);
        ctx.lineTo(innerLeft + colWidth * (idx + 1), statsY + 46);
        ctx.stroke();
      }
    });
  }

  // Footer colophon.
  const footerY = isStory ? height - margin - 86 : height - margin - 52;
  ctx.fillStyle = palette.inkMuted;
  ctx.font = isStory
    ? '500 20px "IBM Plex Mono", ui-monospace, monospace'
    : '500 16px "IBM Plex Mono", ui-monospace, monospace';
  const siteMark =
    opts.footnote ||
    (window.location.hostname && window.location.hostname !== 'localhost'
      ? window.location.hostname
      : 'squareword daily edition');
  drawTrackedText(ctx, siteMark.toUpperCase(), centerX, footerY, 2.5);

  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export async function shareOrDownloadCertificate(
  canvas: HTMLCanvasElement,
  filename: string,
  shareText: string,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await canvasToBlob(canvas);
  if (!blob) return 'downloaded';

  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
  };

  if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title: 'SquareWord — Reader’s Proof',
        text: shareText,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to PNG download.
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
