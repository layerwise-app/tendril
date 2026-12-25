import type { LeafShape } from '~/config/tendril';
import { Status, type History } from '~/core/history';
import { drawBloom } from './draw';
import { growPlant } from './grow';
import type { Inks } from './palette';
import type { Pen } from './pen';

/**
 * 1 vine for a stretch of days. Its height on the page is the strength, each
 * completed day is a leaf, a bare stretch is a stretch that was missed, and a
 * dotted one was a break. Flowers mark every second steady week.
 */
export type VineOptions = {
  /** Day number at the left edge, and how many days across. */
  from: number;
  days: number;
  x: number;
  y: number;
  width: number;
  /** From strength 0 at the bottom to 100 at the top. */
  height: number;
  inks: Inks;
};

const WIDTHS: Record<LeafShape, number> = {
  oval: 0.36, needle: 0.12, coin: 0.62, heart: 0.5, lobed: 0.42, fan: 0.56, sickle: 0.22, paddle: 0.3
};

export const vineY = (strength: number, y: number, height: number) => y + height - (strength / 100) * height;

export function drawVine(pen: Pen, history: History, speciesId: string, o: VineOptions) {
  const step = o.width / o.days;
  const first = Math.max(o.from, history.start);
  const last = Math.min(o.from + o.days, history.start + history.status.length) - 1;
  if (last < first) return;
  const at = (number: number) => {
    const index = number - history.start;
    const wave = Math.sin(number * 0.42) * 2.2;
    return {
      x: o.x + (number - o.from + 0.5) * step,
      y: vineY(history.strength[index]!, o.y, o.height) + wave,
      status: history.status[index]!
    };
  };
  pen.lineCap = 'round';
  pen.lineJoin = 'round';
  const line = Math.max(0.8, Math.min(1.5, step * 0.32));
  const length = Math.min(20, Math.max(7, step * 3.6));

  // Leaves first, so the stem runs over their feet.
  const plant = growPlant(history, speciesId);
  const ratio = WIDTHS[plant.species.leaf];
  const { leaves } = o.inks;
  let side = 1;
  for (const tone of [0, 1, 2] as const) {
    pen.beginPath();
    side = 1;
    for (let number = first; number <= last; number++) {
      const { x, y, status } = at(number);
      if (status !== Status.Done && status !== Status.Extra) continue;
      side = -side;
      if (((number * 7) % 5) % 3 !== tone) continue;
      leaf(pen, x + line * 0.6, y + line * 0.5, side, length * (0.86 + ((number * 13) % 7) * 0.045), ratio);
    }
    pen.fillStyle = leaves[tone]!;
    pen.fill();
  }
  pen.beginPath();
  side = 1;
  for (let number = first; number <= last; number++) {
    const { x, y, status } = at(number);
    if (status !== Status.Done && status !== Status.Extra) continue;
    side = -side;
    leaf(pen, x, y, side, length * (0.86 + ((number * 13) % 7) * 0.045), ratio);
  }
  pen.strokeStyle = o.inks.line;
  pen.lineWidth = line * 0.7;
  pen.stroke();

  for (const pass of [0, 1]) {
    pen.beginPath();
    let open = false;
    for (let number = first; number <= last; number++) {
      const { x, y, status } = at(number);
      if (status === Status.Rest) {
        // A break is dotted.
        if (number % 2 === 0) {
          pen.moveTo(x - step * 0.2, y);
          pen.lineTo(x + step * 0.2, y);
        }
        open = false;
      } else if (open) pen.lineTo(x, y);
      else {
        pen.moveTo(x, y);
        pen.lineTo(x + 0.01, y);
        open = true;
      }
    }
    pen.strokeStyle = pass ? o.inks.stem : o.inks.line;
    pen.lineWidth = pass ? line * 1.25 : line * 2.9;
    pen.stroke();
  }

  for (const stem of plant.stems)
    for (const { bloom, day, week } of stem.leaves) {
      const number = history.start + day;
      if (!bloom || number < first || number > last) continue;
      const { x, y } = at(number);
      const up = Math.floor(week / 2) % 2 ? 1 : -1;
      const reach = length * 1.25;
      pen.beginPath();
      pen.moveTo(x, y);
      pen.quadraticCurveTo(x + 1, y + up * reach * 0.6, x + 3, y + up * reach);
      pen.strokeStyle = o.inks.line;
      pen.lineWidth = line;
      pen.stroke();
      drawBloom(pen, plant.species.bloom, x + 3, y + up * reach, plant.species.bloom === 'bell' ? Math.PI / 2 : (up * Math.PI) / 2, length * 0.42, line, o.inks);
    }
}

function leaf(pen: Pen, x: number, y: number, side: number, length: number, ratio: number) {
  // Leans the way time runs.
  const c = 0.5;
  const s = 0.866 * side;
  const w = length * ratio * 0.62;
  const px = (u: number, v: number) => x + c * u - s * v;
  const py = (u: number, v: number) => y + s * u + c * v;
  pen.moveTo(x, y);
  pen.bezierCurveTo(px(length * 0.3, -w), py(length * 0.3, -w), px(length * 0.75, -w * 0.9), py(length * 0.75, -w * 0.9), px(length, 0), py(length, 0));
  pen.bezierCurveTo(px(length * 0.75, w * 0.9), py(length * 0.75, w * 0.9), px(length * 0.3, w), py(length * 0.3, w), x, y);
}
