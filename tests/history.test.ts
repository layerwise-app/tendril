import { describe, expect, it } from 'vitest';
import type { Schedule } from '~/config/tendril';
import { addDays } from '~/core/dates';
import { describeSchedule, readHistory, Status, STRENGTH_EXPLAINED, strengthStep } from '~/core/history';
import { days, done, habit, on, read } from './helpers';

// March 2, 2026 is a Monday.
const MON = '2026-03-02';
const last = <T extends ArrayLike<number>>(list: T) => list[list.length - 1]!;

describe('every day', () => {
  it('counts days in a row, and leaves today open', () => {
    const history = read(habit({ type: 'daily' }, MON, days(MON, 'xxxx')), addDays(MON, 4));
    expect(last(history.streak)).toBe(4);
    expect(history.due).toBe(true);
    expect(last(history.status)).toBe(Status.Open);
    expect(last(history.missed)).toBe(0);
  });

  it('ends the streak on a miss but only bends the strength', () => {
    const history = read(habit({ type: 'daily' }, MON, days(MON, 'x'.repeat(30) + '.x')), addDays(MON, 31));
    expect(history.streak[29]).toBe(30);
    expect(history.streak[30]).toBe(0);
    expect(last(history.streak)).toBe(1);
    expect(history.longest).toBe(30);
    expect(history.strength[29]).toBeGreaterThan(75);
    expect(history.strength[30]).toBeCloseTo(history.strength[29]! * (1 - strengthStep({ type: 'daily' })), 3);
    expect(history.strength[31]).toBeGreaterThan(history.strength[30]!);
  });

  it('keeps strength between 0 and 100 over 3 years', () => {
    const history = read(habit({ type: 'daily' }, MON, days(MON, 'x'.repeat(1095))), addDays(MON, 1094));
    expect(Math.max(...history.strength)).toBeLessThanOrEqual(100);
    expect(last(history.strength)).toBeGreaterThan(99);
    const none = read(habit({ type: 'daily' }, MON), addDays(MON, 500));
    expect(last(none.strength)).toBe(0);
  });

  it('starts from the earliest day checked, even before the habit was added', () => {
    const history = read(habit({ type: 'daily' }, MON, { [addDays(MON, -1)]: done, [MON]: done }), MON);
    expect(last(history.streak)).toBe(2);
  });
});

describe('chosen weekdays', () => {
  const schedule: Schedule = { type: 'weekdays', days: [1, 3, 5] };
  it('ignores the days in between', () => {
    const history = read(habit(schedule, MON, days(MON, 'x.x.x..x.x.x')), addDays(MON, 11));
    expect(last(history.streak)).toBe(6);
    expect([...history.missed].some(Boolean)).toBe(false);
    expect(history.status[1]).toBe(Status.Off);
  });
  it('lets an extra day grow the plant without counting', () => {
    const history = read(habit(schedule, MON, days(MON, 'xx')), addDays(MON, 1));
    expect(history.status[1]).toBe(Status.Extra);
    expect(last(history.streak)).toBe(1);
    expect(history.strength[1]).toBe(history.strength[0]);
    expect(history.total).toBe(2);
  });
  it('counts a missed scheduled day', () => {
    const history = read(habit(schedule, MON, days(MON, 'x...x')), addDays(MON, 4));
    expect(history.status[2]).toBe(Status.Missed);
    expect(last(history.streak)).toBe(1);
  });
});

describe('a number of times a week', () => {
  const schedule: Schedule = { type: 'perWeek', times: 3 };
  it('counts weeks, whichever days were used', () => {
    const history = read(habit(schedule, MON, days(MON, 'xx.x...' + '...xxx.' + 'x')), addDays(MON, 14));
    expect(last(history.streak)).toBe(2);
    expect(history.week).toEqual({ done: 1, quota: 3 });
    expect(history.due).toBe(false);
  });
  it('settles what is missing on the last day of the week', () => {
    const history = read(habit(schedule, MON, days(MON, 'x......x')), addDays(MON, 7));
    expect([...history.missed]).toEqual([0, 0, 0, 0, 0, 0, 2, 0]);
    expect(last(history.streak)).toBe(0);
  });
  it('is not due once the week is done, and more is extra', () => {
    const history = read(habit(schedule, MON, days(MON, 'xxxx')), addDays(MON, 4));
    expect(history.due).toBe(false);
    expect(history.status[3]).toBe(Status.Extra);
    expect(history.strength[3]).toBe(history.strength[2]);
  });
  it('follows the chosen week start', () => {
    // Saturday, Sunday, Monday: 1 week when it starts on Saturday, 2 when on Monday.
    const item = habit(schedule, addDays(MON, 5), days(addDays(MON, 5), 'xxx'));
    expect(last(read(item, addDays(MON, 8), [], 6).streak)).toBe(1);
    expect(read(item, addDays(MON, 8), [], 1).week).toEqual({ done: 1, quota: 3 });
  });
  it('asks less of a first week that starts late', () => {
    // Added on Saturday: 2 days are left, so 1 is enough.
    const history = read(habit(schedule, addDays(MON, 5), days(addDays(MON, 5), 'x.')), addDays(MON, 7));
    expect(last(history.streak)).toBe(1);
  });
});

describe('every so many days', () => {
  const schedule: Schedule = { type: 'interval', days: 3 };
  it('is due 3 days after it was last done', () => {
    const item = habit(schedule, MON, days(MON, 'x'));
    expect(read(item, addDays(MON, 2)).due).toBe(false);
    expect(read(item, addDays(MON, 3)).due).toBe(true);
  });
  it('accepts doing it early', () => {
    const history = read(habit(schedule, MON, days(MON, 'x.x.x')), addDays(MON, 4));
    expect(last(history.streak)).toBe(3);
  });
  it('counts 1 miss per interval, not 1 per late day', () => {
    const history = read(habit(schedule, MON, days(MON, 'x')), addDays(MON, 10));
    expect([...history.missed]).toEqual([0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]);
    expect(history.due).toBe(true);
  });
});

describe('days off', () => {
  const holiday = (from: string, to: string, habitId: string | null = null) => [{ id: 'b', habitId, from, to }];
  const schedules: Schedule[] = [
    { type: 'daily' },
    { type: 'weekdays', days: [1, 2, 3, 4, 5] },
    { type: 'perWeek', times: 4 },
    { type: 'interval', days: 2 }
  ];
  it.each(schedules)('a 2-week break costs no strength and no streak: $type', (schedule) => {
    const before = 'xxxxxxx'.repeat(4);
    const from = addDays(MON, 28);
    const item = habit(schedule, MON, days(MON, before + '.'.repeat(14) + 'x'));
    const history = read(item, addDays(MON, 42), holiday(from, addDays(from, 13)));
    expect(history.strength[41]).toBe(history.strength[27]);
    expect(history.streak[41]).toBe(history.streak[27]);
    expect([...history.missed].some(Boolean)).toBe(false);
    expect(history.streak[42]! >= history.streak[41]!).toBe(true);
  });
  it('a skipped day neither helps nor hurts', () => {
    const history = read(habit({ type: 'daily' }, MON, days(MON, 'xxsx')), addDays(MON, 3));
    expect(history.status[2]).toBe(Status.Rest);
    expect(history.strength[2]).toBe(history.strength[1]);
    expect(last(history.streak)).toBe(3);
  });
  it('a break in part of a week shrinks its goal', () => {
    // 4 times a week with 4 days off asks for 2.
    const item = habit({ type: 'perWeek', times: 4 }, MON, days(MON, 'xx.....'));
    const history = read(item, addDays(MON, 7), holiday(addDays(MON, 3), addDays(MON, 6)));
    expect(last(history.streak)).toBe(1);
    expect([...history.missed].some(Boolean)).toBe(false);
  });
  it('a break for 1 habit leaves the others alone', () => {
    const item = habit({ type: 'daily' }, MON, days(MON, 'x..'));
    expect(read(item, addDays(MON, 3), holiday(addDays(MON, 1), addDays(MON, 2), 'other')).missed[1]).toBe(1);
    expect(read(item, addDays(MON, 3), holiday(addDays(MON, 1), addDays(MON, 2), item.id)).missed[1]).toBe(0);
  });
});

describe('changes over time', () => {
  it('a new schedule applies from its day and leaves the past alone', () => {
    const marks = days(MON, 'x......x......x......');
    const weekly = habit({ type: 'weekdays', days: [1] }, MON, marks);
    const changed = {
      ...weekly,
      schedules: [...weekly.schedules, { from: addDays(MON, 21), schedule: { type: 'daily' } as Schedule }]
    };
    const before = read(weekly, addDays(MON, 20));
    const after = read(changed, addDays(MON, 21));
    expect(after.strength.slice(0, 21)).toEqual(before.strength);
    expect(after.due).toBe(true);
  });
  it('a raised goal never undoes a day that met the old one', () => {
    const item = habit({ type: 'daily' }, MON, { [MON]: { t: 'amount', n: 20, goal: 20 } }, { kind: 'number', goal: 50 });
    expect(read(item, MON).total).toBe(1);
  });
  it('looking back gives the same numbers that day had', () => {
    const item = habit({ type: 'perWeek', times: 3 }, MON, days(MON, 'x.xx..xxx..x.x.xxx.x'));
    const full = read(item, addDays(MON, 19));
    for (let i = 0; i < 19; i++) {
      const then = readHistory(item, [], { weekStart: 1, dayEnd: 0 }, addDays(MON, i));
      expect(then.strength.slice(0, i)).toEqual(full.strength.slice(0, i));
      expect(on(then, addDays(MON, i))).toBe(i);
    }
  });
});

it('describes schedules and strength in plain words', () => {
  expect(describeSchedule({ type: 'weekdays', days: [0] })).toBe('Sundays');
  expect(describeSchedule({ type: 'interval', days: 3 })).toBe('Every 3 days');
  expect(STRENGTH_EXPLAINED.match(/\.(\s|$)/g)).toHaveLength(2);
});
