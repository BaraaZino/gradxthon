import { arabicList, type CardTile, type GuestCardContent } from './guests';

/** Drawn at half size and scaled up, so the layout reads in the same units as the design: 540 × 675 becomes 1080 × 1350. */
const W = 540;
const H = 675;
const SCALE = 2;
export const CARD_SIZE = { width: W * SCALE, height: H * SCALE };

/** The palette in globals.css. A canvas can't read CSS colours, so they are repeated here. */
const C = {
  turquoise: '#115f66',
  green: '#009767',
  beige: '#ece0c7',
  yellow: '#f0ba4f',
  blue: '#71b8d4',
  /** --deep: Turquoise mixed 60% with black. */
  deep: '#0a393d',
  white: '#ffffff',
};

const PAD = 30;
const RIGHT = W - PAD;

interface Run {
  text: string;
  font: string;
  color: string;
}

interface Fonts {
  display: string;
  body: string;
}

function fontsOfPage(): Fonts {
  const style = getComputedStyle(document.documentElement);
  return {
    display: style.getPropertyValue('--font-display').trim() || 'sans-serif',
    body: style.getPropertyValue('--font-body').trim() || 'sans-serif',
  };
}

/** The page's fonts load their Arabic letters only once something uses them, so the card asks for every weight it draws with first. */
async function loadFonts({ display, body }: Fonts) {
  const sample = 'حفل تخرّج 57';
  const specs = [`700 20px ${display}`, `600 20px ${display}`, `400 20px ${body}`, `500 20px ${body}`, `600 20px ${body}`];
  await Promise.all(specs.map((spec) => document.fonts.load(spec, sample).catch(() => [])));
}

/** Breaks runs of text into right-to-left lines no wider than `width`. Each line is a list of same-style pieces. */
function wrap(ctx: CanvasRenderingContext2D, runs: Run[], width: number) {
  const lines: { run: Run; text: string }[][] = [[]];
  let used = 0;
  for (const run of runs) {
    ctx.font = run.font;
    const space = ctx.measureText(' ').width;
    for (const word of run.text.split(' ').filter(Boolean)) {
      const size = ctx.measureText(word).width;
      const line = lines[lines.length - 1];
      const gap = line.length ? space : 0;
      if (line.length && used + gap + size > width) {
        lines.push([{ run, text: word }]);
        used = size;
        continue;
      }
      const last = line[line.length - 1];
      if (last?.run === run) last.text += ` ${word}`;
      else line.push({ run, text: word });
      used += gap + size;
    }
  }
  return lines;
}

/** Draws wrapped text from its right edge, top down. Returns the height it took. */
function drawText(ctx: CanvasRenderingContext2D, runs: Run[], right: number, top: number, width: number, lineHeight: number) {
  const lines = wrap(ctx, runs, width);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  lines.forEach((pieces, i) => {
    let x = right;
    for (const { run, text } of pieces) {
      ctx.font = run.font;
      ctx.fillStyle = run.color;
      ctx.fillText(text, x, top + lineHeight * (i + 0.5));
      x -= ctx.measureText(`${text} `).width;
    }
  });
  return lines.length * lineHeight;
}

const lineCount = (ctx: CanvasRenderingContext2D, run: Run, width: number) => wrap(ctx, [run], width).length;

/** Icons from the design, on a 20 × 20 grid. */
const ICONS: Record<CardTile['icon'], { d: string; fill?: boolean }[]> = {
  gate: [{ d: 'M3 18V8l7-5 7 5v10h-5v-6H8v6z', fill: true }],
  clock: [{ d: 'M2 10a8 8 0 1 0 16 0a8 8 0 1 0-16 0' }, { d: 'M10 5v5l3 2' }],
  bus: [
    { d: 'M4 5h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM2 10h16' },
    { d: 'M4.4 17a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0M12.4 17a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0', fill: true },
  ],
  camera: [{ d: 'M4 5h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM7 11a3 3 0 1 0 6 0a3 3 0 1 0-6 0M7 5l1.5-2h3L13 5' }],
  pin: [
    { d: 'M10 2a6 6 0 0 1 6 6c0 4.5-6 10-6 10S4 12.5 4 8a6 6 0 0 1 6-6z' },
    { d: 'M7.8 8a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0', fill: true },
  ],
  people: [
    { d: 'M4.4 6a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0M10.9 6a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0', fill: true },
    { d: 'M2.5 17c0-3.5 2-5.5 4.5-5.5S11.5 13.5 11.5 17M9 17c0-3.5 2-5.5 4.5-5.5S18 13.5 18 17' },
  ],
};

function drawIcon(ctx: CanvasRenderingContext2D, icon: CardTile['icon'], x: number, y: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const { d, fill } of ICONS[icon]) {
    const path = new Path2D(d);
    if (fill) ctx.fill(path);
    else ctx.stroke(path);
  }
  ctx.restore();
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

/** The FAST matrix from the brand guidelines (section 8): stripes on a 5° slant, in the header's corner. */
function drawMatrix(ctx: CanvasRenderingContext2D) {
  const green = [[30, 0, 7, 60], [44, 0, 7, 60], [58, 0, 14, 60], [79, 0, 16, 60], [102, 0, 7, 60], [60, 62, 7, 58], [74, 62, 16, 58], [97, 62, 16, 58], [120, 62, 7, 58], [134, 62, 7, 58], [40, 122, 16, 58], [63, 122, 7, 58], [77, 122, 7, 58], [91, 122, 16, 58]];
  const blue = [[116, 0, 5, 60], [128, 0, 5, 60], [148, 62, 5, 58], [160, 62, 5, 58], [114, 122, 5, 58], [126, 122, 5, 58], [138, 122, 5, 58]];
  ctx.save();
  ctx.translate(-10, -10);
  ctx.transform(1, 0, Math.tan((-5 * Math.PI) / 180), 1, 0, 0);
  ctx.fillStyle = C.green;
  for (const [x, y, w, h] of green) ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = C.blue;
  for (const [x, y, w, h] of blue) ctx.fillRect(x, y, w, h);
  ctx.restore();
}

const TILE_GAP = 8;
const TILE_WIDTH = (W - 2 * PAD - TILE_GAP) / 2;
const ICON_SPACE = 12 + 20 + 10;

/** The longest start of the list that fits on one line, ending with "and more" when some are left out. */
function fitList(ctx: CanvasRenderingContext2D, items: string[], run: Omit<Run, 'text'>, width: number) {
  for (let n = items.length; n > 1; n--) {
    const text = n < items.length ? `${arabicList(items.slice(0, n))}، وغيرها` : arabicList(items);
    if (lineCount(ctx, { ...run, text }, width) === 1) return text;
  }
  return items[0];
}

/** Draws the card for one guest onto a 1080 × 1350 canvas. */
export async function drawGuestCard(content: GuestCardContent) {
  const fonts = fontsOfPage();
  await loadFonts(fonts);
  const canvas = document.createElement('canvas');
  canvas.width = CARD_SIZE.width;
  canvas.height = CARD_SIZE.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  ctx.scale(SCALE, SCALE);
  const font = (weight: number, size: number, family: 'display' | 'body') => `${weight} ${size}px ${fonts[family]}`;

  ctx.fillStyle = C.white;
  ctx.fillRect(0, 0, W, H);

  // Header: the university, the ceremony and its date.
  ctx.fillStyle = C.turquoise;
  ctx.fillRect(0, 0, W, 178);
  drawMatrix(ctx);
  drawText(ctx, [{ text: content.university, font: font(500, 13, 'body'), color: C.beige }], RIGHT, 26, 300, 20);
  content.title.forEach((line, i) => drawText(ctx, [{ text: line, font: font(700, 34, 'display'), color: C.white }], RIGHT, 52 + i * 41, 300, 41));
  ctx.font = font(600, 16, 'body');
  ctx.fillStyle = C.yellow;
  ctx.textAlign = 'right';
  ctx.fillText(content.date, RIGHT, 158);
  const dateWidth = ctx.measureText(content.date).width;
  ctx.beginPath();
  ctx.arc(RIGHT - dateWidth - 12, 158, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillText(content.time, RIGHT - dateWidth - 24, 158);

  // To the guest, from the graduate, beside a bar in their college's colour.
  let y = 198;
  const textRight = RIGHT - 20;
  const messageTop = y;
  y += drawText(ctx, [{ text: content.to, font: font(700, 25, 'display'), color: C.turquoise }], textRight, y, 440, 33);
  y += drawText(ctx, [{ text: content.message, font: font(400, 15.5, 'body'), color: C.deep }], textRight, y + 2, 440, 25) + 2;
  y += drawText(
    ctx,
    [
      { text: content.from.name, font: font(600, 13, 'body'), color: C.deep },
      { text: `· ${content.from.rest}`, font: font(400, 13, 'body'), color: C.turquoise },
    ],
    textRight,
    y + 6,
    440,
    20,
  ) + 6;
  ctx.fillStyle = content.accent;
  box(ctx, RIGHT - 6, messageTop, 6, y - messageTop, 3);
  ctx.fill();

  // The six tiles, two to a row, right to left. Rows grow when a value or detail needs two lines.
  y += 14;
  const textWidth = TILE_WIDTH - ICON_SPACE - 12;
  for (let row = 0; row < content.tiles.length; row += 2) {
    const pair = content.tiles.slice(row, row + 2).map((tile) => {
      const valueRun = { text: tile.value, font: font(600, 15.5, 'display'), color: C.deep };
      const detailStyle = { font: font(400, 11.5, 'body'), color: C.deep };
      const detail = tile.items ? fitList(ctx, tile.items, detailStyle, textWidth) : tile.detail;
      const detailRun = { ...detailStyle, text: detail };
      const height = 9 + 18 + lineCount(ctx, valueRun, textWidth) * 21 + lineCount(ctx, detailRun, textWidth) * 17 + 10;
      return { tile, valueRun, detailRun, height };
    });
    const rowHeight = Math.max(...pair.map(({ height }) => height));
    pair.forEach(({ tile, valueRun, detailRun }, i) => {
      const right = RIGHT - i * (TILE_WIDTH + TILE_GAP);
      ctx.fillStyle = tile.highlight ? C.yellow : C.beige;
      box(ctx, right - TILE_WIDTH, y, TILE_WIDTH, rowHeight, 14);
      ctx.fill();
      drawIcon(ctx, tile.icon, right - 12 - 20, y + 12, tile.highlight ? C.deep : C.turquoise);
      const text = right - ICON_SPACE;
      let top = y + 9;
      top += drawText(ctx, [{ text: tile.label, font: font(600, 11.5, 'body'), color: tile.highlight ? C.deep : C.turquoise }], text, top, textWidth, 18);
      top += drawText(ctx, [valueRun], text, top, textWidth, 21);
      drawText(ctx, [detailRun], text, top, textWidth, 17);
    });
    y += rowHeight + TILE_GAP;
  }

  // What the guest must know, as the station card lists it: a heading, then numbered points.
  if (content.important.length) {
    y += 6;
    y += drawText(ctx, [{ text: 'معلومات مهمة', font: font(600, 11.5, 'body'), color: C.turquoise }], RIGHT, y, 300, 18) + 3;
    content.important.forEach((point, i) => {
      ctx.fillStyle = C.beige;
      ctx.beginPath();
      ctx.arc(RIGHT - 10, y + 10.5, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.green;
      ctx.font = font(700, 11, 'body');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), RIGHT - 10, y + 11);
      y += drawText(ctx, [{ text: point, font: font(500, 13, 'body'), color: C.deep }], RIGHT - 28, y, W - 2 * PAD - 28, 21) + 5;
    });
  }

  // The footer says plainly that the card is not a ticket.
  const footRuns: Run[] = [
    { text: content.footer.bold, font: font(600, 12, 'body'), color: C.turquoise },
    { text: content.footer.text, font: font(400, 12, 'body'), color: C.deep },
  ];
  const footTextWidth = W - 2 * PAD - 32;
  const footHeight = wrap(ctx, footRuns, footTextWidth).length * 18.6 + 22;
  ctx.fillStyle = C.beige;
  ctx.fillRect(0, H - footHeight, W, footHeight);
  const iconY = H - footHeight / 2;
  ctx.fillStyle = C.turquoise;
  ctx.beginPath();
  ctx.arc(RIGHT - 11, iconY, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.white;
  box(ctx, RIGHT - 12, iconY - 1.5, 2, 7, 1);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(RIGHT - 11, iconY - 4.4, 1.3, 0, Math.PI * 2);
  ctx.fill();
  drawText(ctx, footRuns, RIGHT - 32, H - footHeight + 11, footTextWidth, 18.6);

  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No image'))), 'image/png'));
}

/** Shares the image through the phone's share sheet when it takes files, or saves it. */
export async function shareImage(blob: Blob, fileName: string, title: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([blob], fileName, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    }
  }
  saveImage(blob, fileName);
  return 'saved';
}

export function saveImage(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Whether this browser can hand an image to the share sheet. */
export const canShareImages = () =>
  typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'card.png', { type: 'image/png' })] });
