import { GROWTH, type Schedule } from '~/config/tendril';
import { dayNumber, weekdayOf, weekStartOf } from './dates';
import {
  isDone,
  type Break,
  type HabitRecord,
  type Preferences
} from './types';

/** What a day turned out to be. */
export const Status = {
  /** Not scheduled, nothing done. Counts neither for nor against. */
  Off: 0,
  /** Done, and it was asked for. */
  Done: 1,
  /** Scheduled and not done. */
  Missed: 2,
  /** Skipped, or inside a break. */
  Rest: 3,
  /** Scheduled for today and still open. */
  Open: 4,
  /** Done on a day that didn't ask for it. The plant still grows. */
  Extra: 5
} as const;
export type Status = (typeof Status)[keyof typeof Status];

export type History = {
  /** Day number of index 0. */
  start: number;
  status: Uint8Array;
  /** Strength from 0 to 100 at the end of each day. */
  strength: Float32Array;
  /** Streak at the end of each day, in days, or weeks for weekly goals. */
  streak: Uint16Array;
  /** Occasions that counted against, by day. Weekly goals settle on the last day. */
  missed: Uint8Array;
  /** How many times a week the schedule asked for, by day. */
  rate: Float32Array;
  longest: number;
  total: number;
  /** Whether the last day still wants something. */
  due: boolean;
  /** For weekly goals: how many are done and asked for in the last week. */
  week: { done: number; quota: number } | null;
};

export const timesPerWeek = (schedule: Schedule): number =>
  schedule.type === 'daily'
    ? 7
    : schedule.type === 'weekdays'
      ? Math.max(1, schedule.days.length)
      : schedule.type === 'perWeek'
        ? schedule.times
        : 7 / schedule.days;

/** How much of the remaining distance 1 scheduled day covers. */
export const strengthStep = (schedule: Schedule): number =>
  1 -
  Math.pow(
    0.5,
    1 / (GROWTH.strengthHalfLife * Math.sqrt(timesPerWeek(schedule) / 7))
  );

/**
 * Walks a habit's days once, from its first day through `today`.
 * Nothing in here reads a clock or a time zone.
 */
export function readHistory(
  habit: HabitRecord,
  breaks: readonly Break[],
  preferences: Preferences,
  today: string
): History {
  const end = dayNumber(today);
  let start = Math.min(dayNumber(habit.start), end);
  const done = new Map<number, true>();
  const skip = new Map<number, true>();
  for (const [day, entry] of habit.entries) {
    if (!entry.mark) continue;
    const number = dayNumber(day);
    if (number > end) continue;
    if (isDone(entry.mark)) {
      done.set(number, true);
      // Checking an earlier day means the habit was already going.
      if (number < start) start = number;
    } else if (entry.mark.t === 'skip') skip.set(number, true);
  }

  const length = end - start + 1;
  const rest = new Uint8Array(length);
  for (const item of breaks) {
    if (item.habitId !== null && item.habitId !== habit.id) continue;
    const from = Math.max(dayNumber(item.from), start);
    const to = Math.min(dayNumber(item.to), end);
    for (let n = from; n <= to; n++) rest[n - start] = 1;
  }
  for (const n of skip.keys()) if (n >= start) rest[n - start] = 1;

  const steps = habit.schedules
    .map((step) => ({ from: dayNumber(step.from), schedule: step.schedule }))
    .sort((a, b) => a.from - b.from);
  const fallback: Schedule = { type: 'daily' };

  const status = new Uint8Array(length);
  const strength = new Float32Array(length);
  const streaks = new Uint16Array(length);
  const missed = new Uint8Array(length);
  const rate = new Float32Array(length);
  let level = 0;
  let streak = 0;
  let longest = 0;
  let total = 0;
  let due = false;
  let week: History['week'] = null;

  let stepIndex = 0;
  let schedule = steps[0]?.schedule ?? fallback;
  let pull = strengthStep(schedule);
  let nextDue = start;
  // When an overdue interval counts against: on the day itself, then once
  // more for every further interval, not once for every late day.
  let nextMiss = start;
  // The running week for "times a week".
  let weekDone = 0;
  let weekOpen = 0;
  let weekMet = false;
  const quotaFor = (open: number, times: number) =>
    // Days off, and days before the habit existed, shrink the week's goal.
    open === 0
      ? 0
      : Math.min(open, Math.max(1, Math.round((times * open) / 7)));

  const hit = () => {
    level += (100 - level) * pull;
  };
  const miss = (index: number, count = 1) => {
    for (let i = 0; i < count; i++) level -= level * pull;
    missed[index] = count;
  };

  for (let index = 0; index < length; index++) {
    const number = start + index;
    const isToday = number === end;
    while (stepIndex + 1 < steps.length && steps[stepIndex + 1]!.from <= number) {
      stepIndex++;
      const next = steps[stepIndex]!.schedule;
      // A streak in weeks can't carry on as a streak in days, or back.
      if ((next.type === 'perWeek') !== (schedule.type === 'perWeek')) {
        streak = 0;
        weekDone = weekOpen = 0;
        weekMet = false;
      }
      schedule = next;
      pull = strengthStep(schedule);
      if (schedule.type === 'interval') nextDue = nextMiss = number;
    }

    const didIt = done.has(number);
    const resting = rest[index] === 1;
    rate[index] = timesPerWeek(schedule);
    if (didIt) total++;
    due = false;
    week = null;

    if (schedule.type === 'perWeek') {
      const position = number - weekStartOf(number, preferences.weekStart);
      if (position === 0) {
        weekDone = weekOpen = 0;
        weekMet = false;
      }
      if (!resting || didIt) weekOpen++;
      const daysLeft = 6 - position;
      const quota = quotaFor(weekOpen + daysLeft, schedule.times);
      if (didIt) {
        weekDone++;
        if (weekDone <= quota) hit();
        status[index] = weekDone <= quota ? Status.Done : Status.Extra;
      } else {
        status[index] = resting ? Status.Rest : Status.Off;
      }
      if (!weekMet && quota > 0 && weekDone >= quota) {
        weekMet = true;
        streak++;
      }
      if (daysLeft === 0 && !isToday) {
        const short = quota - weekDone;
        if (short > 0) {
          miss(index, short);
          streak = 0;
          if (!didIt && !resting) status[index] = Status.Missed;
        }
      }
      if (isToday) {
        week = { done: weekDone, quota };
        due = !didIt && !resting && weekDone < quota;
        if (due) status[index] = Status.Open;
      }
    } else {
      const asked =
        schedule.type === 'daily'
          ? true
          : schedule.type === 'weekdays'
            ? schedule.days.includes(weekdayOf(number))
            : number >= nextDue;
      if (didIt) {
        // "Every 3 days" is met by doing it any time within the 3 days.
        const counts = asked || schedule.type === 'interval';
        status[index] = counts ? Status.Done : Status.Extra;
        if (counts) {
          hit();
          streak++;
        }
        if (schedule.type === 'interval')
          nextDue = nextMiss = number + schedule.days;
      } else if (resting) {
        status[index] = Status.Rest;
        if (schedule.type === 'interval' && number >= nextDue)
          nextDue = nextMiss = number + 1;
      } else if (asked) {
        if (isToday) {
          status[index] = Status.Open;
          due = true;
        } else if (schedule.type !== 'interval' || number >= nextMiss) {
          status[index] = Status.Missed;
          miss(index);
          streak = 0;
          if (schedule.type === 'interval') nextMiss = number + schedule.days;
        }
      }
    }

    if (streak > longest) longest = streak;
    strength[index] = level;
    streaks[index] = streak;
  }

  return {
    start,
    status,
    strength,
    streak: streaks,
    missed,
    rate,
    longest,
    total,
    due,
    week
  };
}

export const scheduleOn = (habit: HabitRecord, day: string): Schedule => {
  let found: Schedule = habit.schedules[0]?.schedule ?? { type: 'daily' };
  let best = '';
  for (const step of habit.schedules)
    if (step.from <= day && step.from >= best) {
      best = step.from;
      found = step.schedule;
    }
  return found;
};

export const currentSchedule = (habit: HabitRecord): Schedule =>
  scheduleOn(habit, '9999-12-31');

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_FULL = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

export function describeSchedule(schedule: Schedule): string {
  switch (schedule.type) {
    case 'daily':
      return 'Every day';
    case 'weekdays': {
      const days = [...schedule.days].sort();
      if (days.length === 7) return 'Every day';
      if (days.join() === '1,2,3,4,5') return 'Weekdays';
      if (days.join() === '0,6') return 'Weekends';
      if (days.length === 1) return DAY_FULL[days[0]!]!;
      return days.map((day) => DAY_NAMES[day]).join(', ');
    }
    case 'perWeek':
      return schedule.times === 1 ? '1 time a week' : `${schedule.times} times a week`;
    case 'interval':
      return schedule.days === 1 ? 'Every day' : `Every ${schedule.days} days`;
  }
}

/** The same, for the middle of a sentence. Names of days keep their capital. */
export const scheduleInText = (schedule: Schedule): string =>
  describeSchedule(schedule).replace(/^(Every|Weekdays|Weekends)/, (word) => word.toLowerCase());

/** What a streak counts: days, weeks, or times for habits with days between. */
export const streakUnit = (schedule: Schedule): 'day' | 'week' | 'time' =>
  schedule.type === 'daily' ? 'day' : schedule.type === 'perWeek' ? 'week' : 'time';

/** The formula in 2 plain sentences. `GROWTH.strengthHalfLife` sets the pace. */
export const STRENGTH_EXPLAINED = `Each scheduled day you do moves strength a small step toward 100, and each one you miss moves it the same share of the way back toward 0. For a daily habit that step is about ${Math.round(strengthStep({ type: 'daily' }) * 100)} percent of the remaining distance, so 1 missed day costs a little and never resets it.`;
