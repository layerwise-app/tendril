import {
  applyOp,
  habitOfKey,
  registerWins,
  type Op,
  type Register,
  type Registers
} from '~/core/registers';

/**
 * The garden on this device. Registers are grouped into small chunks (a habit,
 * or 1 month of its days), so opening years of history reads a few hundred
 * records, and a check writes only 1.
 */
const NAME = 'tendril';
const VERSION = 1;

export type Account = { id: string; email: string; name: string;
  /** The email address was confirmed with a code. */
  confirmed?: boolean;
};
export type RunningTimer = { day: string; startedAt: number; before: number };
export type Meta = {
  device?: string;
  /** Signed in here. Without it, nothing is ever sent anywhere. */
  account?: Account | null;
  /** The account the data on this device was last synced with. */
  lastAccount?: string | null;
  cursor?: number;
  syncedAt?: number | null;
  timers?: Record<string, RunningTimer>;
};

type Chunk = { k: string; r: Record<string, Register> };

const chunkOf = (key: string) =>
  key.startsWith('entry:') ? key.slice(0, -3) : key.startsWith('break:') ? 'breaks' : key;

const wait = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
const finished = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error ?? new Error('Storage is full'));
  });

export class Disk {
  private constructor(private readonly db: IDBDatabase) {}

  static async open(name = NAME): Promise<Disk> {
    const request = indexedDB.open(name, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('chunks', { keyPath: 'k' });
      db.createObjectStore('outbox', { keyPath: 'id' });
      db.createObjectStore('meta');
    };
    const db = await wait(request);
    db.onversionchange = () => db.close();
    return new Disk(db);
  }

  async load(): Promise<{ registers: Registers; meta: Meta; pending: number }> {
    const transaction = this.db.transaction(['chunks', 'outbox', 'meta']);
    const meta = transaction.objectStore('meta');
    const [chunks, pending, keys, values] = await Promise.all([
      wait(transaction.objectStore('chunks').getAll() as IDBRequest<Chunk[]>),
      wait(transaction.objectStore('outbox').count()),
      wait(meta.getAllKeys()),
      wait(meta.getAll())
    ]);
    const registers: Registers = new Map();
    for (const chunk of chunks)
      for (const [name, register] of Object.entries(chunk.r)) {
        const split = name.indexOf('\t');
        const key = name.slice(0, split);
        let fields = registers.get(key);
        if (!fields) registers.set(key, (fields = new Map()));
        fields.set(name.slice(split + 1), register);
      }
    return {
      registers,
      pending,
      meta: Object.fromEntries(keys.map((key, i) => [key, values[i]])) as Meta
    };
  }

  /** Saves operations, and queues them for sending when `queue` is set. */
  async write(ops: readonly Op[], queue: boolean, meta: Meta = {}): Promise<void> {
    const transaction = this.db.transaction(['chunks', 'outbox', 'meta'], 'readwrite', { durability: 'strict' });
    const chunks = transaction.objectStore('chunks');
    const groups = new Map<string, Op[]>();
    for (const op of ops) {
      const k = chunkOf(op.key);
      const group = groups.get(k);
      if (group) group.push(op);
      else groups.set(k, [op]);
    }
    for (const [k, group] of groups) {
      const request = chunks.get(k) as IDBRequest<Chunk | undefined>;
      request.onsuccess = () => {
        // Merge with what is stored: another tab may have written since.
        const chunk: Chunk = request.result ?? { k, r: {} };
        for (const op of group) {
          const name = `${op.key}\t${op.field}`;
          if (registerWins(op, chunk.r[name]))
            chunk.r[name] = { value: op.value, at: op.at, id: op.id };
        }
        chunks.put(chunk);
      };
    }
    if (queue) for (const op of ops) transaction.objectStore('outbox').put(op);
    for (const [key, value] of Object.entries(meta)) transaction.objectStore('meta').put(value, key);
    await finished(transaction);
  }

  async outbox(limit: number): Promise<Op[]> {
    return wait(this.db.transaction('outbox').objectStore('outbox').getAll(null, limit) as IDBRequest<Op[]>);
  }

  async acknowledge(ids: readonly string[], ops: readonly Op[], meta: Meta): Promise<number> {
    await this.write(ops, false, meta);
    const transaction = this.db.transaction('outbox', 'readwrite');
    const outbox = transaction.objectStore('outbox');
    for (const id of ids) outbox.delete(id);
    const left = wait(outbox.count());
    await finished(transaction);
    return left;
  }

  async forget(keys: readonly string[]): Promise<void> {
    const transaction = this.db.transaction('chunks', 'readwrite');
    for (const key of keys) transaction.objectStore('chunks').delete(key);
    await finished(transaction);
  }

  async clear(keep: Meta): Promise<void> {
    const transaction = this.db.transaction(['chunks', 'outbox', 'meta'], 'readwrite');
    for (const store of ['chunks', 'outbox', 'meta']) transaction.objectStore(store).clear();
    for (const [key, value] of Object.entries(keep)) transaction.objectStore('meta').put(value, key);
    await finished(transaction);
  }

  close() {
    this.db.close();
  }
}

const ERASE_AFTER_MS = 30 * 86_400_000;

/** Drops the days of habits deleted more than 30 days ago, like the server does. */
export function eraseOldDeletions(registers: Registers, now: number): string[] {
  const limit = String(now - ERASE_AFTER_MS).padStart(14, '0');
  const gone = new Set<string>();
  for (const [key, fields] of registers) {
    const deleted = fields.get('deleted');
    if (key.startsWith('habit:') && deleted?.value === true && deleted.at < limit) gone.add(habitOfKey(key));
  }
  const chunks = new Set<string>();
  if (gone.size)
    for (const key of registers.keys())
      if (key.startsWith('entry:') && gone.has(habitOfKey(key))) {
        chunks.add(chunkOf(key));
        registers.delete(key);
      }
  return [...chunks];
}

export const mergeInto = (registers: Registers, ops: readonly Op[]): Op[] =>
  ops.filter((op) => applyOp(registers, op));
