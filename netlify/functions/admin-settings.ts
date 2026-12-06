import type { Config } from '@netlify/functions';
import { auditTo } from './_lib/audit';
import { getDb } from './_lib/db';
import { createMongoRepo } from './_lib/mongoRepo';
import { isAdmin } from './_lib/oauthState';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

/**
 * Ajustes de juego. Con `Authorization: Bearer ADMIN_SECRET`:
 *  - GET → { streamerPlays }
 *  - POST { streamerPlays: boolean } → guarda y devuelve el ajuste
 * `streamerPlays` hace que el streamer puntúe y pueda combatir como un viewer más (por defecto no).
 */
export default async (req: Request): Promise<Response> => {
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!isAdmin(bearer, process.env.ADMIN_SECRET)) return json({ error: 'unauthorized' }, 401);

  try {
    const db = await getDb();
    const current = (await (await createMongoRepo(db)).getConfig()).streamerPlays === true;
    if (req.method === 'GET') return json({ streamerPlays: current });
    if (req.method !== 'POST') return json({ error: 'use GET or POST' }, 405);

    const body = (await req.json().catch(() => null)) as { streamerPlays?: unknown } | null;
    if (typeof body?.streamerPlays !== 'boolean') return json({ error: 'streamerPlays debe ser true o false' }, 400);
    if (body.streamerPlays !== current) {
      await db
        .collection<{ _id: string }>('config')
        .updateOne({ _id: 'main' }, { $set: { streamerPlays: body.streamerPlays } }, { upsert: true });
      await auditTo(
        db,
        'ajustes',
        body.streamerPlays ? 'El streamer participa (puntos y combates)' : 'El streamer deja de participar',
      );
    }
    return json({ streamerPlays: body.streamerPlays });
  } catch (err) {
    console.error('admin-settings failed', err);
    return json({ error: err instanceof Error ? err.message : 'unknown' }, 500);
  }
};

export const config: Config = { path: '/api/admin-settings' };
