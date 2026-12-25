import { describe, expect, it } from 'vitest';
import { SPECIES } from '~/config/tendril';
import { addDays } from '~/core/dates';
import { drawPlant } from '~/garden/draw';
import { growPlant } from '~/garden/grow';
import { inksFor } from '~/garden/palette';
import { SvgPen } from '~/garden/pen';
import { days, habit, read } from './helpers';

const START = '2026-01-05';
const draw = (picture: string, species = 'lanternwort', id = 'a') => {
  const item = habit({ type: 'daily' }, START, days(START, picture), { id });
  const pen = new SvgPen();
  const plant = growPlant(read(item, addDays(START, picture.length - 1)), species);
  drawPlant(pen, plant, { x: 100, y: 300, height: 300, inks: inksFor('day', 'poppy', 0) });
  return { svg: pen.toString(), plant };
};

describe('a plant is its history', () => {
  const history = 'xxxxxx.xxxxxxx..xxx.xxxxxxxx';
  it.each(SPECIES.map((item) => item.id))('the same history draws the same %s', (species) => {
    // Another device, another habit id: still the same drawing.
    expect(draw(history, species, 'a').svg).toBe(draw(history, species, 'b').svg);
  });
  it('8 species draw 8 different plants', () => {
    expect(new Set(SPECIES.map((item) => draw(history, item.id).svg)).size).toBe(8);
    for (const part of ['stem', 'leaf', 'bloom'] as const)
      expect(new Set(SPECIES.map((item) => item[part])).size).toBe(8);
  });
  it('every completed day changes the plant and adds length', () => {
    let length = 0;
    let before = '';
    for (let n = 1; n <= 60; n++) {
      const { svg, plant } = draw('x'.repeat(n));
      expect(plant.length).toBeGreaterThan(length);
      expect(svg).not.toBe(before);
      length = plant.length;
      before = svg;
    }
  });
  it('a gap leaves a shorter space and never shrinks or kills it', () => {
    const steady = draw('x'.repeat(28)).plant.stems[0]!;
    const gappy = draw('xxxxxxx.......xxxxxxxxxxxxxx').plant.stems[0]!;
    const space = (stem: typeof steady, i: number) => stem.leaves[i]!.height - stem.leaves[i - 1]!.height;
    expect(space(gappy, 1)).toBeLessThan(space(steady, 1) / 2);
    expect(space(gappy, 2)).toBeCloseTo(space(steady, 2));
    let length = 0;
    for (let n = 1; n <= 40; n++) {
      const next = draw(('xxxxxxx' + '.'.repeat(33)).slice(0, n)).plant;
      expect(next.length).toBeGreaterThanOrEqual(length);
      expect(next.completed).toBe(Math.min(n, 7));
      length = next.length;
    }
  });
  it('steady weeks bring flowers, patchy weeks bring leaves', () => {
    const blooms = (picture: string) => draw(picture).plant.stems.flatMap((stem) => stem.leaves).filter((leaf) => leaf.bloom).length;
    expect(blooms('x'.repeat(42))).toBe(3);
    expect(blooms('xx.x..x'.repeat(6))).toBe(0);
  });
  it('going back in time draws the plant of that day', () => {
    const item = habit({ type: 'daily' }, START, days(START, history));
    const now = read(item, addDays(START, history.length - 1));
    const then = read(item, addDays(START, 9));
    expect(growPlant(now, 'heartbine', 9)).toEqual(growPlant(then, 'heartbine'));
  });
  it('drawing the older stems and the newest one apart gives the whole plant', () => {
    const { plant } = draw('x'.repeat(400));
    const layer = (only?: 'older' | 'newest') => {
      const pen = new SvgPen();
      drawPlant(pen, plant, { x: 100, y: 200, height: 200, inks: inksFor('day', 'poppy', 0), only });
      return pen.toString();
    };
    expect(plant.stems.length).toBe(3);
    expect(layer('older') + layer('newest')).toBe(layer());
  });
});
