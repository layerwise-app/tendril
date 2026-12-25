import { useSyncExternalStore } from 'react';
import { LIMITS } from '~/config/tendril';
import { dayAt, untilNextDay, type Day } from '~/core/dates';
import { breakChanges, entryChanges, habitChanges, type Change } from '~/core/exchange';
import { readHistory, type History } from '~/core/history';
import {
  byOrder,
  Clock,
  habitOfKey,
  opsOf,
  readBreaks,
  readEntry,
  readGarden,
  readHabit,
  readPreferences,
  type Op,
  type Registers
} from '~/core/registers';
import { sampleGarden } from '~/core/sample';
import type { Break, Entry, Garden, Habit, HabitRecord, Mark, Preferences } from '~/core/types';
import { Disk, eraseOldDeletions, mergeInto, type Account, type Meta, type RunningTimer } from './idb';

export type SyncState =
  | { state: 'off' }
  | { state: 'done'; at: number }
  | { state: 'busy' }
  /** Offline, or changes that haven't gone out yet. */
  | { state: 'waiting' }
  | { state: 'failing'; message: string }
  | { state: 'signed-out' };

export type Snapshot = Garden & {
  status: 'loading' | 'ready' | 'broken';
  /** False when the browser refused storage and nothing will be kept. */
  keeps: boolean;
  today: Day;
  account: Account | null;
  lastAccount: string | null;
  sync: SyncState;
  pending: number;
  timers: Record<string, RunningTimer>;
  /** The last thing that can be taken back. */
  undo: { id: number; label: string } | null;
};

type Undo = { id: number; label: string; changes: Change[] };

const EMPTY: Snapshot = {
  status: 'loading',
  keeps: true,
  habits: [],
  breaks: [],
  preferences: { weekStart: 0, dayEnd: 0 },
  today: '2026-01-01',
  account: null,
  lastAccount: null,
  sync: { state: 'off' },
  pending: 0,
  timers: {},
  undo: null
};

const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 20);

/** Remembered outside IndexedDB so the first paint knows what to show. */
const HAS_GARDEN = 'tendril:garden';

class GardenStore {
  private snapshot = EMPTY;
  private registers: Registers = new Map();
  private clock = new Clock('dev0');
  private disk: Disk | null = null;
  private listeners = new Set<() => void>();
  private undos: Undo[] = [];
  private undoCount = 0;
  /** How far this device has read the account's changes. */
  private cursor = 0;
  private writes: Promise<unknown> = Promise.resolve();
  private channel: BroadcastChannel | null = null;
  private opening: Promise<void> | null = null;
  private dayTimer: ReturnType<typeof setTimeout> | undefined;
  /** Set by the sync module; called after a change that should go out. */
  onChange: () => void = () => {};

  get = () => this.snapshot;
  getServer = () => EMPTY;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private set(patch: Partial<Snapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) listener();
  }

  open(): Promise<void> {
    return (this.opening ??= this.start());
  }

  private async start() {
    try {
      this.disk = await Disk.open();
    } catch {
      this.set({ keeps: false });
    }
    try {
      await this.reload();
    } catch (error) {
      console.error(error);
      this.set({ status: 'broken' });
      return;
    }
    if ('BroadcastChannel' in window) {
      this.channel = new BroadcastChannel('tendril');
      this.channel.onmessage = (event: MessageEvent<{ ops?: Op[]; pending?: number; reload?: true }>) => {
        if (event.data.reload) void this.reload();
        else if (event.data.ops) this.absorb(event.data.ops);
      };
    }
    this.watchDay();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.watchDay();
    });
  }

  private async reload() {
    const loaded = this.disk ? await this.disk.load() : { registers: new Map() as Registers, meta: {} as Meta, pending: 0 };
    const { registers, meta, pending } = loaded;
    const chunks = eraseOldDeletions(registers, Date.now());
    if (chunks.length) void this.disk?.forget(chunks);
    let device = meta.device;
    if (!device) {
      device = newId().slice(0, 10);
      await this.disk?.write([], false, { device });
    }
    this.registers = registers;
    this.clock = new Clock(device);
    for (const fields of registers.values()) for (const item of fields.values()) this.clock.see(item.at);
    const garden = readGarden(registers);
    this.undos = [];
    this.cursor = meta.cursor ?? 0;
    this.set({
      ...garden,
      status: 'ready',
      today: dayAt(new Date(), garden.preferences.dayEnd),
      account: meta.account ?? null,
      lastAccount: meta.lastAccount ?? null,
      timers: meta.timers ?? {},
      pending,
      undo: null,
      sync: !meta.account ? { state: 'off' } : pending ? { state: 'waiting' } : { state: 'done', at: meta.syncedAt ?? 0 }
    });
    this.remember();
  }

  private remember() {
    try {
      if (this.snapshot.habits.length) localStorage.setItem(HAS_GARDEN, '1');
      else localStorage.removeItem(HAS_GARDEN);
    } catch {
      // Private windows can refuse; the first paint then shows the first-run page.
    }
  }

  private watchDay() {
    clearTimeout(this.dayTimer);
    const { preferences } = this.snapshot;
    const today = dayAt(new Date(), preferences.dayEnd);
    if (today !== this.snapshot.today) this.set({ today });
    this.dayTimer = setTimeout(() => this.watchDay(), untilNextDay(new Date(), preferences.dayEnd));
  }

  /** Updates only the habits that operations touched. */
  private refresh(ops: readonly Op[]) {
    const touched = new Map<string, Op[]>();
    let breaks = this.snapshot.breaks;
    let preferences = this.snapshot.preferences;
    for (const op of ops) {
      const id = habitOfKey(op.key);
      if (id) touched.set(id, [...(touched.get(id) ?? []), op]);
      else if (op.key === 'prefs') preferences = readPreferences(this.registers);
      else breaks = readBreaks(this.registers);
    }
    let habits = this.snapshot.habits;
    if (touched.size > 3) habits = readGarden(this.registers).habits;
    else if (touched.size) {
      habits = [...habits];
      for (const [id, list] of touched) {
        const at = habits.findIndex((habit) => habit.id === id);
        const habit = readHabit(id, this.registers.get(`habit:${id}`));
        const entries = new Map(at < 0 ? [] : habits[at]!.entries);
        if (at < 0) {
          // New here, or brought back: collect its days.
          for (const [key, fields] of this.registers)
            if (key.startsWith(`entry:${id}:`)) this.put(entries, key, readEntry(fields));
        } else
          for (const op of list)
            if (op.key.startsWith('entry:')) this.put(entries, op.key, readEntry(this.registers.get(op.key)!));
        if (at >= 0) habits.splice(at, 1);
        if (habit) habits.push({ ...habit, entries });
      }
      habits.sort(byOrder);
    }
    this.set({ habits, breaks, preferences, today: dayAt(new Date(), preferences.dayEnd) });
    this.remember();
  }
  private put(entries: Map<Day, Entry>, key: string, entry: Entry) {
    const day = key.slice(-10);
    if (entry.mark || entry.note) entries.set(day, entry);
    else entries.delete(day);
  }

  /** Every change goes through here: saved, shown, undoable, and queued. */
  commit(changes: Change[], label: string | null) {
    const before: Change[] = [];
    const ops: Op[] = [];
    for (const change of changes) {
      const fields = this.registers.get(change.key);
      const current = fields?.get(change.field);
      if (current && JSON.stringify(current.value) === JSON.stringify(change.value)) continue;
      if (current) before.push({ ...change, value: current.value });
      else if (change.key.startsWith('entry:')) before.push({ ...change, value: change.field === 'note' ? '' : null });
      else if (change.field === 'deleted') before.push({ ...change, value: true });
      ops.push({ ...change, id: newId(), at: this.clock.next() });
    }
    if (!ops.length) return;
    mergeInto(this.registers, ops);
    if (label !== null) {
      const undo = { id: ++this.undoCount, label, changes: before };
      this.undos = [...this.undos.slice(-49), undo];
      this.set({ undo });
    }
    this.refresh(ops);
    const queue = this.snapshot.account !== null;
    if (queue) this.set({ pending: this.snapshot.pending + ops.length, sync: { state: 'waiting' } });
    this.save(() => this.disk!.write(ops, queue)).then(() => {
      this.channel?.postMessage({ ops });
      if (queue) this.onChange();
    }, () => {});
  }

  private save(write: () => Promise<unknown>): Promise<unknown> {
    if (!this.disk) return Promise.resolve();
    const next = this.writes.then(write);
    this.writes = next.catch((error: unknown) => {
      console.error(error);
      this.set({ keeps: false });
    });
    return next;
  }
  /** Resolves when everything so far is on the disk. */
  settled = () => this.writes;

  undo(): string | null {
    const last = this.undos.pop();
    if (!last) return null;
    this.commit(last.changes, null);
    const next = this.undos.at(-1);
    this.set({ undo: next ? { id: next.id, label: next.label } : null });
    return last.label;
  }

  /** Operations from another tab or from the server. */
  private absorb(ops: readonly Op[]) {
    for (const op of ops) this.clock.see(op.at);
    const applied = mergeInto(this.registers, ops);
    if (applied.length) this.refresh(applied);
  }

  /* ---- Habits ---- */

  addHabit(habit: Omit<Habit, 'id' | 'order' | 'archived' | 'start'>): string | null {
    if (this.snapshot.habits.length >= LIMITS.habits) return null;
    const id = newId();
    const order = Math.max(-1, ...this.snapshot.habits.map((item) => item.order)) + 1;
    this.commit(habitChanges({ ...habit, id, order, archived: false, start: this.snapshot.today }), `Planted ${habit.name}`);
    void this.askToKeep();
    return id;
  }
  editHabit(id: string, fields: Partial<Habit>, label: string) {
    this.commit(
      Object.entries(fields).map(([field, value]) => ({ key: `habit:${id}`, field, value })),
      label
    );
  }
  deleteHabit(habit: Habit) {
    this.stopTimer(habit.id, false);
    this.commit([{ key: `habit:${habit.id}`, field: 'deleted', value: true }], `Deleted ${habit.name}`);
  }
  /** Moves a habit to a place in the visible list. */
  reorder(ids: string[], label: string) {
    const rank = new Map(ids.map((id, i) => [id, i]));
    this.commit(
      ids.map((id) => ({ key: `habit:${id}`, field: 'order', value: rank.get(id)! })),
      label
    );
  }

  setMark(habit: Habit, day: Day, mark: Mark | null, label: string) {
    this.commit([{ key: `entry:${habit.id}:${day}`, field: 'mark', value: mark }], label);
  }
  setNote(habit: Habit, day: Day, note: string) {
    this.commit(
      [{ key: `entry:${habit.id}:${day}`, field: 'note', value: note.slice(0, LIMITS.note) }],
      note ? 'Saved the note' : 'Removed the note'
    );
  }
  addBreak(habitId: string | null, from: Day, to: Day) {
    this.commit(breakChanges({ id: newId(), habitId, from, to }), 'Set a break');
  }
  removeBreak(item: Break) {
    this.commit([{ key: `break:${item.id}`, field: 'deleted', value: true }], 'Removed the break');
  }
  setPreferences(fields: Partial<Preferences>, label: string) {
    this.commit(Object.entries(fields).map(([field, value]) => ({ key: 'prefs', field, value })), label);
    this.watchDay();
  }

  loadSample(): boolean {
    const { habits, breaks } = sampleGarden(this.snapshot.today, this.snapshot.preferences.weekStart);
    if (this.snapshot.habits.length + habits.length > LIMITS.habits) return false;
    const first = Math.max(-1, ...this.snapshot.habits.map((item) => item.order)) + 1;
    // The trip belongs to the sample habits, not to habits that were already here.
    const changes = habits.flatMap((item) => {
      const id = newId();
      return [
        ...habitChanges({ ...item, id, order: first + item.order }),
        ...[...item.entries].flatMap(([day, entry]) =>
          entryChanges(id, day, entry).filter(({ value }) => value !== null && value !== '')
        ),
        ...breaks.flatMap((rest) => breakChanges({ ...rest, id: newId(), habitId: id }))
      ];
    });
    this.commit(changes, 'Loaded the sample garden');
    return true;
  }

  /* ---- Timers ---- */

  startTimer(habit: Habit, day: Day, before: number) {
    this.setTimers({ ...this.snapshot.timers, [habit.id]: { day, startedAt: Date.now(), before } });
  }
  /** Minutes on the clock for a running timer. */
  elapsed = (timer: RunningTimer) => timer.before + Math.max(0, Date.now() - timer.startedAt) / 60_000;
  stopTimer(habitId: string, keep = true) {
    const timer = this.snapshot.timers[habitId];
    if (!timer) return;
    const { [habitId]: _, ...rest } = this.snapshot.timers;
    this.setTimers(rest);
    const habit = this.snapshot.habits.find((item) => item.id === habitId);
    if (!keep || !habit) return;
    const minutes = Math.min(LIMITS.amount, Math.round(this.elapsed(timer) * 10) / 10);
    if (minutes > timer.before)
      this.setMark(habit, timer.day, { t: 'amount', n: minutes, goal: habit.goal }, `Logged ${Math.round(minutes * 10) / 10} min of ${habit.name}`);
  }
  private setTimers(timers: Record<string, RunningTimer>) {
    this.set({ timers });
    void this.save(() => this.disk!.write([], false, { timers })).catch(() => {});
  }

  /* ---- The device ---- */

  private async askToKeep() {
    try {
      if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
    } catch {
      // Settings shows whether the browser agreed.
    }
  }

  async clearDevice() {
    await this.writes;
    const device = newId().slice(0, 10);
    await this.disk?.clear({ device });
    await this.reload();
    this.channel?.postMessage({ reload: true });
  }

  /* ---- Used by sync ---- */

  /** Signs this device's garden up for syncing: everything on it is queued. */
  async link(account: Account) {
    await this.writes;
    const ops = opsOf(this.registers);
    await this.disk?.write(ops, true, { account, lastAccount: account.id, cursor: 0, syncedAt: null });
    this.cursor = 0;
    this.set({ account, lastAccount: account.id, pending: ops.length, sync: { state: 'waiting' } });
    this.channel?.postMessage({ reload: true });
  }
  /** Stops syncing and keeps the garden here. `forget` also drops the tie to the account. */
  async unlink(forget = false) {
    await this.writes;
    const lastAccount = forget ? null : this.snapshot.lastAccount;
    await this.disk?.write([], false, { account: null, lastAccount });
    this.set({ account: null, lastAccount, sync: { state: 'off' }, pending: 0 });
    this.channel?.postMessage({ reload: true });
  }
  async confirmEmail() {
    const { account } = this.snapshot;
    if (!account) return;
    const confirmed = { ...account, confirmed: true };
    this.set({ account: confirmed });
    await this.save(() => this.disk!.write([], false, { account: confirmed })).catch(() => {});
  }
  setSync(sync: SyncState) {
    this.set({ sync });
  }
  async nextBatch(limit: number): Promise<{ ops: Op[]; cursor: number }> {
    await this.writes;
    if (!this.disk) return { ops: [], cursor: 0 };
    return { ops: await this.disk.outbox(limit), cursor: this.cursor };
  }
  async received(sent: readonly Op[], changes: readonly Op[], cursor: number) {
    if (!this.disk) return;
    const left = await this.disk.acknowledge(sent.map((op) => op.id), changes, { cursor, syncedAt: Date.now() });
    this.cursor = cursor;
    this.absorb(changes);
    this.set({ pending: left });
    if (changes.length) this.channel?.postMessage({ ops: changes });
  }
}

export const garden = new GardenStore();

export const useGarden = (): Snapshot =>
  useSyncExternalStore(garden.subscribe, garden.get, garden.getServer);

/* ---- Histories are computed once per habit and day ---- */

const histories = new WeakMap<HabitRecord, { breaks: Break[]; preferences: Preferences; today: Day; history: History }>();

export function historyOf(habit: HabitRecord, { breaks, preferences, today }: Pick<Snapshot, 'breaks' | 'preferences' | 'today'>): History {
  const cached = histories.get(habit);
  if (cached && cached.breaks === breaks && cached.preferences === preferences && cached.today === today) return cached.history;
  const history = readHistory(habit, breaks, preferences, today);
  histories.set(habit, { breaks, preferences, today, history });
  return history;
}

/** The first day anything in the garden reaches back to. */
export function firstDay(habits: readonly HabitRecord[], today: Day): Day {
  let first = today;
  for (const habit of habits) {
    if (habit.start < first) first = habit.start;
    for (const day of habit.entries.keys()) if (day < first) first = day;
  }
  return first;
}
