import { addDays, dayFrom, dayNumber, formatMonthDay, WEEKDAYS, weekdayOf, type Day } from './dates';
import { currentSchedule, Status, type History } from './history';
import { isDone, type HabitRecord } from './types';

/** A week told in plain sentences. Everything is counted, nothing is guessed. */
export type WeekOfHabit = {
  habit: HabitRecord;
  history: History;
  done: number;
  asked: number;
  resting: boolean;
  /** Status for each of the 7 days; -1 before the habit began. */
  days: number[];
  before: number;
  after: number;
  notes: { day: Day; text: string }[];
};
export type Reflection = { from: Day; to: Day; habits: WeekOfHabit[]; sentences: string[] };

const list = (names: string[]) =>
  names.length < 2 ? (names[0] ?? '') : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;
const times = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function readWeek(habit: HabitRecord, history: History, from: number): WeekOfHabit | null {
  const days: number[] = [];
  let done = 0;
  let missed = 0;
  let rest = 0;
  const notes: WeekOfHabit['notes'] = [];
  for (let i = 0; i < 7; i++) {
    const index = from + i - history.start;
    const status = history.status[index];
    days.push(status ?? -1);
    if (status === Status.Done || status === Status.Extra) done++;
    if (status === Status.Rest) rest++;
    missed += history.missed[index] ?? 0;
    const text = habit.entries.get(dayFrom(from + i))?.note;
    if (text) notes.push({ day: dayFrom(from + i), text });
  }
  if (days.every((status) => status === -1)) return null;
  const at = (number: number) => history.strength[number - history.start] ?? 0;
  const last = Math.min(from + 6, history.start + history.status.length - 1);
  return {
    habit, history, done, asked: done + missed, resting: rest > 0 && done + missed === 0,
    days, before: at(from - 1), after: at(last), notes
  };
}

export function reflectOn(items: { habit: HabitRecord; history: History }[], weekFrom: Day): Reflection {
  const from = dayNumber(weekFrom);
  const habits = items.map(({ habit, history }) => readWeek(habit, history, from)).filter((item) => item !== null);
  const previous = items.map(({ habit, history }) => readWeek(habit, history, from - 7)).filter((item) => item !== null);
  const sum = (weeks: WeekOfHabit[], key: 'done' | 'asked') => weeks.reduce((total, week) => total + week[key], 0);
  const done = sum(habits, 'done');
  const asked = sum(habits, 'asked');
  const sentences: string[] = [];

  if (habits.length && habits.every((week) => week.resting)) {
    sentences.push('The whole garden was on a break. Nothing was lost.');
  } else if (asked) {
    const change = done - sum(previous, 'done');
    const hadBreak = previous.length > 0 && previous.every((week) => week.resting);
    sentences.push(
      `You did ${done} of ${asked} things you planned${
        !sum(previous, 'asked') ? (hadBreak ? ', in your first week back' : '') : change === 0 ? ', the same as the week before' : `, ${Math.abs(change)} ${change > 0 ? 'more' : 'fewer'} than the week before`
      }.`
    );
    const active = habits.filter((week) => week.asked > 0);
    const complete = active.filter((week) => week.done >= week.asked);
    if (complete.length === active.length && active.length > 1) sentences.push('Every habit met its goal.');
    else if (complete.length > 3) sentences.push(`${complete.length} of ${active.length} habits met their goal.`);
    else if (complete.length) sentences.push(`${list(complete.map((week) => week.habit.name))} met ${complete.length === 1 ? 'its' : 'their'} goal.`);
    const hardest = active.filter((week) => week.done < week.asked).sort((a, b) => a.done / a.asked - b.done / b.asked)[0];
    if (hardest)
      sentences.push(
        `${hardest.habit.name} had the hardest week, with ${hardest.done} of ${hardest.asked}. Its strength went from ${Math.round(hardest.before)} to ${Math.round(hardest.after)}.`
      );
    const climb = active.filter((week) => week !== hardest).sort((a, b) => b.after - b.before - (a.after - a.before))[0];
    if (climb && climb.after - climb.before >= 3)
      sentences.push(`${climb.habit.name} gained the most strength, from ${Math.round(climb.before)} to ${Math.round(climb.after)}.`);
    const perDay = Array.from({ length: 7 }, (_, i) => habits.filter((week) => week.days[i] === Status.Done || week.days[i] === Status.Extra).length);
    const best = Math.max(...perDay);
    const bestDays = perDay.flatMap((count, i) => (count === best ? [WEEKDAYS[weekdayOf(from + i)]!] : []));
    if (best > 1 && bestDays.length === 1) sentences.push(`${bestDays[0]} was the fullest day, with ${times(best, 'habit')} done.`);
  } else if (habits.length) sentences.push('Nothing was planned this week.');

  return { from: weekFrom, to: addDays(weekFrom, 6), habits, sentences };
}

/** How often each weekday worked out, Sunday first. Null without any asks. */
export function weekdayRates(habit: HabitRecord, history: History): { rate: number | null; done: number; asked: number }[] {
  const weekly = currentSchedule(habit).type === 'perWeek';
  return Array.from({ length: 7 }, (_, weekday) => {
    let done = 0;
    let asked = 0;
    for (let i = 0; i < history.status.length; i++) {
      if (weekdayOf(history.start + i) !== weekday) continue;
      const status = history.status[i];
      const did = status === Status.Done || status === Status.Extra;
      if (did) done++;
      // Any day can carry a weekly goal, so each one that passed counts.
      if (did || status === Status.Missed || (weekly && status === Status.Off)) asked++;
    }
    return { rate: asked ? done / asked : null, done, asked };
  });
}

/** Months with completed days and the strength at the end, for the data table. */
export function monthly(habit: HabitRecord, history: History, from: Day, to: Day): { month: string; done: number; strength: number }[] {
  const months: { month: string; done: number; strength: number }[] = [];
  for (let number = Math.max(dayNumber(from), history.start); number <= dayNumber(to); number++) {
    const day = dayFrom(number);
    const month = day.slice(0, 7);
    if (months.at(-1)?.month !== month) months.push({ month, done: 0, strength: 0 });
    const item = months.at(-1)!;
    if (isDone(habit.entries.get(day)?.mark)) item.done++;
    item.strength = Math.round(history.strength[number - history.start] ?? item.strength);
  }
  return months;
}

export const weekLabel = (from: Day) => `${formatMonthDay(from)} to ${formatMonthDay(addDays(from, 6))}`;
