import type { Config } from '@netlify/functions';
import { auditTo } from './_lib/audit';
import { getDb } from './_lib/db';
import { grantFollowerRewards } from './_lib/handlers';
import { createMongoRepo } from './_lib/mongoRepo';
import { isAdmin } from './_lib/oauthState';
import { broadcasterAccess, createSay } from './_lib/runtime';
import { fetchAllFollowers } from './_lib/twitchApi';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { 'content-type': 'application/json' },
  });

// Margen bajo el límite de la función de Netlify (10 s por defecto) para terminar y responder.
const BUDGET_MS = 7_000;

/**
 * POST /api/backfill-followers con `Authorization: Bearer ADMIN_SECRET`: da a todos los followers de siempre los
 * puntos del follow y un Pokémon si no tienen. Repetible: quien ya cobró no cobra otra vez. Si responde
 * `finished: false`, vuelve a lanzarlo hasta que diga `true`.
 */
export default async (req: Request): Promise<Response> => {
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!isAdmin(bearer, process.env.ADMIN_SECRET)) return json({ error: 'unauthorized' }, 401);
  if (req.method !== 'POST') return json({ error: 'use POST' }, 405);

  const started = Date.now();
  try {
    const db = await getDb();
    const followers = await fetchAllFollowers(await broadcasterAccess(db));
    const repo = await createMongoRepo(db);
    const result = await grantFollowerRewards(
      {
        repo,
        say: createSay(db),
        rng: Math.random,
        now: Date.now,
        sevenTvNames: new Set(),
      },
      followers,
      started + BUDGET_MS,
    );
    await auditTo(db, 'backfill', `Recompensas a followers antiguos: ${followers.length} followers revisados`);
    return json({ followers: followers.length, ...result });
  } catch (err) {
    console.error('backfill-followers failed', err);
    return json({ error: err instanceof Error ? err.message : 'unknown' }, 500);
  }
};

export const config: Config = { path: '/api/backfill-followers' };
