import type { Day } from '@/domain/day-model';
import { DAY, dayMonth, weekdayShort } from '@/domain/dates';
import { BINDING, BODY_FONT, FELT, INK, LABEL, THREAD } from './palette';
import { dayRows, knit, type Hidden } from './stitches';

export interface Binding {
  /** First and last row, inclusive. */
  from: number;
  to: number;
  /** Labels to try, longest first. */
  labels: string[];
  /** Rows where a new week starts. */
  ticks: number[];
}

/** Everything needed to draw the blanket, except which row is open. */
export interface FabricSpec {
  /** Newest first. */
  rows: Day[];
  cols: number;
  rowsPerDay: number;
  rowPx: number;
  hidden: Hidden;
  /** Yarns the viewer hid. An open row shows diapers even where long ranges leave them out. */
  chosen: Hidden;
  width: number;
  clothWidth: number;
  height: number;
  /** Height of a closed row and of the open one. */
  base: number;
  open: number;
  /** Extra height of the rows next to the open one, nearest first. */
  tails: number[];
  tags: Array<[row: number, text: string]>;
  bindings: Binding[];
  big: boolean;
}

export interface Mark {
  from: number;
  to: number;
}

const DURATION = 380;
const DETAIL_POOL = 8;
/** iOS Safari refuses canvases above 16.7 million pixels. */
const MAX_AREA = 16e6;
const MAX_TEXTURE_HEIGHT = 4096;

interface Layout {
  heights: Float64Array;
  tops: Float64Array;
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

/**
 * The blanket: one row per day, where the open row and its neighbours are stretched and the total height never
 * changes. The cloth is knitted once into textures; opening a row only redraws the strip that moves.
 */
export class Fabric {
  /** Counters for tests: how often the cloth was knitted and frames were drawn. */
  readonly stats = { knits: 0, frames: 0 };

  private spec: FabricSpec | null = null;
  private clothKey = '';
  private sizeKey = '';
  private textures: HTMLCanvasElement[] = [];
  private textureDays = 1;
  private stitchHeight = 8;
  private details = new Map<number, HTMLCanvasElement>();
  private pixels = 1;
  /** How far each row is open, 0 to 1. */
  private weights: Record<number, number> = {};
  private target = -1;
  private mark: Mark | null = null;
  private frameId = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {}

  destroy() {
    cancelAnimationFrame(this.frameId);
    this.release();
  }

  /** Applies a new spec, knitting and resizing only if that part of it changed, and shows `row` open. */
  update(spec: FabricSpec, row: number, mark: Mark | null) {
    this.spec = spec;
    const clothKey = [spec.cols, spec.rowsPerDay, spec.rowPx, JSON.stringify(spec.hidden), JSON.stringify(spec.chosen), ...spec.rows.map((d) => d.signature)].join(';');
    if (clothKey !== this.clothKey) {
      this.clothKey = clothKey;
      this.knit(spec);
    }
    const cap = Math.sqrt(MAX_AREA / (spec.width * spec.height));
    this.pixels = Math.min(devicePixelRatio || 1, spec.big ? 2 : 3, cap);
    const sizeKey = [spec.width, spec.height, this.pixels].join();
    if (sizeKey !== this.sizeKey) {
      this.sizeKey = sizeKey;
      this.canvas.width = Math.round(spec.width * this.pixels);
      this.canvas.height = Math.round(spec.height * this.pixels);
    }
    cancelAnimationFrame(this.frameId);
    this.frameId = 0;
    this.target = row;
    this.mark = mark;
    this.weights = { [row]: 1 };
    this.draw();
  }

  /** Redraws everything without knitting, for example once fonts have loaded. */
  repaint() {
    if (this.spec) this.draw();
  }

  /** Opens another row, animated, or moves the outline within the open one. */
  open(row: number, mark: Mark | null) {
    if (!this.spec) return;
    this.mark = mark;
    if (row === this.target) {
      if (!this.frameId) this.draw(row, row);
      return;
    }
    const from = { ...this.weights };
    const moving = [...Object.keys(from).map(Number), row];
    const low = Math.min(...moving);
    const high = Math.max(...moving);
    this.target = row;
    cancelAnimationFrame(this.frameId);
    this.frameId = 0;
    if (calm()) {
      this.weights = { [row]: 1 };
      this.draw(low, high);
      return;
    }
    let started = 0;
    const step = (now: number) => {
      started ||= now - 8;
      const x = Math.min(1, (now - started) / DURATION);
      const e = ease(x);
      const weights: Record<number, number> = {};
      for (const key in from) if (Number(key) !== row && e < 1) weights[key] = from[key] * (1 - e);
      weights[row] = (from[row] ?? 0) + (1 - (from[row] ?? 0)) * e;
      this.weights = weights;
      this.frameId = x < 1 ? requestAnimationFrame(step) : 0;
      this.draw(low, high);
    };
    this.frameId = requestAnimationFrame(step);
  }

  /** The row and minute under a point, given in CSS pixels, once the current stretch has finished. */
  hit(x: number, y: number): { row: number; minute: number; tolerance: number } {
    const spec = this.spec!;
    const { tops } = this.layout(spec, { [this.target]: 1 });
    let row = 0;
    while (row < spec.rows.length - 1 && tops[row + 1] <= y) row++;
    return { row, minute: (x / spec.clothWidth) * DAY, tolerance: (9 / spec.clothWidth) * DAY };
  }

  private release() {
    for (const canvas of [...this.textures, ...this.details.values()]) canvas.width = canvas.height = 0;
    this.textures = [];
    this.details.clear();
  }

  private knit(spec: FabricSpec) {
    this.stats.knits++;
    this.release();
    this.stitchHeight = Math.max(8, Math.round(spec.rowPx * 3));
    this.textureDays = Math.max(1, Math.floor(MAX_TEXTURE_HEIGHT / (this.stitchHeight * spec.rowsPerDay)));
    for (let i = 0; i < spec.rows.length; i += this.textureDays) {
      const canvas = document.createElement('canvas');
      const grid = spec.rows.slice(i, i + this.textureDays).flatMap((d) => dayRows(d, spec.cols, spec.hidden, spec.rowsPerDay));
      knit(canvas, grid, spec.cols > 100 ? 14 : 16, this.stitchHeight);
      this.textures.push(canvas);
    }
  }

  private layout(spec: FabricSpec, weights: Record<number, number>): Layout {
    const n = spec.rows.length;
    const heights = new Float64Array(n).fill(spec.base);
    for (const key in weights) {
      const row = Number(key);
      const weight = weights[key];
      if (Math.abs(weight) < 0.001 || row >= n) continue;
      let missing = 0;
      spec.tails.forEach((extra, i) => {
        for (const j of [row - i - 1, row + i + 1]) {
          if (j >= 0 && j < n) heights[j] += extra * weight;
          else missing += extra;
        }
      });
      heights[row] += (spec.open - spec.base + missing) * weight;
    }
    const tops = new Float64Array(n + 1);
    for (let j = 0; j < n; j++) {
      heights[j] = Math.max(0.6, heights[j]);
      tops[j + 1] = tops[j] + heights[j];
    }
    return { heights, tops };
  }

  /** A closer knit of one row, for ranges whose rows are too thin to show detail. */
  private detail(spec: FabricSpec, row: number): HTMLCanvasElement {
    let canvas = this.details.get(row);
    if (canvas) {
      this.details.delete(row);
    } else {
      if (this.details.size >= DETAIL_POOL) {
        const [oldest, reused] = this.details.entries().next().value!;
        this.details.delete(oldest);
        canvas = reused;
      }
      canvas ??= document.createElement('canvas');
      const wide = spec.cols > 100;
      const hidden = { ...spec.hidden, wet: spec.chosen.wet, dirty: spec.chosen.dirty };
      knit(canvas, dayRows(spec.rows[row], spec.cols, hidden, wide ? 14 : 10), wide ? 14 : 16, wide ? 20 : 24);
    }
    this.details.set(row, canvas);
    return canvas;
  }

  /** Draws the rows from `low` to `high` and whatever they push aside, or everything. */
  private draw(low?: number, high?: number) {
    const spec = this.spec;
    const g = this.canvas.getContext('2d');
    if (!spec || !g) return;
    this.stats.frames++;
    const n = spec.rows.length;
    const { heights, tops } = this.layout(spec, this.weights);
    const cloth = spec.clothWidth;
    g.setTransform(this.pixels, 0, 0, this.pixels, 0, 0);
    g.globalAlpha = 1;

    const pad = spec.tails.length + 1 + Math.ceil(24 / spec.base);
    const start = low === undefined ? 0 : Math.max(0, low - pad);
    const stop = high === undefined ? n : Math.min(n, high + pad + 1);
    const clipTop = start ? Math.ceil(tops[start]) : 0;
    const clipBottom = stop < n ? Math.floor(tops[stop]) : spec.height;
    const first = Math.max(0, start - 1);
    const last = Math.min(n, stop + 1);

    g.save();
    g.beginPath();
    g.rect(0, clipTop, spec.width, clipBottom - clipTop);
    g.clip();
    g.fillStyle = FELT;
    g.fillRect(0, clipTop, spec.width, clipBottom - clipTop);
    this.drawCloth(g, spec, heights, tops, first, last);
    if (!spec.hidden.usual) this.drawUsual(g, spec, tops, first, last);
    this.drawOpenRow(g, spec, heights, tops);
    g.restore();
    this.drawBinding(g, spec, tops, cloth);
  }

  private drawCloth(g: CanvasRenderingContext2D, spec: FabricSpec, heights: Float64Array, tops: Float64Array, first: number, last: number) {
    const dayPx = spec.rowsPerDay * this.stitchHeight;
    const cloth = spec.clothWidth;
    for (let j = first; j < last; ) {
      const texture = this.textures[Math.floor(j / this.textureDays)];
      const offset = j % this.textureDays;
      const textureEnd = Math.min(last, j - offset + this.textureDays);
      let k = j;
      while (k < textureEnd && Math.abs(heights[k] - spec.base) < 0.01) k++;
      if (k > j) {
        // The extra 0.3 px hides hairlines where neighbouring images meet at fractional positions.
        g.drawImage(texture, 0, offset * dayPx, texture.width, (k - j) * dayPx, 0, tops[j], cloth, tops[k] - tops[j] + 0.3);
        j = k;
        continue;
      }
      g.drawImage(texture, 0, offset * dayPx, texture.width, dayPx, 0, tops[j], cloth, heights[j] + 0.3);
      const shown = spec.rowsPerDay >= 5 ? 0 : Math.min(1, Math.max(0, ((this.weights[j] ?? 0) - 0.12) / 0.6));
      if (shown > 0) {
        g.globalAlpha = shown;
        // In a thin texture the row below pokes into this one, which shows wherever nothing is knitted yet.
        const known = (spec.rows[j].knownUntil / DAY) * cloth;
        if (known < cloth) g.fillRect(known, tops[j], cloth - known, heights[j]);
        g.drawImage(this.detail(spec, j), 0, tops[j], cloth, heights[j] + 0.3);
        g.globalAlpha = 1;
      }
      j++;
    }
  }

  /** Two threads for the usual wake-up and bedtime of each day. */
  private drawUsual(g: CanvasRenderingContext2D, spec: FabricSpec, tops: Float64Array, first: number, last: number) {
    const n = spec.rows.length;
    g.lineJoin = 'round';
    for (const key of ['usualUp', 'usualBed'] as const) {
      const trace = () => {
        g.beginPath();
        let before = NaN;
        for (let i = first; i < last; i++) {
          // A usual bedtime past midnight wraps to the start of the row, and the thread breaks there.
          const x = ((spec.rows[i][key] % DAY) / DAY) * spec.clothWidth;
          const jump = Math.abs(x - before) > spec.clothWidth / 2;
          const go = (y: number) => (i === first || jump ? g.moveTo(x, y) : g.lineTo(x, y));
          before = x;
          if (spec.base < 10) {
            if (i === 0) g.moveTo(x, 0);
            if (i === 0) g.lineTo(x, (tops[0] + tops[1]) / 2);
            else go((tops[i] + tops[i + 1]) / 2);
            if (i === n - 1) g.lineTo(x, spec.height);
          } else {
            go(tops[i]);
            g.lineTo(x, tops[i + 1]);
          }
        }
        g.stroke();
      };
      g.setLineDash([6, 4]);
      g.lineDashOffset = -tops[first];
      g.strokeStyle = '#0E3B32';
      g.lineWidth = 3.8;
      trace();
      g.strokeStyle = '#A9F0D1';
      g.lineWidth = 1.7;
      trace();
    }
    g.setLineDash([]);
    g.lineDashOffset = 0;
  }

  private drawOpenRow(g: CanvasRenderingContext2D, spec: FabricSpec, heights: Float64Array, tops: Float64Array) {
    const open = this.target;
    if (open < 0 || open >= spec.rows.length) return;
    const weight = Math.min(1, this.weights[open] ?? 0);
    const top = tops[open];
    const height = heights[open];
    const everyRow = spec.base >= 19 && spec.tags.length === spec.rows.length;
    const tagTop = top + (height - 19) / 2;

    for (const [row, text] of spec.tags) {
      const y = spec.base >= 19 ? tops[row] + (heights[row] - 19) / 2 : tops[row];
      if (y + 19 > spec.height) continue;
      if (!everyRow) {
        if (row === open) continue;
        // Make room for the open day's own tag.
        if (Math.abs(y - tagTop) < 24) g.globalAlpha = Math.max(0, 1 - weight * 1.6);
      }
      if (g.globalAlpha > 0) this.drawTag(g, text, y);
      g.globalAlpha = 1;
    }
    if (!everyRow) {
      g.globalAlpha = Math.max(0, (weight - 0.4) / 0.6);
      const { num } = spec.rows[open];
      if (g.globalAlpha > 0) this.drawTag(g, `${weekdayShort(num)} ${dayMonth(num)}`, tagTop);
      g.globalAlpha = 1;
    }
    if (this.mark && weight > 0.3) {
      const left = Math.max(2, (this.mark.from / DAY) * spec.clothWidth - 3);
      const right = Math.min(spec.clothWidth - 2, Math.max((this.mark.to / DAY) * spec.clothWidth + 3, left + 11));
      g.globalAlpha = (weight - 0.3) / 0.7;
      g.strokeStyle = '#FFF';
      g.lineWidth = 2.6;
      g.lineJoin = 'round';
      g.strokeRect(left, top + 4, right - left, height - 8);
      g.globalAlpha = 1;
    }
  }

  /** A sewn-on label with two cross stitches. */
  private drawTag(g: CanvasRenderingContext2D, text: string, y: number) {
    g.font = `600 13px ${BODY_FONT}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    const width = g.measureText(text).width + 18;
    g.fillStyle = 'rgba(10,20,50,.28)';
    g.fillRect(0, y + 1.5, width + 1, 19);
    g.fillStyle = LABEL;
    g.fillRect(0, y, width, 19);
    g.strokeStyle = THREAD;
    g.lineWidth = 1.5;
    g.beginPath();
    for (const q of [4, 12]) {
      g.moveTo(3, y + q);
      g.lineTo(6, y + q + 3);
      g.moveTo(6, y + q);
      g.lineTo(3, y + q + 3);
    }
    g.stroke();
    g.fillStyle = INK;
    g.fillText(text, 11, y + 10);
  }

  /** The edge of the blanket, in alternating blocks for the baby's age. */
  private drawBinding(g: CanvasRenderingContext2D, spec: FabricSpec, tops: Float64Array, left: number) {
    const width = spec.width - left;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    spec.bindings.forEach((block, i) => {
      const top = tops[block.from];
      const height = tops[block.to + 1] - top;
      g.fillStyle = i % 2 ? '#F3B9A8' : '#F9D8CB';
      g.fillRect(left, top, width, height);
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.fillRect(left + width * 0.62, top, width * 0.16, height);
      g.strokeStyle = BINDING;
      g.lineWidth = 1;
      for (const tick of block.ticks) {
        g.beginPath();
        g.moveTo(left + width - 7, tops[tick]);
        g.lineTo(left + width, tops[tick]);
        g.stroke();
      }
      g.font = `600 13px ${BODY_FONT}`;
      const label = block.labels.find((text) => g.measureText(text).width < height - 6);
      if (!label) return;
      g.save();
      g.translate(left + width / 2 - (block.ticks.length ? 2 : 0), top + height / 2);
      g.rotate(-Math.PI / 2);
      g.fillStyle = INK;
      g.fillText(label, 0, 1);
      g.restore();
    });
    g.strokeStyle = BINDING;
    g.lineWidth = 1.4;
    g.setLineDash([5, 4]);
    g.beginPath();
    g.moveTo(left + 3, 0);
    g.lineTo(left + 3, spec.height);
    g.stroke();
    g.setLineDash([]);
  }
}
