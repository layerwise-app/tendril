import { env } from 'cloudflare:workers';
import { auth } from '~/lib/auth';
import type { Batch } from './garden';

/** The real database and session behind the sync handlers. */
export const dependencies = {
  batch: (async (statements) => {
    const results = await env.DB.batch<Record<string, unknown>>(
      statements.map(({ sql, params }) => env.DB.prepare(sql).bind(...params))
    );
    return results.map((result) => result.results);
  }) satisfies Batch,
  userId: async (request: Request) =>
    (await auth.api.getSession({ headers: request.headers }))?.user.id ?? null
};
