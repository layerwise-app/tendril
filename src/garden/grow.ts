import { GROWTH, speciesById, type Species } from '~/config/tendril';
import { Status, type History } from '~/core/history';
import { hash, noise } from '~/core/random';

/**
 * Turns a history into a plant. Weeks are counted from the first completed
 * day; each week is 1 leaf, each completed day in it is 1 part of that leaf
 * (a leaflet, lobe, pleat, or vein). The space below a leaf shows how full the
 * week was. The only inputs are the history and the species, so the same
 * history always gives the same plant.
 */
export type Leaf = {
  week: number;
  /** Index of the last day in this week. */
  day: number;
  /** Distance along the stem, in full weeks of growth. */
  height: number;
  /** Completed days, whole. */
  count: number;
  /** The same, less than `count` or a little over while the newest one springs in. */
  parts: number;
  /** How much of the week's goal was met, 0 to 1. */
  fullness: number;
  bloom: number;
  bud: number;
  side: 1 | -1;
};
export type Stem = { leaves: Leaf[]; length: number; seed: number };
export type Plant = {
  species: Species;
  stems: Stem[];
  /** Length of the tallest stem. */
  length: number;
  completed: number;
};

/** The part of a history a plant needs. */
export type Growth = Pick<History, 'status' | 'missed' | 'rate'>;

export function growPlant(
  growth: Growth,
  speciesId: string,
  /** Draw the plant as it was at the end of this day. */
  upTo = growth.status.length - 1,
  /** How grown the last day is: 0 not yet, 1 fully. Springs past 1. */
  lastDay = 1
): Plant {
  const species = speciesById(speciesId);
  const seed = hash(species.id);
  const { status, missed, rate } = growth;
  const isDone = (index: number) =>
    status[index] === Status.Done || status[index] === Status.Extra;

  let first = 0;
  while (first <= upTo && !isDone(first)) first++;
  const plant: Plant = { species, stems: [], length: 0, completed: 0 };
  if (first > upTo) return plant;

  let stem: Stem | null = null;
  let position = 0;
  let steady = 0;

  for (let from = first; from <= upTo; from += 7) {
    const to = Math.min(from + 6, upTo);
    let parts = 0;
    let whole = 0;
    let misses = 0;
    let resting = 0;
    let elapsed = 0;
    for (let i = from; i <= to; i++) {
      const weight = i === upTo ? lastDay : 1;
      if (isDone(i)) {
        parts += weight;
        whole++;
        elapsed += Math.min(1, weight);
      } else {
        if (status[i] === Status.Rest) resting++;
        else elapsed++;
      }
      misses += missed[i]!;
    }
    plant.completed += whole;
    // A week off, or one that asked for nothing: the plant simply waits.
    if (whole === 0 && misses === 0) continue;

    const asked = Math.max(1, (rate[to]! * (7 - resting)) / 7);
    const fullness = Math.min(1, parts / asked);
    const isSteady = Math.min(1, whole / asked) >= GROWTH.steadyWeek;
    const wasSteady = Math.min(1, (whole - 1) / asked) >= GROWTH.steadyWeek;
    steady = isSteady ? steady + 1 : 0;
    // The day that makes the week steady is the one that opens the flower.
    const opening = to === upTo && isDone(upTo) && !wasSteady ? lastDay : 1;

    if (!stem || stem.leaves.length >= GROWTH.weeksPerStem) {
      stem = { leaves: [], length: 0, seed: seed + plant.stems.length * 7919 };
      plant.stems.push(stem);
    }
    stem.length += 0.72 * fullness + (0.28 * elapsed) / 7;
    stem.leaves.push({
      week: position,
      day: to,
      height: stem.length,
      count: whole,
      parts,
      fullness,
      bloom: steady > 0 && steady % GROWTH.weeksPerFlower === 0 ? opening : 0,
      bud: steady % GROWTH.weeksPerFlower === 1 ? opening : 0,
      side: position % 2 === 0 ? 1 : -1
    });
    position++;
  }
  for (const item of plant.stems)
    plant.length = Math.max(plant.length, item.length);
  return plant;
}

export const jitter = (stem: Stem, index: number, salt = 0) =>
  noise(stem.seed + salt, index) * 2 - 1;
