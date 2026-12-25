import { FLOWER_COLORS, LIMITS, SPECIES, type Schedule } from '~/config/tendril';
import { parseCsv } from './csv';
import { isDay, type Day } from './dates';
import { ImportError, planImport, type ImportPlan } from './exchange';
import { hash } from './random';
import type { Entry, Garden, HabitRecord, Mark } from './types';

/**
 * Loop Habit Tracker exports a zip with `Habits.csv`, a wide `Checkmarks.csv`,
 * and a folder per habit with its own `Checkmarks.csv`. The folder files hold
 * notes and quote names properly, so they are used when they're there.
 */
export type NamedFile = { name: string; text: string };

type Meta = {
  name: string;
  numeric: boolean;
  atMost: boolean;
  target: number;
  unit: string;
  schedule: Schedule;
  color: string;
  archived: boolean;
};

const norm = (value: string) => value.toLowerCase().replace(/[^a-z]/g, '');

export function loopSchedule(times: number, days: number): Schedule {
  if (!(times > 0) || !(days > 0) || times >= days) return { type: 'daily' };
  if (days === 7) return { type: 'perWeek', times };
  if (times === 1) return { type: 'interval', days: Math.min(days, LIMITS.interval) };
  return { type: 'perWeek', times: Math.min(7, Math.max(1, Math.round((times * 7) / days))) };
}

function nearestColor(hex: string): string {
  const parse = (value: string) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return FLOWER_COLORS[0].id;
  const target = parse(hex);
  let best: string = FLOWER_COLORS[0].id;
  let least = Infinity;
  for (const color of FLOWER_COLORS) {
    const gap = parse(color.day).reduce((sum, value, i) => sum + (value - target[i]!) ** 2, 0);
    if (gap < least) {
      least = gap;
      best = color.id;
    }
  }
  return best;
}

function readHabits(text: string): Meta[] {
  const [header, ...rows] = parseCsv(text);
  const columns = (header ?? []).map(norm);
  const column = (...names: string[]) => columns.findIndex((item) => names.includes(item));
  const at = {
    name: column('name'),
    type: column('type'),
    times: column('frequencynumerator', 'numrepetitions'),
    days: column('frequencydenominator', 'interval'),
    color: column('color'),
    unit: column('unit'),
    targetType: column('targettype'),
    target: column('targetvalue'),
    archived: column('archived')
  };
  return rows.map((row) => {
    const cell = (index: number) => (index < 0 ? '' : (row[index] ?? '').trim());
    return {
      name: cell(at.name) || 'Untitled habit',
      numeric: /num/i.test(cell(at.type)) || cell(at.type) === '1',
      atMost: /most/i.test(cell(at.targetType)) || cell(at.targetType) === '1',
      target: Number(cell(at.target)) || 0,
      unit: cell(at.unit),
      schedule: loopSchedule(Number(cell(at.times)) || 1, Number(cell(at.days)) || 1),
      color: cell(at.color),
      archived: /^(true|yes|1)$/i.test(cell(at.archived))
    };
  });
}

type Reading = { mark: Mark | null; auto?: boolean };

function readValue(raw: string, meta: Meta): Reading {
  const value = raw.trim();
  switch (value) {
    case 'YES_MANUAL':
      return { mark: { t: 'done' } };
    case 'YES_AUTO':
      return { mark: null, auto: true };
    case 'SKIP':
      return { mark: { t: 'skip' } };
    case 'NO':
    case 'UNKNOWN':
    case '':
      return { mark: null };
  }
  const number = Number(value);
  if (!Number.isFinite(number)) return { mark: null };
  if (!meta.numeric) {
    if (number === 2) return { mark: { t: 'done' } };
    if (number === 1) return { mark: null, auto: true };
    return { mark: number === 3 ? { t: 'skip' } : null };
  }
  // Loop keeps amounts in thousandths.
  const amount = Math.min(LIMITS.amount, number / 1000);
  if (amount < 0) return { mark: null };
  if (meta.atMost)
    return { mark: amount <= meta.target ? { t: 'done' } : { t: 'slip' } };
  return amount === 0
    ? { mark: null }
    : { mark: { t: 'amount', n: amount, goal: meta.target > 0 ? meta.target : amount } };
}

export function planLoop(files: NamedFile[], garden: Garden, today: Day): ImportPlan {
  const base = (name: string) => name.split('/').pop()!.toLowerCase();
  const depth = (name: string) => name.split('/').length - 1;
  const habitsFile = files.find((file) => base(file.name) === 'habits.csv');
  const shallow = habitsFile ? depth(habitsFile.name) : 0;
  const metas = habitsFile ? readHabits(habitsFile.text) : [];
  const readings: { meta: Meta; days: Map<Day, { raw: string; note: string }> }[] = [];
  const plain = (name: string): Meta => ({
    name, numeric: false, atMost: false, target: 0, unit: '', schedule: { type: 'daily' }, color: '', archived: false
  });

  const single = files
    .map((file) => ({ file, rows: null as string[][] | null, order: /(\d{3,})[^/]*\/checkmarks\.csv$/i.exec(file.name)?.[1] }))
    .filter(({ file }) => base(file.name) === 'checkmarks.csv' && (depth(file.name) > shallow || !habitsFile))
    .map((item) => ({ ...item, rows: parseCsv(item.file.text) }))
    .filter(({ rows }) => rows[0]?.map(norm).join().startsWith('date,value'));

  if (single.length) {
    for (const { file, rows, order } of single) {
      const folder = file.name.split('/').at(-2)?.replace(/^\d+\s*/, '');
      const meta = (order && metas[Number(order) - 1]) || plain(folder || 'Imported habit');
      const days = new Map<Day, { raw: string; note: string }>();
      for (const [date = '', raw = '', note = ''] of rows.slice(1))
        if (isDay(date)) days.set(date, { raw, note });
      readings.push({ meta, days });
    }
  } else {
    const wide = files.find((file) => base(file.name) === 'checkmarks.csv') ?? (files.length === 1 ? files[0] : undefined);
    const rows = wide ? parseCsv(wide.text) : [];
    if (norm(rows[0]?.[0] ?? '') !== 'date')
      throw new ImportError('This doesn’t look like a Loop export. In Loop, choose Settings, then Export as CSV, and pick that zip here.');
    // Every line ends with a comma. A name with a comma splits into more
    // columns than there are values, so only Habits.csv can settle the names.
    const names = rows[0]!.slice(1).filter((name, i, all) => name !== '' || i < all.length - 1);
    const width = Math.max(0, ...rows.slice(1, 40).map((row) => row.length - 1 - (row.at(-1) === '' ? 1 : 0)));
    if (metas.length !== width && names.length !== width)
      throw new ImportError('The habit names in this file contain commas, so its columns can’t be matched. Import Loop’s whole zip instead.');
    for (let i = 0; i < width; i++) {
      const days = new Map<Day, { raw: string; note: string }>();
      for (const row of rows.slice(1)) if (isDay(row[0])) days.set(row[0], { raw: row[i + 1] ?? '', note: '' });
      readings.push({ meta: metas.length === width ? metas[i]! : plain(names[i]!), days });
    }
  }
  if (!readings.length) throw new ImportError('There are no habits in this file.');

  let auto = 0;
  const habits = readings.map(({ meta, days }, index): HabitRecord => {
    if ([...days.values()].some(({ raw }) => Math.abs(Number(raw)) > 3)) meta.numeric = true;
    const entries = new Map<Day, Entry>();
    for (const [day, { raw, note }] of days) {
      const reading = readValue(raw, meta);
      if (reading.auto) auto++;
      const short = note.slice(0, LIMITS.note);
      if (day <= today && (reading.mark || short)) entries.set(day, { mark: reading.mark, note: short });
    }
    const start = [...entries.keys()].sort()[0] ?? today;
    return {
      // The same export gives the same ids, so importing it twice adds nothing.
      id: `loop-${hash(`${index}|${meta.name}`).toString(36)}-${index}`,
      name: meta.name.slice(0, LIMITS.name),
      kind: meta.numeric ? (meta.atMost ? 'avoid' : 'number') : 'check',
      goal: meta.numeric && !meta.atMost && meta.target > 0 ? meta.target : 1,
      unit: meta.unit.slice(0, LIMITS.unit),
      schedules: [{ from: start, schedule: meta.schedule }],
      species: SPECIES[index % SPECIES.length]!.id,
      color: nearestColor(meta.color) as HabitRecord['color'],
      start,
      order: garden.habits.length + index,
      archived: meta.archived,
      reminder: '09:00',
      entries
    };
  });
  const remarks: string[] = [];
  if (auto)
    remarks.push(
      `Loop had filled in ${auto} ${auto === 1 ? 'day' : 'days'} on its own because the week’s goal was met. Tendril leaves those empty, since nothing was checked.`
    );
  return planImport('Loop Habit Tracker', { habits, breaks: [] }, garden, remarks);
}

/** Reads the CSV files out of a zip without a library. */
export async function unzipCsv(buffer: ArrayBuffer): Promise<NamedFile[]> {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new ImportError('This zip file is damaged.');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const files: NamedFile[] = [];
  let unpacked = 0;
  try {
    for (let i = 0; i < count; i++) {
      if (view.getUint32(at, true) !== 0x02014b50) throw new Error('entry');
      const method = view.getUint16(at + 10, true);
      const packed = view.getUint32(at + 20, true);
      const nameLength = view.getUint16(at + 28, true);
      const skip = view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
      const local = view.getUint32(at + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
      at += 46 + nameLength + skip;
      if (!/(habits|checkmarks)\.csv$/i.test(name) || (method !== 0 && method !== 8)) continue;
      const from = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const bytes = new Uint8Array(buffer, from, packed);
      const stream = new Blob([bytes]).stream();
      const reader = (method === 8 ? stream.pipeThrough(new DecompressionStream('deflate-raw')) : stream).getReader();
      const decoder = new TextDecoder();
      let text = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        unpacked += value.byteLength;
        if (unpacked > LIMITS.importBytes * 4) throw new ImportError('This zip file is too large to import.');
        text += decoder.decode(value, { stream: true });
      }
      files.push({ name, text: text + decoder.decode() });
    }
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError('This zip file is damaged.');
  }
  return files;
}
