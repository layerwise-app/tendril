import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { Schedule } from '~/config/tendril';
import { addDays, dayNumber, type Day } from '~/core/dates';
import { readHistory, type History } from '~/core/history';
import { Clock, type Op } from '~/core/registers';
import type { Change } from '~/core/exchange';
import type { Break, Entry, HabitRecord, Mark } from '~/core/types';
import type { Batch } from '~/server/garden';

export const done: Mark = { t: 'done' };
export const skip: Mark = { t: 'skip' };

export function habit(
  schedule: Schedule,
  start: Day,
  marks: Record<Day, Mark> = {},
  extra: Partial<HabitRecord> = {}
): HabitRecord {
  return {
    id: 'habit-1',
    name: 'Test',
    kind: 'check',
    goal: 1,
    unit: '',
    schedules: [{ from: start, schedule }],
    species: 'lanternwort',
    color: 'poppy',
    start,
    order: 0,
    archived: false,
    reminder: '09:00',
    entries: new Map<Day, Entry>(
      Object.entries(marks).map(([day, mark]) => [day, { mark, note: '' }])
    ),
    ...extra
  };
}

/** Marks from a picture: `x` done, `s` skipped, anything else empty. */
export function days(start: Day, picture: string): Record<Day, Mark> {
  const marks: Record<Day, Mark> = {};
  [...picture].forEach((char, i) => {
    if (char === 'x') marks[addDays(start, i)] = done;
    if (char === 's') marks[addDays(start, i)] = skip;
  });
  return marks;
}

export const read = (
  item: HabitRecord,
  today: Day,
  breaks: Break[] = [],
  weekStart: 0 | 1 | 6 = 1
): History => readHistory(item, breaks, { weekStart, dayEnd: 0 }, today);

export const on = (history: History, day: Day) => dayNumber(day) - history.start;

/** A device that writes operations with its own clock. */
export function device(name: string, time: { now: number }) {
  const clock = new Clock(name, () => time.now);
  let count = 0;
  return {
    clock,
    ops: (changes: Change[]): Op[] =>
      changes.map((change) => ({ ...change, id: `${name}-${count++}`, at: clock.next() }))
  };
}

/** The real migrations in an in-memory database, with D1's batch behavior. */
export function database() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const folder of readdirSync('drizzle').sort())
    if (/^\d+_/.test(folder))
      db.exec(readFileSync(`drizzle/${folder}/migration.sql`, 'utf8'));
  const batch: Batch = async (statements) => {
    db.exec('BEGIN');
    try {
      const results = statements.map(({ sql, params }) => {
        const named = Object.fromEntries(params.map((value, i) => [`?${i + 1}`, value]));
        return db.prepare(sql).all(named) as Record<string, unknown>[];
      });
      db.exec('COMMIT');
      return results;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  const addUser = (id: string) =>
    db
      .prepare('INSERT INTO user (id, name, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, 1, 0, 0)')
      .run(id, id, `${id}@example.com`);
  const count = (table: string, userId: string) =>
    Number(
      (db.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${table === 'user' ? 'id' : 'user_id'} = ?`).get(userId) as { n: number }).n
    );
  return { db, batch, addUser, count };
}
