import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { LIMITS } from '~/config/tendril';
import { csvCell, parseCsv } from '~/core/csv';
import { breakChanges, entryChanges, exportCsv, exportJson, habitChanges, ImportError, planJson, type Change } from '~/core/exchange';
import { habitCalendar, spreadDays } from '~/core/ics';
import { loopSchedule, planLoop, unzipCsv } from '~/core/loop';
import { applyOp, readGarden, type Registers } from '~/core/registers';
import { sampleGarden } from '~/core/sample';
import type { Garden } from '~/core/types';
import { device, habit } from './helpers';

const TODAY = '2026-12-26';
const EMPTY: Garden = { habits: [], breaks: [], preferences: { weekStart: 0, dayEnd: 0 } };
const plant = (changes: Change[]) => {
  const registers: Registers = new Map();
  for (const op of device('dev0', { now: 1_770_000_000_000 }).ops(changes)) applyOp(registers, op);
  return readGarden(registers);
};
const sample = () => {
  const { habits, breaks } = sampleGarden(TODAY);
  return plant([
    ...habits.flatMap((item) => [...habitChanges(item), ...[...item.entries].flatMap(([day, entry]) => entryChanges(item.id, day, entry))]),
    ...breaks.flatMap(breakChanges),
    { key: 'prefs', field: 'weekStart', value: 1 },
    { key: 'prefs', field: 'dayEnd', value: 3 }
  ]);
};

describe('Tendril files', () => {
  it('export then import gives an equal garden', () => {
    const garden = sample();
    expect(garden.habits).toHaveLength(7);
    const text = JSON.stringify(exportJson(garden, '2026-12-26T10:00:00Z'));
    const plan = planJson(text, EMPTY);
    expect(plan.dropped).toBe(0);
    expect(plan.habits.every((item) => !item.exists)).toBe(true);
    const restored = plant(plan.changes);
    expect(restored).toEqual(garden);
    expect(JSON.stringify(exportJson(restored, '2026-12-26T10:00:00Z'))).toBe(text);
  });
  it('shows what is already here and leaves out what makes no sense', () => {
    const garden = sample();
    const file = exportJson(garden, '');
    const text = JSON.stringify(file).replace('"species":"fanfoot"', '"species":"dragon"');
    const plan = planJson(text, garden);
    expect(plan.dropped).toBe(1);
    expect(plan.habits.every((item) => item.exists)).toBe(true);
  });
  it('explains files it cannot read', () => {
    expect(() => planJson('nope', EMPTY)).toThrow(ImportError);
    expect(() => planJson('{"a":1}', EMPTY)).toThrow('didn’t come from Tendril');
    const many = { ...exportJson(sample(), ''), habits: Array.from({ length: LIMITS.habits + 1 }, (_, i) => ({ ...sample().habits[0], entries: {}, id: `h${i}` })) };
    expect(() => planJson(JSON.stringify(many), EMPTY)).toThrow('holds 50');
  });
  it('makes spreadsheet formulas harmless', () => {
    for (const evil of ['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', ' =1', '=HYPERLINK("http://x","y")'])
      expect(parseCsv(`${csvCell(evil)},b`)[0]![0]).toBe(`'${evil}`);
    expect(csvCell('Read, daily')).toBe('"Read, daily"');
    const garden = sample();
    garden.habits[0] = { ...garden.habits[0]!, name: '=cmd|calc' };
    const rows = parseCsv(exportCsv(garden));
    expect(rows.flat().some((cell) => /^[=+@]/.test(cell))).toBe(false);
    expect(rows.filter((row) => row[0] === 'habit')).toHaveLength(7);
    expect(rows.filter((row) => row[0] === 'day')).toHaveLength(garden.habits.reduce((sum, item) => sum + item.entries.size, 0));
    expect(rows.filter((row) => row[0] === 'break')).toHaveLength(1);
  });
});

describe('Loop Habit Tracker', () => {
  const HABITS = `Position,Name,Type,Question,Description,FrequencyNumerator,FrequencyDenominator,Color,Unit,Target Type,Target Value,Archived?
001,Meditate,YES_NO,Did you?,,1,1,#FF8F00,,,,false
002,"Run, slowly",NUMERICAL,How far?,,3,7,#E64A19,miles,AT_LEAST,2.0,false
003,Water plants,YES_NO,,,1,3,#00897B,,,,true
`;
  const WIDE = `Date,Meditate,Run, slowly,Water plants,
2026-12-25,YES_MANUAL,2500,YES_MANUAL,
2026-12-24,NO,1000,YES_AUTO,
2026-12-23,SKIP,UNKNOWN,UNKNOWN,
`;
  const FOLDER = 'Date,Value,Notes\n2026-12-25,YES_MANUAL,"Calm, finally"\n2026-12-24,NO,\n';

  it('reads the shared checkmarks file', () => {
    const plan = planLoop([{ name: 'Habits.csv', text: HABITS }, { name: 'Checkmarks.csv', text: WIDE }], EMPTY, TODAY);
    const [meditate, run, water] = plant(plan.changes).habits;
    expect(meditate!.entries.get('2026-12-25')!.mark).toEqual({ t: 'done' });
    expect(meditate!.entries.get('2026-12-23')!.mark).toEqual({ t: 'skip' });
    expect(run!.name).toBe('Run, slowly');
    expect(run!.schedules[0]!.schedule).toEqual({ type: 'perWeek', times: 3 });
    expect(run!.entries.get('2026-12-24')!.mark).toEqual({ t: 'amount', n: 1, goal: 2 });
    expect(water!.schedules[0]!.schedule).toEqual({ type: 'interval', days: 3 });
    expect(water!.archived).toBe(true);
    // Loop filled this one in by itself, so it isn't something that was done.
    expect(water!.entries.has('2026-12-24')).toBe(false);
    expect(plan.remarks[0]).toContain('1 day');
  });
  it('prefers the folders in the zip, which hold notes', async () => {
    const zip = makeZip({ 'Habits.csv': HABITS, 'Checkmarks.csv': WIDE, '001 Meditate/Checkmarks.csv': FOLDER, '001 Meditate/Scores.csv': 'Date,Score\n' });
    const files = await unzipCsv(zip);
    expect(files.map((file) => file.name)).toHaveLength(3);
    const plan = planLoop(files, EMPTY, TODAY);
    const [meditate] = plant(plan.changes).habits;
    expect(meditate!.name).toBe('Meditate');
    expect(meditate!.entries.get('2026-12-25')!.note).toBe('Calm, finally');
    expect(meditate!.color).toBe('clementine');
  });
  it('gives the same ids each time, so a second import adds nothing', () => {
    const files = [{ name: 'Habits.csv', text: HABITS }, { name: 'Checkmarks.csv', text: WIDE }];
    const garden = plant(planLoop(files, EMPTY, TODAY).changes);
    expect(planLoop(files, garden, TODAY).habits.every((item) => item.exists)).toBe(true);
  });
  it('maps frequencies and rejects other files', async () => {
    expect(loopSchedule(7, 7)).toEqual({ type: 'daily' });
    expect(loopSchedule(10, 30)).toEqual({ type: 'perWeek', times: 2 });
    expect(() => planLoop([{ name: 'bank.csv', text: 'a,b\n1,2\n' }], EMPTY, TODAY)).toThrow(ImportError);
    await expect(unzipCsv(new ArrayBuffer(40))).rejects.toThrow('damaged');
  });
});

describe('calendar reminders', () => {
  const now = new Date('2026-12-26T10:00:00Z');
  it('repeats on the habit’s schedule, starting on a day that has it', () => {
    const sunday = habitCalendar(habit({ type: 'weekdays', days: [0] }, TODAY, {}, { name: 'Call Dad; ask, listen', reminder: '18:30' }), TODAY, now);
    expect(sunday).toContain('DTSTART:20261227T183000\r\n');
    expect(sunday).toContain('RRULE:FREQ=WEEKLY;BYDAY=SU\r\n');
    expect(sunday).toContain('SUMMARY:Call Dad\\; ask\\, listen\r\n');
    expect(habitCalendar(habit({ type: 'interval', days: 3 }, TODAY), TODAY, now)).toContain('FREQ=DAILY;INTERVAL=3');
    expect(spreadDays(3)).toEqual([1, 3, 5]);
  });
  it('folds long lines at 75 bytes and cannot be broken by a line break', () => {
    const text = habitCalendar(habit({ type: 'daily' }, TODAY, {}, { name: 'Ä'.repeat(50) + '\nBEGIN:VEVENT' }), TODAY, now);
    for (const line of text.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(text.match(/^BEGIN:VEVENT/gm)).toHaveLength(1);
  });
});

function makeZip(files: Record<string, string>): ArrayBuffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, Buffer.from(name), data);
    central.push(entry, Buffer.from(name));
    offset += 30 + name.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...locals, directory, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length) as ArrayBuffer;
}
