import { LIMITS } from '~/config/tendril';
import { toCsv } from './csv';
import { addDays, isDay, type Day } from './dates';
import { describeSchedule } from './history';
import { isOp, type Op } from './registers';
import type { Break, Entry, Garden, Habit, HabitRecord, Preferences } from './types';

export type GardenFile = {
  format: 'tendril-garden';
  version: 1;
  exportedAt: string;
  preferences: Preferences;
  habits: (Habit & { entries: Record<Day, Entry> })[];
  breaks: Break[];
};

export function exportJson(garden: Garden, exportedAt: string): GardenFile {
  return {
    format: 'tendril-garden',
    version: 1,
    exportedAt,
    preferences: garden.preferences,
    habits: garden.habits.map((habit) => ({
      ...habit,
      entries: Object.fromEntries(
        [...habit.entries].sort(([a], [b]) => (a < b ? -1 : 1))
      )
    })),
    breaks: garden.breaks
  };
}

/** One tidy table: a row per habit, per day with something on it, and per break. */
export function exportCsv(garden: Garden): string {
  const rows: (string | number)[][] = [
    ['row', 'habit', 'date', 'until', 'status', 'amount', 'goal', 'unit', 'note', 'kind', 'schedule', 'species', 'color', 'archived']
  ];
  for (const habit of garden.habits) {
    rows.push([
      'habit', habit.name, habit.start, '', '', '', habit.goal, habit.unit, '', habit.kind,
      habit.schedules.map((step) => `${step.from}: ${describeSchedule(step.schedule)}`).join('; '),
      habit.species, habit.color, habit.archived ? 'yes' : 'no'
    ]);
    for (const [day, { mark, note }] of [...habit.entries].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const amount = mark?.t === 'amount' ? mark : null;
      rows.push([
        'day', habit.name, day, '',
        amount ? (amount.n >= amount.goal ? 'done' : 'partial') : mark?.t === 'skip' ? 'skipped' : mark?.t === 'slip' ? 'slipped' : mark ? 'done' : '',
        amount?.n ?? '', amount?.goal ?? '', amount ? habit.unit : '', note, '', '', '', '', ''
      ]);
    }
  }
  const names = new Map(garden.habits.map((habit) => [habit.id, habit.name]));
  for (const item of garden.breaks)
    rows.push([
      'break', item.habitId === null ? 'All habits' : (names.get(item.habitId) ?? ''),
      item.from, item.to, '', '', '', '', '', '', '', '', '', ''
    ]);
  return toCsv(rows);
}

export class ImportError extends Error {}

/** A file that was read and checked, waiting for a yes. */
export type ImportPlan = {
  source: 'Tendril' | 'Loop Habit Tracker';
  habits: { id: string; name: string; days: number; notes: number; from: Day | null; to: Day | null; exists: boolean }[];
  breaks: number;
  /** Values that didn't make sense and were left out. */
  dropped: number;
  /** Plain remarks about how the file was read. */
  remarks: string[];
  changes: Change[];
};
/** An operation before it has an id and a time. */
export type Change = Pick<Op, 'key' | 'field' | 'value'>;

const HABIT_FIELDS = [
  'name', 'kind', 'goal', 'unit', 'schedules', 'species', 'color', 'start', 'order', 'archived', 'reminder'
] as const satisfies readonly (keyof Habit)[];

export function habitChanges(habit: Habit): Change[] {
  return [
    ...HABIT_FIELDS.map((field) => ({ key: `habit:${habit.id}`, field, value: habit[field] })),
    { key: `habit:${habit.id}`, field: 'deleted', value: false }
  ];
}

export function entryChanges(habitId: string, day: Day, entry: Entry): Change[] {
  const key = `entry:${habitId}:${day}`;
  return [
    { key, field: 'mark', value: entry.mark },
    { key, field: 'note', value: entry.note }
  ];
}

export function breakChanges(item: Break): Change[] {
  const key = `break:${item.id}`;
  return [
    { key, field: 'habitId', value: item.habitId },
    { key, field: 'from', value: item.from },
    { key, field: 'to', value: item.to },
    { key, field: 'deleted', value: false }
  ];
}

const STAND_IN = { id: 'check', at: '00000000000000-00000-check' };

export function planImport(
  source: ImportPlan['source'],
  data: { habits: HabitRecord[]; breaks: Break[]; preferences?: Preferences },
  garden: Garden,
  remarks: string[] = []
): ImportPlan {
  const known = new Set(garden.habits.map((habit) => habit.id));
  let dropped = 0;
  const changes: Change[] = [];
  const keep = (items: Change[]) => {
    for (const item of items)
      if (isOp({ ...STAND_IN, ...item })) changes.push(item);
      else dropped++;
  };
  const habits = data.habits.map((habit) => {
    keep(habitChanges(habit));
    const days = [...habit.entries.keys()].filter(isDay).sort();
    let notes = 0;
    for (const [day, entry] of habit.entries) {
      if (entry.note) notes++;
      keep(
        entryChanges(habit.id, day, entry).filter(
          // Nothing to clear on a habit that isn't here yet.
          (item) => known.has(habit.id) || (item.value !== null && item.value !== '')
        )
      );
    }
    return {
      id: habit.id,
      name: habit.name,
      days: habit.entries.size,
      notes,
      from: days[0] ?? null,
      to: days.at(-1) ?? null,
      exists: known.has(habit.id)
    };
  });
  for (const item of data.breaks) keep(breakChanges(item));
  if (data.preferences)
    keep([
      { key: 'prefs', field: 'weekStart', value: data.preferences.weekStart },
      { key: 'prefs', field: 'dayEnd', value: data.preferences.dayEnd }
    ]);
  const total = garden.habits.length + habits.filter((habit) => !habit.exists).length;
  if (total > LIMITS.habits)
    throw new ImportError(
      `This file would bring the garden to ${total} habits, and a garden holds ${LIMITS.habits}. Delete some habits first, then import again.`
    );
  return { source, habits, breaks: data.breaks.length, dropped, remarks, changes };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function planJson(text: string, garden: Garden): ImportPlan {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw new ImportError('This file isn’t readable JSON. Pick a file that Tendril exported.');
  }
  if (!isObject(file) || file.format !== 'tendril-garden' || !Array.isArray(file.habits))
    throw new ImportError('This JSON file didn’t come from Tendril.');
  if (file.version !== 1)
    throw new ImportError('This file was made by a newer version of Tendril.');
  const habits: HabitRecord[] = [];
  let broken = 0;
  for (const item of file.habits as unknown[]) {
    if (!isObject(item) || typeof item.id !== 'string' || typeof item.name !== 'string') {
      broken++;
      continue;
    }
    const { entries, ...habit } = item;
    const days = new Map<Day, Entry>();
    if (isObject(entries))
      for (const [day, entry] of Object.entries(entries))
        if (isDay(day) && isObject(entry))
          days.set(day, { mark: (entry.mark ?? null) as Entry['mark'], note: String(entry.note ?? '') });
        else broken++;
    habits.push({ ...(habit as unknown as Habit), entries: days });
  }
  const breaks = Array.isArray(file.breaks) ? (file.breaks.filter(isObject) as unknown as Break[]) : [];
  const preferences = isObject(file.preferences) ? (file.preferences as unknown as Preferences) : undefined;
  const plan = planImport('Tendril', { habits, breaks, preferences }, garden);
  return { ...plan, dropped: plan.dropped + broken };
}

export const spanOf = (days: number, end: Day) => ({ from: addDays(end, -(days - 1)), to: end });
