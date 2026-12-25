import { isOp, type Op } from '~/core/registers';

/**
 * The whole server side of sync. It knows nothing about habits beyond which
 * fields are valid: it keeps the newest value of every field, per account, and
 * hands out what changed since a device last asked.
 *
 * Every statement starts from a user id that comes from the session, never
 * from the request.
 */
export type Statement = { sql: string; params: (string | number)[] };
/** Runs statements in 1 transaction and returns each one's rows. */
export type Batch = (statements: Statement[]) => Promise<Record<string, unknown>[][]>;

export const PUSH_LIMIT = 500;
export const PULL_LIMIT = 2000;
const BODY_LIMIT = 2_000_000;
/** Details of a deleted habit are erased after this long. */
const ERASE_AFTER_MS = 30 * 86_400_000;

export type SyncReply = { cursor: number; more: boolean; changes: Op[] };

export async function syncGarden(
  batch: Batch,
  userId: string,
  ops: Op[],
  cursor: number,
  now = Date.now()
): Promise<SyncReply> {
  const statements: Statement[] = [];
  if (ops.length) {
    const rows = JSON.stringify(
      ops.map((op) => ({ ...op, value: JSON.stringify(op.value) }))
    );
    statements.push(
      {
        sql: `INSERT INTO garden_cursor (user_id, seq) VALUES (?1, ?2)
              ON CONFLICT (user_id) DO UPDATE SET seq = seq + excluded.seq`,
        params: [userId, ops.length]
      },
      {
        // The newest edit of a field wins. An operation that was already
        // stored is not newer than itself, so sending it again changes nothing.
        sql: `INSERT INTO garden_register (user_id, key, field, value, at, op_id, seq)
              SELECT ?1,
                     json_extract(item.value, '$.key'),
                     json_extract(item.value, '$.field'),
                     json_extract(item.value, '$.value'),
                     json_extract(item.value, '$.at'),
                     json_extract(item.value, '$.id'),
                     (SELECT seq FROM garden_cursor WHERE user_id = ?1) - ?3 + item.key + 1
              FROM json_each(?2) AS item WHERE true
              ON CONFLICT (user_id, key, field) DO UPDATE SET
                value = excluded.value, at = excluded.at,
                op_id = excluded.op_id, seq = excluded.seq
              WHERE excluded.at > garden_register.at
                 OR (excluded.at = garden_register.at AND excluded.op_id > garden_register.op_id)`,
        params: [userId, rows, ops.length]
      }
    );
    if (ops.some((op) => op.key.startsWith('habit:') && op.field === 'deleted'))
      statements.push(eraseOldDeletions(userId, now));
  }
  statements.push({
    sql: `SELECT key, field, value, at, op_id AS id, seq FROM garden_register
          WHERE user_id = ?1 AND seq > ?2 ORDER BY seq LIMIT ?3`,
    params: [userId, cursor, PULL_LIMIT + 1]
  });
  const rows = (await batch(statements)).at(-1)!;
  const more = rows.length > PULL_LIMIT;
  const page = more ? rows.slice(0, PULL_LIMIT) : rows;
  return {
    cursor: page.length ? Number(page.at(-1)!.seq) : cursor,
    more,
    changes: page.map((row) => ({
      id: String(row.id),
      key: String(row.key),
      field: String(row.field),
      value: JSON.parse(String(row.value)) as unknown,
      at: String(row.at)
    }))
  };
}

function eraseOldDeletions(userId: string, now: number): Statement {
  return {
    sql: `DELETE FROM garden_register
          WHERE user_id = ?1
            AND NOT (key LIKE 'habit:%' AND field = 'deleted')
            AND (key LIKE 'habit:%' OR key LIKE 'entry:%')
            AND EXISTS (
              SELECT 1 FROM garden_register AS gone
              WHERE gone.user_id = ?1 AND gone.field = 'deleted'
                AND gone.value = 'true' AND gone.at < ?2
                AND gone.key = 'habit:' || CASE
                  WHEN garden_register.key LIKE 'entry:%'
                  THEN substr(garden_register.key, 7, length(garden_register.key) - 17)
                  ELSE substr(garden_register.key, 7) END)`,
    params: [userId, String(now - ERASE_AFTER_MS).padStart(14, '0')]
  };
}

/** Removes the account and everything stored under it. */
export async function deleteAccount(batch: Batch, userId: string): Promise<void> {
  await batch(
    [
      'DELETE FROM garden_register WHERE user_id = ?1',
      'DELETE FROM garden_cursor WHERE user_id = ?1',
      `DELETE FROM verification WHERE identifier IN (
         SELECT kind.value || (SELECT email FROM user WHERE id = ?1)
         FROM json_each('["sign-in-otp-","email-verification-otp-","forget-password-otp-"]') AS kind)`,
      'DELETE FROM session WHERE user_id = ?1',
      'DELETE FROM account WHERE user_id = ?1',
      'DELETE FROM user WHERE id = ?1'
    ].map((sql) => ({ sql, params: [userId] }))
  );
}

const reply = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

type Dependencies = {
  batch: Batch;
  /** Reads the signed-in user from the request's session cookie. */
  userId: (request: Request) => Promise<string | null>;
};

/** The session cookie travels cross-site, so only this site may use it. */
const fromThisSite = (request: Request) => {
  const site = request.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const origin = request.headers.get('origin');
  return !!origin && URL.canParse(origin) && new URL(origin).host === new URL(request.url).host;
};

export async function handleSync(request: Request, { batch, userId }: Dependencies): Promise<Response> {
  if (!fromThisSite(request)) return reply(403, { error: 'forbidden' });
  const id = await userId(request);
  if (!id) return reply(401, { error: 'signed-out' });
  const text = await request.text();
  if (text.length > BODY_LIMIT) return reply(413, { error: 'too-large' });
  let body: { ops?: unknown; cursor?: unknown } | null;
  try {
    body = JSON.parse(text) as typeof body;
  } catch {
    return reply(400, { error: 'invalid' });
  }
  const ops = body?.ops;
  const cursor = body?.cursor;
  if (
    !Array.isArray(ops) ||
    ops.length > PUSH_LIMIT ||
    !Number.isSafeInteger(cursor) ||
    (cursor as number) < 0 ||
    !ops.every(isOp)
  )
    return reply(400, { error: 'invalid' });
  return reply(200, await syncGarden(batch, id, ops, cursor as number));
}

export async function handleDeleteAccount(request: Request, { batch, userId }: Dependencies): Promise<Response> {
  if (!fromThisSite(request)) return reply(403, { error: 'forbidden' });
  const id = await userId(request);
  if (!id) return reply(401, { error: 'signed-out' });
  await deleteAccount(batch, id);
  return reply(200, { deleted: true });
}
