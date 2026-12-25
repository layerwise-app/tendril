import type { BloomShape, LeafShape, StemHabit } from '~/config/tendril';
import { jitter, type Plant, type Stem } from './grow';
import type { Inks } from './palette';
import type { Pen } from './pen';

/**
 * Draws a plant standing at (x, y), at most `height` tall. Colors sit a hair
 * off their outlines, the way a 2-pass print does.
 */
export type DrawOptions = {
  x: number;
  y: number;
  height: number;
  inks: Inks;
  /** Radians at the tip, for the springy reaction. */
  sway?: number;
  /** Only the newest stem, or only the ones behind it, which no longer change. */
  only?: 'newest' | 'older';
};

type Point = { x: number; y: number; angle: number };

const UP = -Math.PI / 2;

/** How tall a plant stands for its length: quick at first, then slowly full. */
const reach = (length: number) => 1 - Math.exp(-(length + 0.95 * Math.min(1, length * 7)) / 6.8);

export function drawPlant(pen: Pen, plant: Plant, options: DrawOptions) {
  const { x, y, height, inks } = options;
  pen.lineCap = 'round';
  pen.lineJoin = 'round';
  if (plant.stems.length === 0) {
    drawSeed(pen, x, y, height, inks);
    return;
  }
  const { species } = plant;
  const tall = height * 0.83 * reach(plant.length);
  const unit = tall / plant.length;
  const line = Math.max(0.8, Math.min(2.2, height * 0.0042));
  const leafSize = Math.min(
    height * 0.142,
    Math.max(unit * 3.4, height * 0.085)
  );
  const count = plant.stems.length;
  const spread = Math.min(height * 0.085, (height * 0.3) / count);

  // Older stems stand behind the newest.
  for (let k = 0; k < count; k++) {
    if (options.only && (options.only === 'newest') !== (k === count - 1)) continue;
    const stem = plant.stems[k]!;
    const place = count === 1 ? 0 : k - (count - 1) / 2;
    // Alternate sides so the newest stem ends up near the middle.
    const slot = count === 1 ? 0 : (k % 2 ? 1 : -1) * Math.ceil((count - 1 - k) / 2);
    const lean = count === 1 ? 0 : slot * 0.055 + place * 0.008;
    drawStem(pen, stem, {
      x: x + slot * spread,
      y,
      unit,
      // Seedlings have big first leaves for their height.
      leafSize: leafSize * (1 + 0.95 * Math.exp(-stem.length * 0.9)) * (0.42 + 0.58 * Math.min(1, reach(stem.length) * 1.7)),
      line,
      lean,
      height,
      inks,
      sway: options.sway ?? 0,
      habit: species.stem,
      leaf: species.leaf,
      bloom: species.bloom
    });
  }
}

type StemOptions = {
  x: number;
  y: number;
  unit: number;
  leafSize: number;
  line: number;
  lean: number;
  height: number;
  inks: Inks;
  sway: number;
  habit: StemHabit;
  leaf: LeafShape;
  bloom: BloomShape;
};

function turn(habit: StemHabit, t: number, index: number, stem: Stem): number {
  const wobble = jitter(stem, index, 11);
  const way = stem.seed % 2 ? 1 : -1;
  switch (habit) {
    case 'upright':
      return wobble * 0.05;
    case 'reed':
      return wobble * 0.025;
    case 'arching':
      return way * (-0.12 + 1.5 * t * t) + wobble * 0.05;
    case 'zigzag':
      return (index % 2 ? 0.36 : -0.36) + wobble * 0.05;
    case 'twining':
      return 0.62 * Math.cos(index * 1.05);
    case 'candelabra':
      return wobble * 0.03;
    case 'leaning':
      return way * (0.3 - 0.36 * t) + wobble * 0.09;
    case 'nodding':
      return way * (t < 0.72 ? -0.1 : -0.1 + (t - 0.72) * 7.2) + wobble * 0.04;
  }
}

function drawStem(pen: Pen, stem: Stem, o: StemOptions) {
  const { leaves, length } = stem;
  const { inks, line } = o;
  const points: Point[] = [{ x: o.x, y: o.y, angle: UP }];
  let last = 0;
  // Young plants stand straight; the habit of the species shows as they grow.
  const grown = Math.min(1, length / 5);
  for (let i = 0; i < leaves.length; i++) {
    const t = length > 0 ? leaves[i]!.height / length : 0;
    const angle =
      UP +
      o.lean +
      turn(o.habit, t, i, stem) * grown +
      o.sway * (0.25 + 0.75 * t);
    const step = (leaves[i]!.height - last) * o.unit;
    const from = points[i]!;
    points.push({
      x: from.x + Math.cos(angle) * step,
      y: from.y + Math.sin(angle) * step,
      angle
    });
    last = leaves[i]!.height;
  }

  if (o.habit === 'twining' && length > 1.5) {
    // The cane it climbs.
    const top = points.reduce((min, point) => Math.min(min, point.y), o.y);
    pen.beginPath();
    pen.moveTo(o.x, o.y);
    pen.lineTo(o.x + (o.lean * (o.y - top)), top - o.leafSize * 0.35);
    pen.lineWidth = line * 0.8;
    pen.strokeStyle = inks.line;
    pen.stroke();
  }

  const thick = Math.max(line * 1.9, Math.min(o.leafSize * 0.13, o.height * 0.014));
  // An ink edge under a green core reads as an outlined stem, in 3 passes
  // that thin it toward the tip.
  const half = Math.max(2, Math.ceil(points.length * 0.55));
  const lower = Math.max(2, Math.ceil(points.length * 0.22));
  const sections: [Point[], number][] = [
    [points, 0.62],
    [points.slice(0, half), 0.86],
    [points.slice(0, lower), 1.12]
  ];
  for (const ink of [true, false])
    for (const [part, width] of points.length > 4 ? sections : sections.slice(0, 1)) {
      traceStem(pen, part);
      pen.lineWidth = thick * width + (ink ? line * 2 : 0);
      pen.strokeStyle = ink ? inks.line : inks.stem;
      pen.stroke();
    }

  // Leaves from the bottom up, then the flowers, so blooms stay in front.
  const size = leaves.length;
  for (let i = 0; i < size; i++) {
    const leaf = leaves[i]!;
    const point = points[i + 1]!;
    if (leaf.parts <= 0.02) {
      // A missed week leaves a small scar instead of a leaf.
      pen.beginPath();
      const nx = Math.cos(point.angle + Math.PI / 2) * thick * 1.1;
      const ny = Math.sin(point.angle + Math.PI / 2) * thick * 1.1;
      pen.moveTo(point.x - nx, point.y - ny);
      pen.lineTo(point.x + nx, point.y + ny);
      pen.lineWidth = line;
      pen.strokeStyle = inks.line;
      pen.stroke();
      continue;
    }
    const fromTip = size - 1 - i;
    const young = 1 - 0.42 * Math.exp(-(fromTip + leaf.fullness) * 0.9);
    // Broad at the foot, small at the top, so the outline tapers.
    const taper = size < 5 ? 1 : 1.12 - 0.42 * Math.pow(i / (size - 1), 1.4);
    const vary = (1 + jitter(stem, i, 3) * 0.14) * taper;
    const L = o.leafSize * (0.45 + 0.55 * leaf.fullness) * (i === 0 ? Math.max(1.12, young) : young) * vary;
    const tone = inks.leaves[fromTip < 2 ? 0 : (i + (stem.seed % 2)) % 3 === 0 ? 2 : 1]!;
    const open = 0.85 + jitter(stem, i, 5) * 0.16 + Math.min(0.35, fromTip * 0.03);
    drawLeaf(pen, o.leaf, {
      x: point.x,
      y: point.y,
      angle: point.angle + leaf.side * open,
      side: leaf.side,
      length: L,
      count: leaf.count,
      parts: leaf.parts,
      line,
      tone,
      inks
    });
    // The first leaf comes as a pair, and keeps it.
    if (i === 0) {
      drawLeaf(pen, o.leaf, {
        x: point.x,
        y: point.y,
        angle: point.angle - leaf.side * open,
        side: -leaf.side as 1 | -1,
        length: L * 0.82,
        count: leaf.count,
        parts: leaf.parts,
        line,
        tone,
        inks
      });
    }
  }

  for (let i = 0; i < size; i++) {
    const leaf = leaves[i]!;
    if (!leaf.bloom && !(leaf.bud && i === size - 1)) continue;
    const point = points[i + 1]!;
    const atTip = i === size - 1;
    const scale = leaf.bloom || leaf.bud;
    const age = Math.min(1, (size - 1 - i) / 14);
    const size0 =
      Math.min(o.height * 0.047, o.leafSize * 0.5) *
      scale *
      (1 - 0.3 * age) *
      (1 + jitter(stem, i, 23) * 0.12);
    // Flowers take turns, left and right.
    const side = Math.floor(leaf.week / 2) % 2 ? 1 : -1;
    const arm = o.habit === 'candelabra' && !atTip;
    const stalk =
      o.leafSize *
      (arm ? 1.25 : atTip ? 0.4 : 0.86 + jitter(stem, i, 29) * 0.18) *
      Math.min(1, scale);
    const heading = atTip ? point.angle : point.angle + side * (arm ? 1.05 : 0.85);
    const hangs = o.bloom === 'bell';
    const end = {
      x: point.x + Math.cos(heading) * stalk,
      y: point.y + Math.sin(heading) * stalk
    };
    const endAngle = hangs ? Math.PI / 2 : arm ? UP : heading;
    if (arm) end.y -= stalk * 0.55;
    const bend = {
      x: hangs ? end.x : arm ? end.x + side * stalk * 0.12 : (point.x + end.x) / 2,
      y: hangs ? end.y - stalk * 0.35 : arm ? point.y + stalk * 0.1 : (point.y + end.y) / 2
    };
    for (const pass of [0, 1]) {
      pen.beginPath();
      pen.moveTo(point.x, point.y);
      pen.quadraticCurveTo(bend.x, bend.y, end.x, end.y);
      pen.lineWidth = pass ? thick * 0.55 : thick * 0.55 + line * 1.8;
      pen.strokeStyle = pass ? inks.stem : inks.line;
      pen.stroke();
    }
    if (leaf.bloom) drawBloom(pen, o.bloom, end.x, end.y, endAngle, size0, line, inks);
    else drawBud(pen, end.x, end.y, endAngle, size0 * 0.62, line, inks);
  }
}

function traceStem(pen: Pen, points: Point[]) {
  pen.beginPath();
  pen.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    pen.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
  const end = points[points.length - 1]!;
  pen.lineTo(end.x, end.y);
}

function drawSeed(pen: Pen, x: number, y: number, height: number, inks: Inks) {
  const r = Math.max(3.5, height * 0.018);
  const line = Math.max(0.8, height * 0.0042);
  const body = (dx: number, dy: number) => {
    pen.beginPath();
    pen.moveTo(x + dx - r * 1.1, y + dy);
    pen.bezierCurveTo(x + dx - r, y + dy - r * 1.7, x + dx + r * 0.9, y + dy - r * 1.9, x + dx + r * 1.2, y + dy);
    pen.closePath();
  };
  body(line, line * 0.6);
  pen.fillStyle = inks.petal;
  pen.fill();
  body(0, 0);
  pen.strokeStyle = inks.line;
  pen.lineWidth = line;
  pen.stroke();
}

/* ---- Leaves ---- */

type LeafOptions = {
  x: number;
  y: number;
  angle: number;
  side: 1 | -1;
  length: number;
  count: number;
  parts: number;
  line: number;
  tone: string;
  inks: Inks;
};

function drawLeaf(pen: Pen, shape: LeafShape, o: LeafOptions) {
  const shift = o.line * 0.95;
  pen.beginPath();
  leafOutline(pen, shape, o, shift, shift * 0.75);
  pen.fillStyle = o.tone;
  pen.fill();
  pen.beginPath();
  leafOutline(pen, shape, o, 0, 0);
  if (o.length > 9) leafVeins(pen, shape, o);
  pen.strokeStyle = o.inks.line;
  pen.lineWidth = o.line * (o.length > 9 ? 0.85 : 0.6);
  pen.stroke();
}

/** A pointed blade from (x, y) along `angle`. `bow` bends it sideways. */
function blade(
  pen: Pen,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  bow = 0,
  belly = 0.42
) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const px = (u: number, v: number) => x + c * u - s * v;
  const py = (u: number, v: number) => y + s * u + c * v;
  const tip = bow * length;
  pen.moveTo(x, y);
  pen.bezierCurveTo(
    px(length * belly * 0.6, -width + tip * 0.1), py(length * belly * 0.6, -width + tip * 0.1),
    px(length * (belly + 0.35), -width * 0.8 + tip * 0.6), py(length * (belly + 0.35), -width * 0.8 + tip * 0.6),
    px(length, tip), py(length, tip)
  );
  pen.bezierCurveTo(
    px(length * (belly + 0.35), width * 0.8 + tip * 0.6), py(length * (belly + 0.35), width * 0.8 + tip * 0.6),
    px(length * belly * 0.6, width + tip * 0.1), py(length * belly * 0.6, width + tip * 0.1),
    x, y
  );
}

/** Size of part `i`; the newest one may still be growing, or springing past 1. */
const partSize = (parts: number, i: number, count: number) =>
  i < count - 1 ? 1 : Math.max(0, parts - (count - 1));

function leafOutline(pen: Pen, shape: LeafShape, o: LeafOptions, dx: number, dy: number) {
  const { length: L, angle, side, parts } = o;
  const x = o.x + dx;
  const y = o.y + dy;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const n = Math.max(1, o.count);
  const px = (u: number, v: number) => x + c * u - s * v;
  const py = (u: number, v: number) => y + s * u + c * v;

  switch (shape) {
    case 'oval':
    case 'coin': {
      // Leaflets along a midrib, the last one at the end.
      if (n === 1) {
        const size = 0.55 + 0.45 * partSize(parts, 0, n);
        if (shape === 'oval') blade(pen, x, y, angle, L * 0.92 * size, L * 0.3 * size);
        else circle(pen, px(L * 0.5 * size, 0), py(L * 0.5 * size, 0), L * 0.32 * size);
        return;
      }
      const reach = L * 1.12;
      for (let i = 0; i < n; i++) {
        const end = i === n - 1;
        const at = (end ? 0.74 : 0.2 + (0.56 * i) / Math.max(1, n - 1)) * reach;
        const size = partSize(parts, i, n);
        const way = i % 2 ? 1 : -1;
        if (shape === 'oval') {
          blade(pen, px(at, 0), py(at, 0), angle + (end ? 0 : way * 0.95), L * 0.42 * size, L * 0.15 * size);
        } else {
          const r = L * 0.155 * size;
          const off = end ? 0 : way * r * 1.05;
          circle(pen, px(at + (end ? r : 0), off), py(at + (end ? r : 0), off), r);
        }
      }
      return;
    }
    case 'needle': {
      for (let i = 0; i < n; i++) {
        const size = partSize(parts, i, n);
        const fan = n === 1 ? 0 : (i / (n - 1) - 0.5) * 1.15;
        blade(pen, x, y, angle - side * 0.32 + fan, L * (1.35 - Math.abs(fan) * 0.3) * size, L * 0.055, side * 0.05);
      }
      return;
    }
    case 'sickle': {
      const reach = L * 1.05;
      for (let i = 0; i < n; i++) {
        const size = partSize(parts, i, n);
        const at = n === 1 ? 0 : (0.08 + (0.5 * i) / (n - 1)) * reach;
        const way = i % 2 ? 1 : -1;
        blade(pen, px(at, 0), py(at, 0), angle + (n === 1 ? 0 : way * 0.55), L * (n === 1 ? 1 : 0.64) * size, L * 0.1 * size, way * -0.3);
      }
      return;
    }
    case 'heart': {
      const size = 0.62 + 0.38 * Math.min(1, parts / 5);
      const l = L * size;
      const w = l * 0.5;
      const from = l * 0.2;
      pen.moveTo(px(from, 0), py(from, 0));
      pen.bezierCurveTo(px(-from * 0.6, -w * 0.5), py(-from * 0.6, -w * 0.5), px(l * 0.22, -w * 1.3), py(l * 0.22, -w * 1.3), px(l * 0.56, -w * 0.82), py(l * 0.56, -w * 0.82));
      pen.quadraticCurveTo(px(l * 0.86, -w * 0.4), py(l * 0.86, -w * 0.4), px(l * 1.1, 0), py(l * 1.1, 0));
      pen.quadraticCurveTo(px(l * 0.86, w * 0.4), py(l * 0.86, w * 0.4), px(l * 0.56, w * 0.82), py(l * 0.56, w * 0.82));
      pen.bezierCurveTo(px(l * 0.22, w * 1.3), py(l * 0.22, w * 1.3), px(-from * 0.6, w * 0.5), py(-from * 0.6, w * 0.5), px(from, 0), py(from, 0));
      return;
    }
    case 'lobed': {
      // 1 lobe per completed day, up 1 side, over the tip, down the other.
      const l = L * 1.02;
      pen.moveTo(x, y);
      let fromU = 0;
      let fromV = 0;
      for (let i = 0; i < n; i++) {
        const size = partSize(parts, i, n);
        const turnAt = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2;
        const bearing = turnAt * 1.15;
        const far = l * (1 - 0.42 * Math.abs(turnAt)) * (0.45 + 0.55 * size);
        const tipU = l * 0.16 + Math.cos(bearing) * far * 0.84;
        const tipV = Math.sin(bearing) * far * 0.78;
        const nextTurn = n === 1 ? 0 : ((i + 0.5) / (n - 1) - 0.5) * 2 * 1.15;
        const last = i === n - 1;
        const notchU = last ? 0 : l * 0.16 + Math.cos(nextTurn) * l * 0.36;
        const notchV = last ? 0 : Math.sin(nextTurn) * l * 0.34;
        const w = l * 0.15;
        pen.quadraticCurveTo(px((fromU + tipU) / 2 + Math.sin(bearing) * w, (fromV + tipV) / 2 - Math.cos(bearing) * w), py((fromU + tipU) / 2 + Math.sin(bearing) * w, (fromV + tipV) / 2 - Math.cos(bearing) * w), px(tipU, tipV), py(tipU, tipV));
        pen.quadraticCurveTo(px((notchU + tipU) / 2 - Math.sin(bearing) * w, (notchV + tipV) / 2 + Math.cos(bearing) * w), py((notchU + tipU) / 2 - Math.sin(bearing) * w, (notchV + tipV) / 2 + Math.cos(bearing) * w), px(notchU, notchV), py(notchU, notchV));
        fromU = notchU;
        fromV = notchV;
      }
      pen.closePath();
      return;
    }
    case 'fan': {
      // 1 pleat per completed day.
      const foot = L * 0.26;
      const per = Math.min(0.42, 2.1 / n);
      const whole = Math.max(0.35, parts * per);
      let bearing = -whole / 2;
      pen.moveTo(px(foot, 0), py(foot, 0));
      for (let i = 0; i < n; i++) {
        const width = Math.max(0.05, (n === 1 ? whole : per * partSize(parts, i, n)));
        const r = L * 0.78;
        const a = bearing;
        const b = bearing + width;
        if (i === 0) pen.lineTo(px(foot + Math.cos(a) * r, Math.sin(a) * r), py(foot + Math.cos(a) * r, Math.sin(a) * r));
        const m = (a + b) / 2;
        pen.quadraticCurveTo(px(foot + Math.cos(m) * r * 1.2, Math.sin(m) * r * 1.2), py(foot + Math.cos(m) * r * 1.2, Math.sin(m) * r * 1.2), px(foot + Math.cos(b) * r, Math.sin(b) * r), py(foot + Math.cos(b) * r, Math.sin(b) * r));
        bearing = b;
      }
      pen.closePath();
      return;
    }
    case 'paddle': {
      const size = 0.7 + 0.3 * Math.min(1, parts / 5);
      blade(pen, x, y, angle - side * 0.3, L * 1.42 * size, L * 0.27 * size, side * 0.12, 0.6);
      return;
    }
  }
}

function leafVeins(pen: Pen, shape: LeafShape, o: LeafOptions) {
  const { x, y, length: L, angle, side, parts } = o;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const px = (u: number, v: number) => x + c * u - s * v;
  const py = (u: number, v: number) => y + s * u + c * v;
  const n = Math.max(1, o.count);
  const go = (a: number, b: number, d: number, e: number) => {
    pen.moveTo(px(a, b), py(a, b));
    pen.lineTo(px(d, e), py(d, e));
  };
  switch (shape) {
    case 'oval':
    case 'coin':
    case 'sickle':
      go(0, 0, L * (n === 1 ? 0.5 : 0.78), 0);
      return;
    case 'heart': {
      const l = L * (0.62 + 0.38 * Math.min(1, parts / 5));
      go(0, 0, l * 0.92, 0);
      for (let i = 1; i < n; i++) {
        const way = i % 2 ? 1 : -1;
        const at = l * (0.26 + 0.09 * i) * 0.95;
        const w = l * 0.27 * partSize(parts, i, n) * (1 - i * 0.07);
        go(at, 0, at + w * 0.7, way * w);
      }
      return;
    }
    case 'lobed': {
      go(0, 0, L * 0.74, 0);
      for (let i = 0; i < n && n > 1; i++) {
        const bearing = (i / (n - 1) - 0.5) * 2 * 1.15;
        if (Math.abs(bearing) < 0.1) continue;
        const far = L * 0.42 * partSize(parts, i, n);
        go(L * 0.16, 0, L * 0.16 + Math.cos(bearing) * far, Math.sin(bearing) * far);
      }
      return;
    }
    case 'fan': {
      const foot = L * 0.26;
      const per = Math.min(0.42, 2.1 / n);
      const whole = Math.max(0.35, parts * per);
      go(0, 0, foot, 0);
      for (let i = 1; i < n; i++) {
        const a = -whole / 2 + per * i;
        go(foot, 0, foot + Math.cos(a) * L * 0.74, Math.sin(a) * L * 0.74);
      }
      return;
    }
    case 'paddle': {
      const turned = angle - side * 0.3;
      const tc = Math.cos(turned);
      const ts = Math.sin(turned);
      const l = L * 1.42 * (0.7 + 0.3 * Math.min(1, parts / 5));
      const at = (u: number, v: number) => [x + tc * u - ts * v, y + ts * u + tc * v] as const;
      pen.moveTo(x, y);
      pen.quadraticCurveTo(...at(l * 0.6, side * l * 0.02), ...at(l * 0.92, side * l * 0.1));
      for (let i = 1; i < n; i++) {
        const u = l * (0.14 + 0.095 * i);
        const w = l * 0.14 * partSize(parts, i, n);
        const way = i % 2 ? 1 : -1;
        pen.moveTo(...at(u, 0));
        pen.lineTo(...at(u + w * 0.8, way * w * 0.8));
      }
      return;
    }
    case 'needle':
      return;
  }
}

function circle(pen: Pen, x: number, y: number, r: number) {
  if (r <= 0) return;
  pen.moveTo(x + r, y);
  pen.arc(x, y, r, 0, Math.PI * 2);
}

/* ---- Flowers ---- */

function drawBud(pen: Pen, x: number, y: number, angle: number, r: number, line: number, inks: Inks) {
  const body = (d: number) => {
    pen.beginPath();
    blade(pen, x + d, y + d * 0.75, angle, r * 2.3, r * 0.95, 0, 0.36);
  };
  body(line);
  pen.fillStyle = inks.petal;
  pen.fill();
  body(0);
  pen.strokeStyle = inks.line;
  pen.lineWidth = line * 0.85;
  pen.stroke();
}

export function drawBloom(
  pen: Pen,
  shape: BloomShape,
  x: number,
  y: number,
  angle: number,
  r: number,
  line: number,
  inks: Inks
) {
  if (r < 0.6) return;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const print = (path: (dx: number, dy: number) => void, color: string) => {
    pen.beginPath();
    path(line, line * 0.75);
    pen.fillStyle = color;
    pen.fill();
    pen.beginPath();
    path(0, 0);
    pen.strokeStyle = inks.line;
    pen.lineWidth = line * 0.85;
    pen.stroke();
  };
  const at = (u: number, v: number, dx: number, dy: number) =>
    [x + dx + c * u - s * v, y + dy + s * u + c * v] as const;

  switch (shape) {
    case 'daisy': {
      const petals = 9;
      print((dx, dy) => {
        for (let i = 0; i < petals; i++)
          blade(pen, x + dx, y + dy, angle + (i / petals) * Math.PI * 2, r * 1.35, r * 0.34, 0, 0.72);
      }, inks.petal);
      print((dx, dy) => circle(pen, x + dx, y + dy, r * 0.4), inks.eye);
      return;
    }
    case 'star': {
      print((dx, dy) => {
        for (let i = 0; i < 6; i++)
          blade(pen, x + dx, y + dy, angle + (i / 6) * Math.PI * 2, r * 1.6, r * 0.36, 0, 0.3);
      }, inks.petal);
      print((dx, dy) => circle(pen, x + dx, y + dy, r * 0.24), inks.eye);
      return;
    }
    case 'globe': {
      const spikes = 16;
      print((dx, dy) => {
        for (let i = 0; i <= spikes; i++) {
          const a = angle + (i / spikes) * Math.PI * 2;
          const far = r * 1.28;
          const near = r * 0.98;
          const b = a + Math.PI / spikes;
          if (i === 0) pen.moveTo(x + dx + Math.cos(a) * far, y + dy + Math.sin(a) * far);
          else pen.lineTo(x + dx + Math.cos(a) * far, y + dy + Math.sin(a) * far);
          if (i < spikes) pen.lineTo(x + dx + Math.cos(b) * near, y + dy + Math.sin(b) * near);
        }
        pen.closePath();
      }, inks.petal);
      if (r > 5)
        print((dx, dy) => {
          for (let i = 0; i < 6; i++) {
            const a = angle + (i / 6) * Math.PI * 2;
            circle(pen, x + dx * 0.4 + Math.cos(a) * r * 0.5, y + dy * 0.4 + Math.sin(a) * r * 0.5, r * 0.13);
          }
          circle(pen, x + dx * 0.4, y + dy * 0.4, r * 0.13);
        }, inks.petalShade);
      return;
    }
    case 'umbel': {
      const rays = 7;
      pen.beginPath();
      for (let i = 0; i < rays; i++) {
        const a = angle + (i / (rays - 1) - 0.5) * 2.1;
        pen.moveTo(x, y);
        pen.lineTo(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5);
      }
      pen.strokeStyle = inks.line;
      pen.lineWidth = line * 0.8;
      pen.stroke();
      print((dx, dy) => {
        for (let i = 0; i < rays; i++) {
          const a = angle + (i / (rays - 1) - 0.5) * 2.1;
          const far = r * (i % 2 ? 1.8 : 1.55);
          circle(pen, x + dx + Math.cos(a) * far, y + dy + Math.sin(a) * far, r * 0.36);
        }
      }, inks.petal);
      return;
    }
    case 'spike': {
      print((dx, dy) => {
        for (let i = 0; i < 7; i++) {
          const u = r * 0.42 * i;
          const size = r * (0.5 - i * 0.045);
          circle(pen, ...at(u, (i % 2 ? 1 : -1) * size * 0.62, dx, dy), size);
        }
      }, inks.petal);
      return;
    }
    case 'bell': {
      // Hangs along `angle`, which points down.
      print((dx, dy) => {
        pen.moveTo(...at(0, -r * 0.3, dx, dy));
        pen.bezierCurveTo(...at(r * 0.1, -r * 1.05, dx, dy), ...at(r * 1.1, -r * 0.7, dx, dy), ...at(r * 1.7, -r * 1.02, dx, dy));
        pen.quadraticCurveTo(...at(r * 1.45, -r * 0.5, dx, dy), ...at(r * 1.85, 0, dx, dy));
        pen.quadraticCurveTo(...at(r * 1.45, r * 0.5, dx, dy), ...at(r * 1.7, r * 1.02, dx, dy));
        pen.bezierCurveTo(...at(r * 1.1, r * 0.7, dx, dy), ...at(r * 0.1, r * 1.05, dx, dy), ...at(0, r * 0.3, dx, dy));
        pen.closePath();
      }, inks.petal);
      return;
    }
    case 'cup': {
      print((dx, dy) => {
        pen.moveTo(...at(0, 0, dx, dy));
        pen.bezierCurveTo(...at(0, -r * 1.2, dx, dy), ...at(r * 1.1, -r * 1.15, dx, dy), ...at(r * 2, -r * 0.8, dx, dy));
        pen.lineTo(...at(r * 1.5, -r * 0.4, dx, dy));
        pen.lineTo(...at(r * 2.1, 0, dx, dy));
        pen.lineTo(...at(r * 1.5, r * 0.4, dx, dy));
        pen.lineTo(...at(r * 2, r * 0.8, dx, dy));
        pen.bezierCurveTo(...at(r * 1.1, r * 1.15, dx, dy), ...at(0, r * 1.2, dx, dy), ...at(0, 0, dx, dy));
      }, inks.petal);
      return;
    }
    case 'trumpet': {
      print((dx, dy) => {
        pen.moveTo(...at(-r * 0.3, 0, dx, dy));
        pen.quadraticCurveTo(...at(r * 0.7, -r * 0.24, dx, dy), ...at(r * 1.15, -r * 1.15, dx, dy));
        pen.quadraticCurveTo(...at(r * 1.8, 0, dx, dy), ...at(r * 1.15, r * 1.15, dx, dy));
        pen.quadraticCurveTo(...at(r * 0.7, r * 0.24, dx, dy), ...at(-r * 0.3, 0, dx, dy));
      }, inks.petal);
      print((dx, dy) => {
        pen.moveTo(...at(r * 1.15, -r * 1.15, dx, dy));
        pen.quadraticCurveTo(...at(r * 1.85, 0, dx, dy), ...at(r * 1.15, r * 1.15, dx, dy));
        pen.quadraticCurveTo(...at(r * 0.85, 0, dx, dy), ...at(r * 1.15, -r * 1.15, dx, dy));
      }, inks.petalShade);
      return;
    }
  }
}
