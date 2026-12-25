import { SAMPLE, type SampleHabit } from '~/config/tendril';
import { addDays, dayNumber, weekdayOf, weekStartOf, type Day } from './dates';
import { hash, noise } from './random';
import type { Break, Entry, HabitRecord, Mark } from './types';

/** Builds the sample garden from the config, ending yesterday. */
export function sampleGarden(
  today: Day,
  weekStart = 0
): { habits: HabitRecord[]; breaks: Break[] } {
  const start = addDays(today, -SAMPLE.days);
  const holiday = {
    from: addDays(today, -SAMPLE.holiday.from),
    to: addDays(today, -SAMPLE.holiday.to)
  };
  const habits = SAMPLE.habits.map((plan, order) => ({
    id: `sample-${order + 1}`,
    name: plan.name,
    kind: plan.kind,
    goal: plan.goal ?? 1,
    unit: plan.unit ?? '',
    schedules: [{ from: start, schedule: plan.schedule }],
    species: plan.species,
    color: plan.color,
    start,
    order,
    archived: false,
    reminder: '09:00',
    entries: sampleEntries(plan, today, weekStart)
  }));
  return { habits, breaks: [{ id: 'sample-holiday', habitId: null, ...holiday }] };
}

function sampleEntries(plan: SampleHabit, today: Day, weekStart: number) {
  const seed = hash(plan.name);
  const end = dayNumber(today);
  const entries = new Map<Day, Entry>();
  const { schedule } = plan;
  let since = 0;
  let inWeek = 0;
  let week = -1;
  for (let ago = SAMPLE.days; ago >= 1; ago--) {
    const number = end - ago;
    const day = addDays(today, -ago);
    const chance = noise(seed, ago);
    const lean = plan.weekdays?.[weekdayOf(number)] ?? 1;
    const thisWeek = weekStartOf(number, weekStart);
    if (thisWeek !== week) {
      week = thisWeek;
      inWeek = 0;
    }
    since++;
    const away =
      ago <= SAMPLE.holiday.from && ago >= SAMPLE.holiday.to;
    const gap = plan.gaps?.some((item) => ago <= item.from && ago >= item.to);
    const asked =
      schedule.type === 'daily' ||
      (schedule.type === 'weekdays' && schedule.days.includes(weekdayOf(number))) ||
      (schedule.type === 'perWeek' && inWeek < schedule.times) ||
      (schedule.type === 'interval' && since >= schedule.days);
    const onStreak = plan.streak !== undefined && ago <= plan.streak;
    const did = asked && !away && !gap && (onStreak || chance < plan.keep * lean);
    const note = plan.notes?.find((item) => item.daysAgo === ago)?.text ?? '';

    let mark: Mark | null = null;
    if (did || (note && !away)) {
      mark = plan.goal
        ? { t: 'amount', n: Math.round(plan.goal * (1 + noise(seed + 1, ago) * 0.5)), goal: plan.goal }
        : { t: 'done' };
      since = 0;
      inWeek++;
    } else if (asked && !away && plan.kind === 'number' && chance < 0.96) {
      // Some days get partway there.
      mark = { t: 'amount', n: Math.round(plan.goal! * 0.4), goal: plan.goal! };
    } else if (asked && !away && plan.kind === 'avoid' && chance > 0.9) {
      mark = { t: 'slip' };
    }
    if (mark || note) entries.set(day, { mark, note });
  }
  return entries;
}
