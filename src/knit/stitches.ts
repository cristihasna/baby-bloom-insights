import type { Day } from '@/domain/day-model';
import { DAY } from '@/domain/dates';
import { COLOR, SHADE, type Yarn } from './palette';

/** One cell of cloth. null is not knitted yet: nothing is known about that time. */
export type Stitch = Yarn | null;
export type Hidden = Partial<Record<Yarn | 'usual', boolean>>;

/** One row of stitches for a day: sleep, feeds and time awake. */
export function dayRow(day: Day, cols: number, hidden: Hidden): Stitch[] {
  const size = DAY / cols;
  const row: Stitch[] = Array.from({ length: cols }, (_, c) => (day.status !== 'empty' && c * size < day.knownUntil ? 'awake' : null));
  const put = (spans: Array<{ from: number; to: number }>, yarn: Yarn) => {
    if (hidden[yarn]) return;
    for (const { from, to } of spans) {
      const start = Math.min(cols - 1, Math.round(from / size));
      const end = Math.max(start + 1, Math.round(to / size));
      for (let c = start; c < Math.min(cols, end); c++) row[c] = yarn;
    }
  };
  put(day.nights, 'night');
  put(day.naps, 'nap');
  put(day.feeds, 'feed');
  return row;
}

/** All rows for a day. Tall days get diaper dots and note stars, thin ones single stitches. */
export function dayRows(day: Day, cols: number, hidden: Hidden, rowsPerDay: number): Stitch[][] {
  const base = dayRow(day, cols, hidden);
  const rows = Array.from({ length: rowsPerDay }, () => base.slice());
  const size = DAY / cols;
  const tall = rowsPerDay >= 5;
  const put = (minute: number, yarn: Yarn, from: number, to: number) => {
    if (hidden[yarn]) return;
    const c = Math.min(cols - 1, Math.floor(minute / size));
    for (let y = Math.max(0, from); y < Math.min(rowsPerDay, to); y++) rows[y][c] = yarn;
  };
  for (const { at, wet, dirty } of day.diapers) {
    const both = wet && dirty;
    if (wet) {
      if (tall) put(at, 'wet', rowsPerDay - 4, rowsPerDay - 2);
      else put(at, 'wet', 0, 1);
    }
    if (dirty) {
      const shift = both ? 1 : -1;
      if (tall) put(at, 'dirty', rowsPerDay - 3 + shift, rowsPerDay - 1);
      else put(at + (both ? size : 0), 'dirty', rowsPerDay - 1, rowsPerDay);
    }
  }
  if (!hidden.note) {
    for (const { at } of day.notes) {
      const c = Math.floor(at / size);
      const star = tall ? [[0, 0], [1, -1], [1, 0], [1, 1], [2, 0]] : [[0, 0]];
      for (const [y, dx] of star) rows[y][Math.max(0, Math.min(cols - 1, c + dx))] = 'note';
    }
  }
  return rows;
}

const PHASES = 5;
const MARGIN = 4;
const strips = new Map<string, HTMLCanvasElement>();

/**
 * A row of stitches in one colour, long enough for any run. Each stitch is one of five slightly different
 * shades, chosen by (2x + 3y) mod 5, so the strip is shifted by 4y mod 5 to give row y its pattern.
 */
function strip(yarn: Yarn, cols: number, cw: number, ch: number): HTMLCanvasElement {
  const key = `${yarn}/${cols}/${cw}/${ch}`;
  let canvas = strips.get(key);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = (cols + PHASES) * cw;
  canvas.height = ch + 2 * MARGIN;
  const g = canvas.getContext('2d')!;
  g.lineCap = 'round';
  g.lineWidth = Math.min(cw * 0.42, ch * 0.8);
  g.strokeStyle = COLOR[yarn];
  for (let phase = 0; phase < PHASES; phase++) {
    g.globalAlpha = 0.86 + ((phase * 7) % PHASES) * 0.035;
    g.beginPath();
    for (let x = phase; x < cols + PHASES; x += PHASES) {
      const left = x * cw;
      g.moveTo(left + cw * 0.2, MARGIN + ch * 0.05);
      g.lineTo(left + cw * 0.44, MARGIN + ch * 0.85);
      g.moveTo(left + cw * 0.8, MARGIN + ch * 0.05);
      g.lineTo(left + cw * 0.56, MARGIN + ch * 0.85);
    }
    g.stroke();
  }
  strips.set(key, canvas);
  return canvas;
}

function eachRun(row: Stitch[], visit: (yarn: Yarn, from: number, to: number) => void) {
  for (let x = 0; x < row.length; ) {
    const yarn = row[x];
    let end = x + 1;
    while (end < row.length && row[end] === yarn) end++;
    if (yarn) visit(yarn, x, end);
    x = end;
  }
}

/**
 * Knits a grid onto a canvas. Rows are drawn top to bottom from ready-made strips, one image per run of a
 * colour, so each row overlaps the one above it like real stitches do.
 */
export function knit(canvas: HTMLCanvasElement, grid: Stitch[][], cw: number, ch: number) {
  const cols = grid[0].length;
  canvas.width = cols * cw;
  canvas.height = grid.length * ch;
  const g = canvas.getContext('2d')!;
  grid.forEach((row, y) =>
    eachRun(row, (yarn, from, to) => {
      g.fillStyle = SHADE[yarn];
      g.fillRect(from * cw, y * ch, (to - from) * cw, ch);
    }),
  );
  grid.forEach((row, y) =>
    eachRun(row, (yarn, from, to) => {
      const source = (from + ((4 * y) % PHASES)) * cw;
      const width = (to - from) * cw;
      g.drawImage(strip(yarn, cols, cw, ch), source, 0, width, ch + 2 * MARGIN, from * cw, y * ch - MARGIN, width, ch + 2 * MARGIN);
    }),
  );
}
