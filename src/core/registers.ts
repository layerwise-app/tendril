import {
  DEFAULTS,
  FLOWER_COLORS,
  LIMITS,
  SPECIES,
  type Schedule
} from '~/config/tendril';
import { isDay, type Day } from './dates';
import type {
  Break,
  Entry,
  Garden,
  Habit,
  HabitRecord,
  Mark,
  Preferences,
  ScheduleStep
} from './types';

/**
 * Every change is 1 small operation: "this field of this thing now has this
 * value". The newest operation for a field wins, so operations can arrive
 * twice, late, or in any order and every device ends up with the same garden.
 */
export type Op = {
  /** Unique, so resending is safe. */
  id: string;
  /** `habit:<id>`, `entry:<habitId>:<day>`, `break:<id>`, or `prefs`. */
  key: string;
  field: string;
  value: unknown;
  /** Hybrid clock stamp; compares as text. */
  at: string;
};

export type Register = { value: unknown; at: string; id: string };
/** key → field → newest value */
export type Registers = Map<string, Map<string, Register>>;

export const registerWins = (
  next: { at: string; id: string },
  current: { at: string; id: string } | undefined
): boolean =>
  !current ||
  next.at > current.at ||
  (next.at === current.at && next.id > current.id);

/** Applies an operation. Returns false when a newer value is already there. */
export function applyOp(registers: Registers, op: Op): boolean {
  let fields = registers.get(op.key);
  if (!fields) registers.set(op.key, (fields = new Map()));
  if (!registerWins(op, fields.get(op.field))) return false;
  fields.set(op.field, { value: op.value, at: op.at, id: op.id });
  return true;
}

export function opsOf(registers: Registers): Op[] {
  const ops: Op[] = [];
  for (const [key, fields] of registers)
    for (const [field, item] of fields)
      ops.push({ id: item.id, key, field, value: item.value, at: item.at });
  return ops;
}

/**
 * Hybrid logical clock: wall time, a counter, and the device. It never goes
 * backward and moves past every stamp it has seen, so an edit made after
 * reading another device's edit always wins over it, even if clocks disagree.
 */
export class Clock {
  private last = 0;
  private count = 0;
  constructor(
    readonly device: string,
    private readonly now: () => number = Date.now
  ) {}

  next(): string {
    const time = this.now();
    if (time > this.last) {
      this.last = time;
      this.count = 0;
    } else this.count++;
    return `${String(this.last).padStart(14, '0')}-${this.count
      .toString(36)
      .padStart(5, '0')}-${this.device}`;
  }

  see(at: string) {
    const time = Number(at.slice(0, 14));
    const count = parseInt(at.slice(15, 20), 36);
    if (time > this.last) {
      this.last = time;
      this.count = count;
    } else if (time === this.last && count > this.count) this.count = count;
  }
}

export const STAMP = /^\d{14}-[0-9a-z]{5}-[0-9a-z]{4,16}$/;
const ID = /^[0-9A-Za-z_-]{1,64}$/;

/* ---- Validation, shared by the server, the importer, and the device ---- */

const text = (max: number, min = 0) => (value: unknown) =>
  typeof value === 'string' &&
  value.length <= max &&
  value.trim().length >= min;
const oneOf = (values: readonly unknown[]) => (value: unknown) =>
  values.includes(value);
const whole = (min: number, max: number) => (value: unknown) =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
const amount = (value: unknown) =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= LIMITS.amount;
const flag = (value: unknown) => typeof value === 'boolean';
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function isSchedule(value: unknown): value is Schedule {
  if (!record(value)) return false;
  switch (value.type) {
    case 'daily':
      return true;
    case 'weekdays':
      return (
        Array.isArray(value.days) &&
        value.days.length > 0 &&
        value.days.length <= 7 &&
        new Set(value.days).size === value.days.length &&
        value.days.every(whole(0, 6))
      );
    case 'perWeek':
      return whole(1, 7)(value.times);
    case 'interval':
      return whole(1, LIMITS.interval)(value.days);
    default:
      return false;
  }
}

export function isMark(value: unknown): value is Mark {
  if (!record(value)) return false;
  if (value.t === 'done' || value.t === 'skip' || value.t === 'slip') return true;
  return (
    value.t === 'amount' &&
    amount(value.n) &&
    amount(value.goal) &&
    (value.goal as number) > 0
  );
}

const isSteps = (value: unknown): value is ScheduleStep[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.length <= 200 &&
  value.every((step) => record(step) && isDay(step.from) && isSchedule(step.schedule));

const FIELDS: Record<string, Record<string, (value: unknown) => boolean>> = {
  habit: {
    name: text(LIMITS.name, 1),
    kind: oneOf(['check', 'number', 'timer', 'avoid']),
    goal: (value) => amount(value) && (value as number) > 0,
    unit: text(LIMITS.unit),
    schedules: isSteps,
    species: oneOf(SPECIES.map((item) => item.id)),
    color: oneOf(FLOWER_COLORS.map((item) => item.id)),
    start: isDay,
    order: (value) => typeof value === 'number' && Number.isFinite(value),
    archived: flag,
    reminder: (value) =>
      typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value),
    deleted: flag
  },
  entry: {
    mark: (value) => value === null || isMark(value),
    note: text(LIMITS.note)
  },
  break: {
    habitId: (value) => value === null || (typeof value === 'string' && ID.test(value)),
    from: isDay,
    to: isDay,
    deleted: flag
  },
  prefs: {
    weekStart: oneOf([0, 1, 6]),
    dayEnd: whole(0, 6)
  }
};

/** The habit a key belongs to, or an empty string. */
export const habitOfKey = (key: string): string =>
  key.startsWith('entry:') || key.startsWith('habit:')
    ? key.split(':')[1]!
    : '';

export function isOp(value: unknown): value is Op {
  if (!record(value)) return false;
  const { id, key, field, at } = value;
  if (typeof id !== 'string' || !ID.test(id)) return false;
  if (typeof at !== 'string' || !STAMP.test(at)) return false;
  if (typeof key !== 'string' || typeof field !== 'string') return false;
  const [entity, first, second, ...more] = key.split(':');
  if (more.length || !Object.hasOwn(FIELDS, entity!)) return false;
  const validKey =
    entity === 'prefs'
      ? first === undefined
      : first !== undefined &&
        ID.test(first) &&
        (entity === 'entry' ? isDay(second) : second === undefined);
  const fields = FIELDS[entity!]!;
  return validKey && Object.hasOwn(fields, field) && fields[field]!(value.value);
}

/* ---- Reading the garden out of the registers ---- */

const HABIT_DEFAULTS: Omit<Habit, 'id'> = {
  name: 'Untitled habit',
  kind: 'check',
  goal: 1,
  unit: '',
  schedules: [{ from: '1970-01-01', schedule: { type: 'daily' } }],
  species: 'lanternwort',
  color: 'poppy',
  start: '9999-12-31',
  order: 0,
  archived: false,
  reminder: DEFAULTS.reminderTime
};

export function readHabit(
  id: string,
  fields: Map<string, Register> | undefined
): Habit | null {
  // A name arrives with every new habit; without one there is nothing to show.
  if (!fields?.has('name') || fields.get('deleted')?.value === true) return null;
  const habit = { ...HABIT_DEFAULTS, id } as Record<string, unknown>;
  for (const field of Object.keys(HABIT_DEFAULTS)) {
    const item = fields.get(field);
    if (item) habit[field] = item.value;
  }
  return habit as unknown as Habit;
}

export const readEntry = (fields: Map<string, Register>): Entry => ({
  mark: (fields.get('mark')?.value ?? null) as Mark | null,
  note: (fields.get('note')?.value ?? '') as string
});

export function readBreaks(registers: Registers): Break[] {
  const breaks: Break[] = [];
  for (const [key, fields] of registers) {
    if (!key.startsWith('break:') || fields.get('deleted')?.value === true) continue;
    const from = fields.get('from')?.value as Day | undefined;
    const to = fields.get('to')?.value as Day | undefined;
    if (!from || !to || to < from) continue;
    breaks.push({
      id: key.slice(6),
      habitId: (fields.get('habitId')?.value ?? null) as string | null,
      from,
      to
    });
  }
  return breaks.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.id < b.id ? -1 : 1));
}

export function readPreferences(registers: Registers): Preferences {
  const fields = registers.get('prefs');
  return {
    weekStart: (fields?.get('weekStart')?.value ?? DEFAULTS.weekStart) as 0 | 1 | 6,
    dayEnd: (fields?.get('dayEnd')?.value ?? DEFAULTS.dayEnd) as number
  };
}

export const byOrder = (a: Habit, b: Habit) =>
  a.order - b.order || (a.id < b.id ? -1 : 1);

export function readGarden(registers: Registers): Garden {
  const entries = new Map<string, Map<Day, Entry>>();
  const habits: HabitRecord[] = [];
  for (const [key, fields] of registers) {
    if (!key.startsWith('entry:')) continue;
    const [, habitId, day] = key.split(':') as [string, string, Day];
    const entry = readEntry(fields);
    if (!entry.mark && !entry.note) continue;
    let days = entries.get(habitId);
    if (!days) entries.set(habitId, (days = new Map()));
    days.set(day, entry);
  }
  for (const [key, fields] of registers) {
    if (!key.startsWith('habit:')) continue;
    const habit = readHabit(key.slice(6), fields);
    if (habit) habits.push({ ...habit, entries: entries.get(habit.id) ?? new Map() });
  }
  return {
    habits: habits.sort(byOrder),
    breaks: readBreaks(registers),
    preferences: readPreferences(registers)
  };
}
