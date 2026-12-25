import type {
  ColorId,
  HabitKind,
  Schedule,
  SpeciesId
} from '~/config/tendril';
import type { Day } from './dates';

/** A schedule and the first day it applies. Changing it never rewrites the past. */
export type ScheduleStep = { from: Day; schedule: Schedule };

export type Habit = {
  id: string;
  name: string;
  kind: HabitKind;
  /** Amount for numbers, minutes for timers, 1 otherwise. */
  goal: number;
  unit: string;
  schedules: ScheduleStep[];
  species: SpeciesId;
  color: ColorId;
  start: Day;
  order: number;
  archived: boolean;
  /** `HH:MM` for the calendar reminder. */
  reminder: string;
};

/**
 * What one day holds. An amount keeps the goal it was measured against, so
 * raising a goal later never undoes a day that was already complete.
 */
export type Mark =
  | { t: 'done' }
  | { t: 'skip' }
  | { t: 'slip' }
  | { t: 'amount'; n: number; goal: number };

export type Entry = { mark: Mark | null; note: string };

/** Dates off, for 1 habit or for all of them. Both ends count. */
export type Break = { id: string; habitId: string | null; from: Day; to: Day };

export type Preferences = { weekStart: 0 | 1 | 6; dayEnd: number };

export type HabitRecord = Habit & { entries: ReadonlyMap<Day, Entry> };

export type Garden = {
  habits: HabitRecord[];
  breaks: Break[];
  preferences: Preferences;
};

export const isDone = (mark: Mark | null | undefined): boolean =>
  mark?.t === 'done' || (mark?.t === 'amount' && mark.n >= mark.goal);
