import type { Op } from '~/core/registers';
import { garden } from './store';
import type { Account } from './idb';

const BATCH = 400;
let running: Promise<void> | null = null;
let again = false;
let retry: ReturnType<typeof setTimeout> | undefined;
let delay = 0;
let started = false;

/** Sends what is waiting and fetches what is new. Does nothing without an account. */
export function syncNow(): Promise<void> {
  if (!garden.get().account) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = run().finally(() => {
    running = null;
    if (again) {
      again = false;
      void syncNow();
    }
  });
  return running;
}

async function run() {
  clearTimeout(retry);
  if (!navigator.onLine) return garden.setSync({ state: 'waiting' });
  garden.setSync({ state: 'busy' });
  try {
    for (;;) {
      const { ops, cursor } = await garden.nextBatch(BATCH);
      const response = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ops, cursor })
      });
      if (response.status === 401) return garden.setSync({ state: 'signed-out' });
      if (!response.ok) throw new Error(`The server answered with an error (${response.status}).`);
      const reply = (await response.json()) as { cursor: number; more: boolean; changes: Op[] };
      if (!garden.get().account) return;
      await garden.received(ops, reply.changes, reply.cursor);
      if (!reply.more && garden.get().pending === 0) break;
    }
    delay = 0;
    garden.setSync({ state: 'done', at: Date.now() });
  } catch (error) {
    delay = Math.min(120_000, delay ? delay * 2 : 5_000);
    retry = setTimeout(() => void syncNow(), delay);
    garden.setSync(
      error instanceof TypeError
        ? // The request never got through: no connection.
          { state: 'waiting' }
        : { state: 'failing', message: error instanceof Error ? error.message : 'Something went wrong.' }
    );
  }
}

export function startSync() {
  if (started) return;
  started = true;
  let soon: ReturnType<typeof setTimeout> | undefined;
  garden.onChange = () => {
    clearTimeout(soon);
    soon = setTimeout(() => void syncNow(), 600);
  };
  window.addEventListener('online', () => void syncNow());
  window.addEventListener('offline', () => {
    if (garden.get().account) garden.setSync({ state: 'waiting' });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') void syncNow();
  }, 60_000);
  void syncNow();
}

/** The garden here belongs to someone else's account. */
export const belongsToAnother = (account: Account): boolean => {
  const { lastAccount, habits } = garden.get();
  return lastAccount !== null && lastAccount !== account.id && habits.length > 0;
};

export async function connect(account: Account, options: { replace?: boolean } = {}) {
  if (options.replace) await garden.clearDevice();
  await garden.link(account);
  await syncNow();
}
