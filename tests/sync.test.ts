import { describe, expect, it } from 'vitest';
import { breakChanges, entryChanges, habitChanges } from '~/core/exchange';
import { applyOp, isOp, opsOf, readGarden, type Op, type Registers } from '~/core/registers';
import { deleteAccount, handleDeleteAccount, handleSync, PUSH_LIMIT, syncGarden } from '~/server/garden';
import { database, days, device, done, habit } from './helpers';

const START = '2026-01-05';
const fold = (...lists: Op[][]) => {
  const registers: Registers = new Map();
  for (const op of lists.flat()) applyOp(registers, op);
  return registers;
};
const makeHabit = (id: string, name: string, picture = '') => {
  const item = habit({ type: 'daily' }, START, days(START, picture), { id, name });
  return [...habitChanges(item), ...[...item.entries].flatMap(([day, entry]) => entryChanges(id, day, entry))];
};
const mark = (habitId: string, day: string, value: unknown) => ({ key: `entry:${habitId}:${day}`, field: 'mark', value });

describe('merging devices', () => {
  const time = { now: 1_770_000_000_000 };
  const phone = device('phone', time);
  const laptop = device('laptop', time);
  const shared = phone.ops(makeHabit('h', 'Read', 'xx'));
  shared.forEach((op) => laptop.clock.see(op.at));
  time.now += 1000;
  // Both go offline and edit.
  const onPhone = phone.ops([
    ...makeHabit('p', 'Phone habit', 'x'),
    mark('h', '2026-01-08', done),
    { key: 'habit:h', field: 'name', value: 'Read (phone)' },
    { key: 'habit:h', field: 'color', value: 'iris' }
  ]);
  time.now += 1000;
  const onLaptop = laptop.ops([
    ...makeHabit('l', 'Laptop habit', 'x'),
    mark('h', '2026-01-09', done),
    { key: 'habit:h', field: 'name', value: 'Read (laptop)' },
    { key: 'habit:h', field: 'archived', value: true }
  ]);

  it('gives the same garden in both orders, with the latest edit of each field', () => {
    const one = readGarden(fold(shared, onPhone, onLaptop));
    const two = readGarden(fold(onLaptop, onPhone.toReversed(), shared));
    expect(one).toEqual(two);
    expect(one.habits.map((item) => item.id).sort()).toEqual(['h', 'l', 'p']);
    const read = one.habits.find((item) => item.id === 'h')!;
    expect(read.name).toBe('Read (laptop)');
    expect(read.color).toBe('iris');
    expect(read.archived).toBe(true);
    expect([...read.entries.keys()].sort()).toEqual(['2026-01-05', '2026-01-06', '2026-01-08', '2026-01-09']);
  });

  it.each([
    ['phone first', () => [onPhone, onLaptop]],
    ['laptop first', () => [onLaptop, onPhone]]
  ])('ends up equal through the server: %s', async (_, order) => {
    const { batch, addUser } = database();
    addUser('ann');
    await syncGarden(batch, 'ann', shared, 0);
    for (const ops of order()) await syncGarden(batch, 'ann', ops, 0);
    const { changes } = await syncGarden(batch, 'ann', [], 0);
    expect(readGarden(fold(changes))).toEqual(readGarden(fold(shared, onPhone, onLaptop)));
  });

  it('an edit made after seeing another wins, even when that clock ran ahead', () => {
    const ahead = device('ahead', { now: time.now + 3_600_000 });
    const [first] = ahead.ops([mark('h', START, null)]);
    laptop.clock.see(first!.at);
    const [second] = laptop.ops([mark('h', START, done)]);
    expect(second!.at > first!.at).toBe(true);
  });

  it('a deleted habit stays deleted when another device edits it later', () => {
    const [gone] = phone.ops([{ key: 'habit:h', field: 'deleted', value: true }]);
    time.now += 5000;
    const late = laptop.ops([{ key: 'habit:h', field: 'name', value: 'Still here?' }, mark('h', '2026-01-20', done)]);
    for (const order of [[shared, [gone!], late], [late, shared, [gone!]]])
      expect(readGarden(fold(...order)).habits).toEqual([]);
  });
});

describe('the server', () => {
  const setup = () => {
    const data = database();
    data.addUser('ann');
    data.addUser('ben');
    const time = { now: Date.now() };
    return { ...data, time, ann: device('ann0', time), ben: device('ben0', time) };
  };

  it('takes the same operations twice without a change', async () => {
    const { batch, ann, count } = setup();
    const ops = ann.ops(makeHabit('h', 'Read', 'xxx'));
    const first = await syncGarden(batch, 'ann', ops, 0);
    const again = await syncGarden(batch, 'ann', ops, first.cursor);
    expect(again.changes).toEqual([]);
    expect(count('garden_register', 'ann')).toBe(ops.length);
    expect((await syncGarden(batch, 'ann', [], 0)).changes).toEqual(first.changes);
  });

  it('ignores an old operation that arrives late', async () => {
    const { batch, ann, time } = setup();
    const old = ann.ops([{ key: 'habit:h', field: 'name', value: 'Old' }]);
    time.now += 10;
    const recent = ann.ops([{ key: 'habit:h', field: 'name', value: 'New' }]);
    await syncGarden(batch, 'ann', recent, 0);
    await syncGarden(batch, 'ann', old, 0);
    const { changes } = await syncGarden(batch, 'ann', [], 0);
    expect(changes.map((op) => op.value)).toEqual(['New']);
  });

  it('hands out changes in pages without losing any', async () => {
    const { batch, ann } = setup();
    const ops = Array.from({ length: 5 }, (_, i) => ann.ops(Array.from({ length: PUSH_LIMIT }, (_, j) => mark(`h${i}`, new Date(Date.UTC(2020, 0, j + 1)).toISOString().slice(0, 10), done))));
    for (const list of ops) await syncGarden(batch, 'ann', list, 0);
    const seen: Op[] = [];
    let cursor = 0;
    let more = true;
    while (more) {
      const page = await syncGarden(batch, 'ann', [], cursor);
      seen.push(...page.changes);
      ({ cursor, more } = page);
    }
    expect(new Set(seen.map((op) => op.id)).size).toBe(5 * PUSH_LIMIT);
  });

  it('keeps accounts apart, even with the same habit ids', async () => {
    const { batch, ann, ben } = setup();
    await syncGarden(batch, 'ann', ann.ops(makeHabit('same', 'Ann reads', 'xx')), 0);
    const mine = await syncGarden(batch, 'ben', ben.ops([{ key: 'habit:same', field: 'name', value: 'Ben runs' }]), 0);
    expect(mine.changes.map((op) => op.value)).toEqual(['Ben runs']);
    const hers = readGarden(fold((await syncGarden(batch, 'ann', [], 0)).changes));
    expect(hers.habits.map((item) => item.name)).toEqual(['Ann reads']);
    // Ben deletes "same": Ann's stays.
    await syncGarden(batch, 'ben', ben.ops([{ key: 'habit:same', field: 'deleted', value: true }]), 0, Date.now() + 90 * 86_400_000);
    expect(readGarden(fold((await syncGarden(batch, 'ann', [], 0)).changes)).habits).toHaveLength(1);
  });

  const request = (body: unknown, headers: Record<string, string> = { 'sec-fetch-site': 'same-origin' }) =>
    new Request('https://tendril.test/api/sync', { method: 'POST', headers, body: JSON.stringify(body) });

  it('checks the session and the site on every request', async () => {
    const { batch, ann, count } = setup();
    const ops = ann.ops(makeHabit('h', 'Read'));
    const signedOut = { batch, userId: async () => null };
    const asAnn = { batch, userId: async () => 'ann' };
    expect((await handleSync(request({ ops, cursor: 0 }), signedOut)).status).toBe(401);
    expect((await handleDeleteAccount(request({}), signedOut)).status).toBe(401);
    expect((await handleSync(request({ ops, cursor: 0 }, { 'sec-fetch-site': 'cross-site' }), asAnn)).status).toBe(403);
    expect((await handleSync(request({ ops, cursor: 0 }, { origin: 'https://evil.test' }), asAnn)).status).toBe(403);
    expect((await handleSync(request({ ops, cursor: 0 }, {}), asAnn)).status).toBe(403);
    expect(count('garden_register', 'ann')).toBe(0);
    // A user id in the body is ignored.
    const reply = await handleSync(request({ ops, cursor: 0, userId: 'ben' }), asAnn);
    expect(reply.status).toBe(200);
    expect(count('garden_register', 'ann')).toBe(ops.length);
    expect(count('garden_register', 'ben')).toBe(0);
  });

  it('rejects anything that is not a valid operation', async () => {
    const { batch, ann } = setup();
    const asAnn = { batch, userId: async () => 'ann' };
    const [good] = ann.ops([{ key: 'habit:h', field: 'name', value: 'Read' }]);
    const bad = [
      { ...good!, field: 'owner' },
      { ...good!, value: '' },
      { ...good!, key: 'user:ben' },
      { ...good!, key: 'entry:h:2026-02-30', field: 'mark', value: null },
      { ...good!, key: 'entry:h:2026-02-20', field: 'note', value: 'x'.repeat(281) },
      { ...good!, at: 'later' },
      { ...good!, field: '__proto__' }
    ];
    expect(isOp(good)).toBe(true);
    for (const op of bad) {
      expect(isOp(op)).toBe(false);
      expect((await handleSync(request({ ops: [op], cursor: 0 }), asAnn)).status).toBe(400);
    }
    expect((await handleSync(request({ ops: Array(PUSH_LIMIT + 1).fill(good), cursor: 0 }), asAnn)).status).toBe(400);
    expect((await handleSync(request({ ops: [], cursor: -1 }), asAnn)).status).toBe(400);
  });

  it('erases the details of a habit 30 days after it was deleted', async () => {
    const { batch, ann, time, count } = setup();
    await syncGarden(batch, 'ann', ann.ops([...makeHabit('gone', 'Gone', 'xxx'), ...makeHabit('kept', 'Kept', 'x')]), 0);
    time.now += 1;
    await syncGarden(batch, 'ann', ann.ops([{ key: 'habit:gone', field: 'deleted', value: true }]), 0, time.now);
    expect(count('garden_register', 'ann')).toBeGreaterThan(20);
    const later = time.now + 31 * 86_400_000;
    await syncGarden(batch, 'ann', ann.ops([{ key: 'habit:kept', field: 'deleted', value: false }]), 0, later);
    const left = (await syncGarden(batch, 'ann', [], 0)).changes;
    expect(left.filter((op) => op.key.includes('gone'))).toHaveLength(1);
    expect(readGarden(fold(left)).habits.map((item) => item.name)).toEqual(['Kept']);
  });

  it('deletes everything with the account, and nothing of anyone else', async () => {
    const { batch, db, ann, ben, count } = setup();
    await syncGarden(batch, 'ann', ann.ops([...makeHabit('h', 'Read', 'xx'), ...breakChanges({ id: 'b', habitId: null, from: START, to: START })]), 0);
    await syncGarden(batch, 'ben', ben.ops(makeHabit('h', 'Run', 'xx')), 0);
    for (const id of ['ann', 'ben']) {
      db.prepare('INSERT INTO session (id, expires_at, token, created_at, updated_at, user_id) VALUES (?, 0, ?, 0, 0, ?)').run(id, id, id);
      db.prepare("INSERT INTO verification (id, identifier, value, expires_at) VALUES (?, 'sign-in-otp-' || ? || '@example.com', 'x', 0)").run(id, id);
    }
    await deleteAccount(batch, 'ann');
    for (const table of ['garden_register', 'garden_cursor', 'session', 'user']) {
      expect(count(table, 'ann')).toBe(0);
      expect(count(table, 'ben')).toBeGreaterThan(0);
    }
    expect(db.prepare('SELECT id FROM verification').all()).toHaveLength(1);
  });
});

it('writes every register back out as an operation', () => {
  const ops = device('dev0', { now: 1_770_000_000_000 }).ops(makeHabit('h', 'Read', 'x'));
  expect(opsOf(fold(ops))).toEqual(ops);
});
