import { describe, expect, it } from 'vitest';
import { addDays, dayAt, dayNumber, isDay, untilNextDay, weekdayOf, weekStartOf } from '~/core/dates';
import { days, habit, read } from './helpers';

const NY = 'America/New_York';

describe('when a day ends', () => {
  it('ends at midnight by default', () => {
    expect(dayAt(new Date('2026-05-14T23:59:00-04:00'), 0, NY)).toBe('2026-05-14');
    expect(dayAt(new Date('2026-05-15T00:00:00-04:00'), 0, NY)).toBe('2026-05-15');
  });
  it('can end at 3:00 AM for night owls', () => {
    expect(dayAt(new Date('2026-05-15T02:59:00-04:00'), 3, NY)).toBe('2026-05-14');
    expect(dayAt(new Date('2026-05-15T03:00:00-04:00'), 3, NY)).toBe('2026-05-15');
    expect(dayAt(new Date('2027-01-01T01:00:00-05:00'), 3, NY)).toBe('2026-12-31');
  });
});

describe('clock changes', () => {
  // In 2026, New York springs forward on March 8 and falls back on November 1.
  it('spring: the 23-hour day is still 1 day', () => {
    expect(dayAt(new Date('2026-03-08T01:59:00-05:00'), 3, NY)).toBe('2026-03-07');
    // 2:00 to 3:00 AM doesn't exist; the next minute is 3:00 AM.
    expect(dayAt(new Date('2026-03-08T03:00:00-04:00'), 3, NY)).toBe('2026-03-08');
    expect(dayAt(new Date('2026-03-08T23:59:00-04:00'), 0, NY)).toBe('2026-03-08');
    expect(dayAt(new Date('2026-03-09T00:00:00-04:00'), 0, NY)).toBe('2026-03-09');
  });
  it('fall: the hour that happens twice stays on 1 day', () => {
    expect(dayAt(new Date('2026-11-01T01:30:00-04:00'), 0, NY)).toBe('2026-11-01');
    expect(dayAt(new Date('2026-11-01T01:30:00-05:00'), 0, NY)).toBe('2026-11-01');
    expect(dayAt(new Date('2026-11-01T01:30:00-04:00'), 2, NY)).toBe('2026-10-31');
    expect(dayAt(new Date('2026-11-01T01:30:00-05:00'), 2, NY)).toBe('2026-10-31');
  });
  it.each(['2026-03-05', '2026-10-29'])('a streak runs straight through the week of %s', (start) => {
    const seen = Array.from({ length: 7 }, (_, i) => dayAt(new Date(`${addDays(start, i)}T12:00:00-05:00`), 0, NY));
    expect(new Set(seen).size).toBe(7);
    const history = read(habit({ type: 'daily' }, start, days(start, 'xxxxxxx')), addDays(start, 6));
    expect(history.streak.at(-1)).toBe(7);
    expect(history.status).toHaveLength(7);
  });
});

describe('travel', () => {
  it('uses the calendar on the wall, and past checks stay where they were', () => {
    const instant = new Date('2026-05-14T22:00:00-04:00');
    expect(dayAt(instant, 0, NY)).toBe('2026-05-14');
    expect(dayAt(instant, 0, 'Asia/Tokyo')).toBe('2026-05-15');
    expect(dayAt(instant, 0, 'Pacific/Honolulu')).toBe('2026-05-14');
    const item = habit({ type: 'daily' }, '2026-05-10', days('2026-05-10', 'xxxxx'));
    const before = [...item.entries.keys()];
    // The same history read in Tokyo, where it is already tomorrow.
    const there = read(item, dayAt(instant, 0, 'Asia/Tokyo'));
    expect(there.streak.at(-1)).toBe(5);
    expect(there.due).toBe(true);
    expect([...item.entries.keys()]).toEqual(before);
  });
  it('keeps a check made ahead of the local day after flying west', () => {
    const item = habit({ type: 'daily' }, '2026-05-13', days('2026-05-13', 'xxx'));
    expect(read(item, '2026-05-14').total).toBe(2);
    expect(read(item, '2026-05-15').streak.at(-1)).toBe(3);
  });
});

it('does calendar arithmetic', () => {
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(weekdayOf(dayNumber('2026-12-27'))).toBe(0);
  expect(weekStartOf(dayNumber('2026-12-27'), 1)).toBe(dayNumber('2026-12-21'));
  expect(isDay('2026-02-30')).toBe(false);
  expect(untilNextDay(new Date(2026, 4, 14, 23, 59, 59), 0)).toBeLessThan(1500);
});
