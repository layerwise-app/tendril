import { describe, expect, it } from 'vitest';
import { GROWTH, SPECIES } from '~/config/tendril';
import { Status } from '~/core/history';
import { bankAt, EDGE, planBed, reachOf, type Reach } from '~/garden/bed-plan';
import { drawPlant } from '~/garden/draw';
import { growPlant, type Growth } from '~/garden/grow';
import { inksFor } from '~/garden/palette';
import type { Pen } from '~/garden/pen';

const PHONES = [320, 344, 360, 375, 390, 412, 430];
const COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 12];
const reaches = (count: number, weeks: number): Reach[] => Array.from({ length: count }, (_, i) => reachOf(SPECIES[i % SPECIES.length]!.id, weeks, GROWTH.weeksPerStem));

describe('the bed', () => {
  it.each(PHONES)('keeps every plant inside a %i px screen, without scrolling', (width) => {
    for (const count of COUNTS)
      for (const height of [120, 200, 330, 480])
        for (const weeks of [17, 150]) {
          const plan = planBed({ width, height }, reaches(count, weeks));
          expect(plan.width).toBe(width);
          for (const spot of plan.spots) {
            expect(spot.x - spot.left).toBeGreaterThanOrEqual(EDGE - 0.01);
            expect(spot.x + spot.right).toBeLessThanOrEqual(width - EDGE + 0.01);
            expect(spot.y + spot.height).toBeLessThanOrEqual(height);
            expect(spot.height).toBeGreaterThan(30);
          }
        }
  });
  it.each(PHONES)('leaves neighbors in a row mostly clear of each other at %i px', (width) => {
    for (const count of COUNTS) {
      const { spots } = planBed({ width, height: 330 }, reaches(count, 17));
      for (const back of [true, false]) {
        const row = spots.filter((spot) => spot.back === back);
        row.slice(1).forEach((spot, i) => {
          const before = row[i]!;
          const shared = before.x + before.right - (spot.x - spot.left);
          expect(shared / Math.min(spot.left + spot.right, before.left + before.right)).toBeLessThan(0.45);
        });
      }
    }
  });
  it('stands the second row on the bank', () => {
    const plan = planBed({ width: 390, height: 330 }, reaches(7, 17));
    expect(plan.spots.map((spot) => spot.back)).toEqual([true, false, true, false, true, false, true]);
    for (const spot of plan.spots) expect(spot.y).toBe(spot.back ? bankAt(spot.x, plan.bank) : 0);
  });
  it('scrolls sideways instead of squeezing 50 plants', () => {
    const plan = planBed({ width: 390, height: 330 }, reaches(50, 17));
    expect(plan.width).toBeGreaterThan(1000);
    for (const spot of plan.spots) expect(spot.x + spot.right).toBeLessThanOrEqual(plan.width);
  });
  it('keeps every plant inside a wide screen', () => {
    for (const width of [640, 862, 1000])
      for (const count of COUNTS)
        for (const weeks of [17, 150]) {
          const plan = planBed({ width, height: 560 }, reaches(count, weeks));
          for (const spot of plan.spots) {
            expect(spot.x - spot.left).toBeGreaterThanOrEqual(EDGE - 0.01);
            expect(spot.x + spot.right).toBeLessThanOrEqual(plan.width - EDGE + 0.01);
          }
        }
  });

  it.each(SPECIES.map((species) => species.id))('%s never grows past its measured reach', (id) => {
    for (const keep of [1, 0.75, 0.4]) {
      let seed = 7;
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const status = Array.from({ length: 1100 }, (_, i) => (i === 0 || random() < keep ? Status.Done : Status.Missed));
      const growth = { status, missed: status.map((item) => Number(item === Status.Missed)), rate: status.map(() => 7) } as unknown as Growth;
      const seen = [0, 0];
      const see = (x: number, y: number, from = 0) => {
        seen[0] = Math.max(seen[0]!, -x);
        seen[1] = Math.max(seen[1]!, x);
        // Nothing is cut off at the top either.
        if (-y > 1040) throw new Error(`${id} is ${-y} tall ${from}`);
      };
      const pen = {
        beginPath() {}, closePath() {}, fill() {}, stroke() {}, moveTo: see, lineTo: see,
        quadraticCurveTo: (_a: number, _b: number, x: number, y: number) => see(x, y),
        bezierCurveTo: (_a: number, _b: number, _c: number, _d: number, x: number, y: number) => see(x, y),
        arc: (x: number, y: number, r: number) => (see(x - r, y - r), see(x + r, y))
      } as unknown as Pen;
      for (let day = 0; day < 1100; day += day < 60 ? 3 : 13) {
        seen.fill(0);
        // A little past 1, as while a check springs in.
        drawPlant(pen, growPlant(growth, id, day, 1.15), { x: 0, y: 0, height: 1000, inks: inksFor('day', 'poppy', 0) });
        const [left, right] = reachOf(id, status.length > 182 && day < 182 ? 17 : 150, GROWTH.weeksPerStem);
        expect(seen[0]! / 1000).toBeLessThanOrEqual(left);
        expect(seen[1]! / 1000).toBeLessThanOrEqual(right);
      }
    }
  });
});
