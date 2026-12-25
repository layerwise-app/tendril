/**
 * How far a grown plant reaches to the left and right of its foot, as shares of
 * its height. Measured over full, patchy, and rare histories; the tests check
 * that no plant grows past it.
 */
export type Reach = readonly [left: number, right: number];

const YOUNG: Record<string, Reach> = {
  lanternwort: [0.24, 0.44],
  moonpenny: [0.27, 0.23],
  'comb-sedge': [0.24, 0.24],
  heartbine: [0.22, 0.3],
  'candle-thistle': [0.24, 0.26],
  fanfoot: [0.32, 0.21],
  sickleflower: [0.24, 0.33],
  'paddle-lily': [0.24, 0.26]
};
/** With more than 1 stem. */
const OLD: Record<string, Reach> = {
  lanternwort: [0.45, 0.44],
  moonpenny: [0.37, 0.28],
  'comb-sedge': [0.37, 0.32],
  heartbine: [0.33, 0.31],
  'candle-thistle': [0.36, 0.33],
  fanfoot: [0.46, 0.41],
  sickleflower: [0.35, 0.34],
  'paddle-lily': [0.35, 0.34]
};
const ANY: Reach = [0.46, 0.44];

export const reachOf = (species: string, weeks: number, weeksPerStem: number): Reach =>
  (weeks > weeksPerStem ? OLD : YOUNG)[species] ?? ANY;

export type Spot = {
  /** Where the stem meets the ground, from the left and from the bottom. */
  x: number;
  y: number;
  height: number;
  left: number;
  right: number;
  /** Stands on the bank, behind the first row. */
  back: boolean;
  /** The part of the bed that belongs to this plant. */
  area: { x: number; y: number; width: number; height: number };
};
export type BedPlan = {
  width: number;
  spots: Spot[];
  labels: boolean;
  slot: number;
  /** Height of the bank, 0 with a single row. */
  bank: number;
};

/** Clear space at the edges of the screen. */
export const EDGE = 6;
/** The narrowest a phone's column gets before the bed scrolls sideways. */
const LEAST = 47;

/** The top of the bank isn't quite level. */
export const bankAt = (x: number, bank: number) => bank + Math.sin(x * 0.021 + 0.8) * Math.min(4, bank * 0.04);

/**
 * Gives every plant its place. On a phone, 4 or more plants take turns between
 * the ground and a low bank behind it, so each has twice the width.
 */
export function planBed(view: { width: number; height: number }, reaches: readonly Reach[]): BedPlan {
  const count = Math.max(1, reaches.length);
  return view.width >= 640 ? borderPlan(view, reaches, count) : phonePlan(view, reaches, count);
}

const between = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

function phonePlan(view: { width: number; height: number }, reaches: readonly Reach[], count: number): BedPlan {
  const rows = count >= 4 ? 2 : 1;
  const perRow = Math.ceil(count / rows);
  // An even number of plants needs half a column more to stagger.
  const columns = rows === 2 && count % 2 === 0 ? perRow + 0.5 : perRow;
  const slot = Math.max(LEAST, (view.width - EDGE * 2) / columns);
  const width = Math.max(view.width, slot * columns + EDGE * 2);
  const space = Math.max(0, view.height - 6);
  const bank = rows === 2 ? Math.round(space * 0.45) : 0;
  const spots = reaches.map(([l, r], i): Spot => {
    const back = rows === 2 && i % 2 === 0;
    const place = rows === 2 ? Math.floor(i / 2) + (back ? 0.5 : 1) : i + 0.5;
    const middle = EDGE + place * slot;
    // Leaf tips may cross into the next column, no more.
    const height = Math.floor(Math.min(back ? space - bank - 4 : rows === 2 ? bank * 1.16 : space, (slot * 1.18) / (l + r), (view.width - EDGE * 2) / (l + r)));
    // The plant's own middle goes in the middle of the column, not its foot.
    const x = between(middle + ((l - r) / 2) * height, EDGE + l * height, width - EDGE - r * height);
    const y = back ? bankAt(x, bank) : 0;
    return {
      x, y, height, left: l * height, right: r * height, back,
      area: { x: middle - slot / 2, y: back ? bank : 0, width: slot, height: back ? view.height - bank : rows === 2 ? bank : view.height }
    };
  });
  return { width, spots, labels: false, slot, bank };
}

/** A wide screen has 1 dense border, with names underneath when they fit. */
function borderPlan(view: { width: number; height: number }, reaches: readonly Reach[], count: number): BedPlan {
  const padding = 40;
  const slot = between((view.width - padding * 2) / count, 88, 260);
  const width = Math.max(view.width, slot * count + padding * 2);
  const from = (width - slot * count) / 2;
  const ground = 32;
  const tallest = Math.max(0, Math.min(view.height - ground - 6, slot * 4.4, 620));
  const spots = reaches.map(([l, r], i): Spot => {
    const middle = from + (i + 0.5) * slot;
    // A plant at the edge may lean in by a third of its column, then it's drawn smaller.
    const lean = slot / 3;
    const height = Math.floor(Math.min(tallest, (middle + lean - EDGE) / l, (width - middle + lean - EDGE) / r));
    const x = between(middle, EDGE + l * height, width - EDGE - r * height);
    return { x, y: ground, height, left: l * height, right: r * height, back: false, area: { x: middle - slot / 2, y: 0, width: slot, height: view.height } };
  });
  return { width, spots, labels: true, slot, bank: 0 };
}
