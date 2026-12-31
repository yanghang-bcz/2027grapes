import QRCode from 'qrcode';
import {
  DEFAULT_WISHES,
  MONTH_NUMBERS,
  TOTAL_GRAPES,
  sanitizeNickname,
  sanitizeWish,
} from '../constants/wishes';
import { formatDateTimeForOffset } from './timeSync';

export type PosterMode = 'official' | 'rehearsal' | 'catchup';

export interface PosterOptions {
  wishes: readonly string[];
  nickname: string;
  completedAtMs: number;
  offsetMinutes: number;
  timezoneLabel: string;
  mode: PosterMode;
  shareUrl: string;
}

const POSTER_W = 1080;
const POSTER_H = 1920;

const FONT_GOLI = '"Goli", -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
const FONT_MIXED =
  '"Goli", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif';

export function fitTextWithEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = Array.from(text);
  const ellipsis = '…';
  while (chars.length > 1) {
    chars.pop();
    const candidate = `${chars.join('')}${ellipsis}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      return candidate;
    }
  }
  return ellipsis;
}

function drawMonochromeBell(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.arc(0, -24, 4.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -19.5);
  ctx.bezierCurveTo(-15, -19, -17, -3, -20.5, 12);
  ctx.quadraticCurveTo(-22, 17, -26, 19);
  ctx.lineTo(26, 19);
  ctx.quadraticCurveTo(22, 17, 20.5, 12);
  ctx.bezierCurveTo(17, -3, 15, -19, 0, -19.5);
  ctx.stroke();

  ctx.beginPath();
  ctx.fillStyle = '#FFFFFF';
  ctx.arc(0, 26, 3.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawTwelveDotsRow(ctx: CanvasRenderingContext2D, leftX: number, rightX: number, y: number): void {
  const span = rightX - leftX;
  const step = span / (TOTAL_GRAPES - 1);

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(leftX, y);
  ctx.lineTo(rightX, y);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  for (let i = 0; i < TOTAL_GRAPES; i++) {
    const x = leftX + i * step;
    ctx.beginPath();
    ctx.arc(x, y, 7.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMonochromeQr(
  ctx: CanvasRenderingContext2D,
  url: string,
  x: number,
  y: number,
  size: number,
): void {
  const safeUrl = url && /^https?:\/\//i.test(url) ? url : 'https://luckygrapes.2027';
  const qr = QRCode.create(safeUrl, { errorCorrectionLevel: 'M' });
  const modules = qr.modules;
  const count = modules.size;
  const pad = 12;
  const innerSize = size - pad * 2;
  const cell = innerSize / count;

  ctx.save();
  ctx.fillStyle = '#0A0A0A';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (modules.get(row, col)) {
        const rx = x + pad + col * cell;
        const ry = y + pad + row * cell;
        ctx.fillRect(rx, ry, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
  ctx.restore();
}

export function generatePosterDataUrl(options: PosterOptions): string {
  const canvas = document.createElement('canvas');
  canvas.width = POSTER_W;
  canvas.height = POSTER_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize 2D canvas context for poster generation.');
  }

  const normalizedWishes = DEFAULT_WISHES.map((fallback, idx) =>
    sanitizeWish(options.wishes[idx] ?? fallback, fallback),
  );
  const nickname = sanitizeNickname(options.nickname);

  // 1. Pure OLED black canvas
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  // 2. Swiss architectural outer hairline
  const padX = 84;
  const padY = 84;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(48, 48, POSTER_W - 96, POSTER_H - 96);

  // 3. Top Meta Bar
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.font = `500 22px ${FONT_GOLI}`;
  const modeTag =
    options.mode === 'rehearsal'
      ? `PREVIEW · ${options.timezoneLabel}`
      : options.mode === 'catchup'
        ? `ENCORE · ${options.timezoneLabel}`
        : options.timezoneLabel;
  ctx.fillText(modeTag, padX, padY + 34);

  drawMonochromeBell(ctx, POSTER_W - padX - 24, padY + 32);

  // 4. Monumental Goli 2027
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `600 212px ${FONT_GOLI}`;
  ctx.fillText('2027', padX - 8, 372);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `500 32px ${FONT_GOLI}`;
  ctx.fillText('TWELVE GRAPES', padX, 442);

  const formattedTs = formatDateTimeForOffset(options.completedAtMs, options.offsetMinutes, 'dot');
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.font = `400 24px ${FONT_GOLI}`;
  ctx.fillText(formattedTs, padX, 494);

  if (nickname) {
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.font = `500 26px ${FONT_MIXED}`;
    ctx.fillText(nickname, POSTER_W - padX, 494);
  }

  // 5. Twelve precision monochrome dots
  drawTwelveDotsRow(ctx, padX + 8, POSTER_W - padX - 8, 594);

  // 6. 12-Month Swiss Monochrome Grid (2 columns x 6 rows)
  const gridTop = 678;
  const colLeftX = padX;
  const colRightX = POSTER_W / 2 + 24;
  const colWidth = POSTER_W / 2 - padX - 36;
  const rowHeight = 144;

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(padX, gridTop - 22);
  ctx.lineTo(POSTER_W - padX, gridTop - 22);
  ctx.stroke();

  for (let i = 0; i < TOTAL_GRAPES; i++) {
    const col = i < 6 ? 0 : 1;
    const row = i % 6;
    const x = col === 0 ? colLeftX : colRightX;
    const y = gridTop + row * rowHeight;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.font = `500 26px ${FONT_GOLI}`;
    ctx.fillText(MONTH_NUMBERS[i], x, y + 54);

    const wishText = normalizedWishes[i];
    const charLen = Array.from(wishText).length;
    const fontSize = charLen <= 4 ? 40 : charLen <= 9 ? 34 : 26;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `400 ${fontSize}px ${FONT_MIXED}`;
    const fitted = fitTextWithEllipsis(ctx, wishText, colWidth - 72);
    ctx.fillText(fitted, x + 68, y + 53);

    if (row < 5) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y + rowHeight - 10);
      ctx.lineTo(x + colWidth, y + rowHeight - 10);
      ctx.stroke();
    }
  }

  // Bottom hairline
  const footerTop = gridTop + rowHeight * 6 + 26;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(padX, footerTop);
  ctx.lineTo(POSTER_W - padX, footerTop);
  ctx.stroke();

  // 7. Swiss Minimalist Footer + Crisp White-on-Black QR Code
  const qrSize = 156;
  const qrX = POSTER_W - padX - qrSize;
  const qrY = footerTop + 56;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `600 32px ${FONT_GOLI}`;
  ctx.fillText('12 GRAPES · 2027', padX, qrY + 56);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.font = `400 22px ${FONT_GOLI}`;
  ctx.fillText(`12 CHIMES · ${options.timezoneLabel}`, padX, qrY + 102);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.font = `400 18px ${FONT_GOLI}`;
  ctx.fillText('SCAN FOR MIDNIGHT', padX, qrY + 142);

  drawMonochromeQr(ctx, options.shareUrl, qrX, qrY, qrSize);

  return canvas.toDataURL('image/png');
}
