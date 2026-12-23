import { BAND, BAND_EDGE, BODY_FONT, COLOR, GRID, INK, SHADE, type Fill } from './palette';

type Value = number | null | undefined;

export interface BarSeries<T> {
  fill: Fill;
  value: (item: T) => Value;
}

export interface LineSeries<T> {
  color: string;
  value: (item: T) => Value;
  /** Dots without a line. */
  dotsOnly?: boolean;
  thin?: boolean;
  dash?: boolean;
  /** Never smooth, even over long ranges. */
  raw?: boolean;
  /** Draw across missing values. */
  join?: boolean;
  /** Always mark each value. */
  points?: boolean;
}

/** What a chart draws. It never includes the selected day: the pin is a separate overlay. */
export interface ChartSpec<T = unknown> {
  items: T[];
  height: number;
  min?: number;
  max: number;
  ticks: number[];
  format: (value: number) => string;
  /** Labels as [item index, text]. */
  xLabels: Array<[number, string]>;
  /** Labels sit on item edges, not centres. */
  xEdges?: boolean;
  /** Larger values lower down. */
  flip?: boolean;
  band?: (item: T) => [number, number] | null;
  bars?: BarSeries<T>[];
  barLabel?: (item: T) => string;
  /** One bar per item between two values. */
  span?: (item: T) => [number, number] | null;
  lines?: LineSeries<T>[];
  /** A small strip of counts along the bottom. */
  strip?: { fill: Fill; value: (item: T) => Value; max: number };
}

export const CHART_PAD = { left: 8, right: 42, top: 12, bottom: 22 };
const STRIP = 34;
/** Tiles are drawn at three pixels per CSS pixel and scaled to match any screen. */
const TILE_SCALE = 3;

const tiles = new Map<Fill, HTMLCanvasElement>();

function tile(fill: Fill): HTMLCanvasElement {
  let canvas = tiles.get(fill);
  if (canvas) return canvas;
  const parts = fill === 'both' ? (['wet', 'dirty'] as const) : [fill];
  canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 14 * parts.length;
  const g = canvas.getContext('2d')!;
  g.lineCap = 'round';
  g.lineWidth = 6.6;
  parts.forEach((part, i) => {
    const y = i * 14;
    g.fillStyle = SHADE[part];
    g.fillRect(0, y, 16, 14);
    g.strokeStyle = COLOR[part];
    g.globalAlpha = part === 'ground' ? 0.8 : 0.94;
    g.beginPath();
    g.moveTo(3.2, y + 1);
    g.lineTo(7, y + 12);
    g.moveTo(12.8, y + 1);
    g.lineTo(9, y + 12);
    g.stroke();
    g.globalAlpha = 1;
  });
  tiles.set(fill, canvas);
  return canvas;
}

const average = (values: Array<number | null>) => {
  const known = values.filter((v): v is number => v !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
};

/** Draws a chart on knitted ground. */
export function drawChart<T>(canvas: HTMLCanvasElement, width: number, spec: ChartSpec<T>) {
  const g = canvas.getContext('2d');
  if (!g || width <= 0) return;
  const { items, height } = spec;
  const n = items.length;
  // Bars thinner than a pixel would wash out, so long ranges are drawn large and scaled down.
  const pixels = n > 100 ? 3 : Math.min(devicePixelRatio || 1, 3);
  canvas.width = Math.round(width * pixels);
  canvas.height = Math.round(height * pixels);
  g.scale(pixels, pixels);

  const pattern = (fill: Fill) => {
    const p = g.createPattern(tile(fill), 'repeat')!;
    p.setTransform(new DOMMatrix().scale(1 / TILE_SCALE));
    return p;
  };
  g.fillStyle = pattern('ground');
  g.fillRect(0, 0, width, height);
  if (!n) return;

  const stripHeight = spec.strip ? STRIP : 0;
  const left = CHART_PAD.left;
  const right = width - CHART_PAD.right;
  const top = CHART_PAD.top + (n <= 7 && spec.barLabel ? 12 : 0);
  const bottom = height - CHART_PAD.bottom - (stripHeight ? stripHeight + 12 : 0);
  const low = spec.min ?? 0;
  const high = spec.max > low ? spec.max : low + 1;
  const scale = (v: number) => (Math.max(low, Math.min(high, v)) - low) / (high - low);
  const Y = (v: number) => (spec.flip ? top + scale(v) * (bottom - top) : bottom - scale(v) * (bottom - top));
  const step = (right - left) / n;
  const X = (i: number) => left + (i + 0.5) * step;
  const barWidth = step > 8 ? Math.min(Math.max(46, step * 0.4), step * 0.74) : step > 3 ? step * 0.82 : step * 0.96;

  g.font = `600 12px ${BODY_FONT}`;
  g.textBaseline = 'middle';

  const bands = spec.band ? items.map(spec.band) : [];
  g.fillStyle = BAND;
  bands.forEach((b, i) => b && g.fillRect(left + i * step, Y(b[1]), step + 0.4, Y(b[0]) - Y(b[1])));

  for (const tick of spec.ticks) {
    g.strokeStyle = GRID;
    g.lineWidth = 1;
    g.setLineDash([4, 4]);
    g.beginPath();
    g.moveTo(left, Y(tick));
    g.lineTo(right, Y(tick));
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = INK;
    g.textAlign = 'left';
    g.fillText(spec.format(tick), right + 5, Y(tick));
  }

  const bar = (fill: Fill, x: number, y1: number, y2: number, w: number) => {
    const h = Math.abs(y2 - y1);
    if (h < 0.3) return;
    g.fillStyle = w >= 3 || fill === 'both' ? pattern(fill) : COLOR[fill];
    g.fillRect(x, Math.min(y1, y2), w, h);
  };

  const labels: Array<[string, number, number]> = [];
  if (spec.bars) {
    items.forEach((item, i) => {
      let value = Math.max(0, low);
      let any = false;
      for (const series of spec.bars!) {
        const v = series.value(item);
        if (v === null || v === undefined) continue;
        any = true;
        bar(series.fill, X(i) - barWidth / 2, Y(value), Y(value + v), barWidth);
        value += v;
      }
      if (any && spec.barLabel && n <= 7) labels.push([spec.barLabel(item), X(i), Y(value) - 9]);
    });
  }
  if (spec.span) {
    items.forEach((item, i) => {
      const s = spec.span!(item);
      if (s) bar('night', X(i) - barWidth / 2, Y(s[0]), Y(s[1]), barWidth);
    });
  }
  if (spec.band) {
    for (const edge of [0, 1]) {
      g.strokeStyle = BAND_EDGE;
      g.lineWidth = 1.3;
      g.setLineDash([5, 3]);
      g.beginPath();
      let drawing = false;
      bands.forEach((b, i) => {
        if (!b) {
          drawing = false;
          return;
        }
        const y = Y(b[edge]);
        if (drawing) g.lineTo(left + i * step, y);
        else g.moveTo(left + i * step, y);
        g.lineTo(left + (i + 1) * step, y);
        drawing = true;
      });
      g.stroke();
      g.setLineDash([]);
    }
  }

  const dot = (i: number, v: number) => {
    g.beginPath();
    g.arc(X(i), Y(v), n <= 14 ? 4.5 : 3, 0, 7);
  };
  for (const line of spec.lines ?? []) {
    const values = items.map((item) => line.value(item) ?? null);
    const dense = n > 31 && !line.raw;
    if (dense) {
      g.fillStyle = line.color;
      g.globalAlpha = 0.5;
      values.forEach((v, i) => v !== null && g.fillRect(X(i) - 0.8, Y(v) - 0.8, 1.6, 1.6));
      g.globalAlpha = 1;
    }
    if (line.dotsOnly) {
      if (dense) continue;
      values.forEach((v, i) => {
        if (v === null) return;
        dot(i, v);
        g.fillStyle = '#FFF';
        g.fill();
        g.strokeStyle = line.color;
        g.lineWidth = 2;
        g.stroke();
      });
      continue;
    }
    // Long ranges: faint dots per day under a seven-day average.
    const smooth = dense ? values.map((v, i) => (v === null ? null : average(values.slice(Math.max(0, i - 3), i + 4)))) : values;
    const trace = () => {
      g.beginPath();
      let drawing = false;
      smooth.forEach((v, i) => {
        if (v === null) {
          if (!line.join) drawing = false;
          return;
        }
        if (drawing) g.lineTo(X(i), Y(v));
        else g.moveTo(X(i), Y(v));
        drawing = true;
      });
      g.stroke();
    };
    g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = line.color;
    g.lineWidth = line.thin ? 1.6 : 3.4;
    if (line.dash) g.setLineDash([6, 5]);
    trace();
    g.setLineDash([]);
    if (line.thin) continue;
    g.strokeStyle = '#FFF';
    g.globalAlpha = 0.38;
    g.lineWidth = 1.2;
    g.setLineDash([2, 4]);
    trace();
    g.setLineDash([]);
    g.globalAlpha = 1;
    if (line.points || (!dense && n <= 31)) {
      g.fillStyle = line.color;
      smooth.forEach((v, i) => {
        if (v === null) return;
        dot(i, v);
        g.fill();
      });
    }
  }

  if (spec.strip) {
    const base = height - CHART_PAD.bottom;
    const { value, fill } = spec.strip;
    const max = Math.max(1, spec.strip.max);
    items.forEach((item, i) => {
      const v = value(item);
      if (v === null || v === undefined) return;
      const h = (v / max) * stripHeight;
      bar(fill, X(i) - barWidth / 2, base, base - h, barWidth);
      if (n <= 7 && h > 13) {
        g.fillStyle = '#FFF';
        g.textAlign = 'center';
        g.fillText(String(v), X(i), base - h / 2 + 0.5);
      }
    });
    g.fillStyle = INK;
    g.textAlign = 'left';
    g.strokeStyle = GRID;
    g.setLineDash([4, 4]);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(left, base - stripHeight);
    g.lineTo(right, base - stripHeight);
    g.stroke();
    g.setLineDash([]);
    g.fillText(`${max}×`, right + 5, base - stripHeight);
  }

  g.textAlign = 'center';
  g.lineJoin = 'round';
  for (const [text, x, y] of labels) {
    g.strokeStyle = COLOR.ground;
    g.lineWidth = 4;
    g.strokeText(text, x, y);
    g.fillStyle = INK;
    g.fillText(text, x, y);
  }

  // Skip labels evenly, counting from the newest, so they never touch.
  g.fillStyle = INK;
  const xs = spec.xLabels;
  const widest = Math.max(0, ...xs.map(([, text]) => g.measureText(text).width)) + 8;
  const spacing = xs.length > 2 ? ((xs[xs.length - 1][0] - xs[0][0]) / (xs.length - 1)) * step : Infinity;
  const every = Math.max(1, Math.ceil(widest / spacing));
  let edge = -Infinity;
  xs.filter((_, i) => (xs.length - 1 - i) % every === 0).forEach(([i, text]) => {
    const half = g.measureText(text).width / 2;
    const x = Math.max(left + half - 2, Math.min(width - half - 4, spec.xEdges ? left + i * step : X(i)));
    if (x - half < edge + 6) return;
    g.fillText(text, x, height - 10);
    edge = x + half;
  });
}
