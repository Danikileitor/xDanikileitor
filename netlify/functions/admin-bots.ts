import type { Config } from '@netlify/functions';
import { auditTo } from './_lib/audit';
import { addBotLogin, normalizeLogin, removeBotLogin } from './_lib/config';
import { getDb } from './_lib/db';
import { createMongoRepo } from './_lib/mongoRepo';
import { isAdmin } from './_lib/oauthState';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  });

/**
 * Cuentas que no puntúan (bots). Con `Authorization: Bearer ADMIN_SECRET`:
 *  - GET → { bots: [...] }
 *  - POST { action: "add" | "remove", login } → la lista actualizada
 */
export default async (req: Request): Promise<Response> => {
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!isAdmin(bearer, process.env.ADMIN_SECRET)) return json({ error: 'unauthorized' }, 401);

  try {
    const db = await getDb();
    const repo = await createMongoRepo(db);
    const current = (await repo.getConfig()).botLogins;
    if (req.method === 'GET') return json({ bots: current });
    if (req.method !== 'POST') return json({ error: 'use GET or POST' }, 405);

    const body = (await req.json().catch(() => null)) as {
      action?: unknown;
      login?: unknown;
    } | null;
    const login = normalizeLogin(String(body?.login ?? ''));
    if (!login) return json({ error: 'usuario de Twitch no válido' }, 400);
    if (body?.action !== 'add' && body?.action !== 'remove')
      return json({ error: 'action debe ser "add" o "remove"' }, 400);

    const bots = body.action === 'add' ? addBotLogin(current, login) : removeBotLogin(current, login);
    if (bots.length !== current.length) {
      await db
        .collection<{ _id: string }>('config')
        .updateOne({ _id: 'main' }, { $set: { botLogins: bots } }, { upsert: true });
      await auditTo(db, 'bots', body.action === 'add' ? `@${login} ya no puntúa (bot)` : `@${login} vuelve a puntuar`);
    }
    return json({ bots });
  } catch (err) {
    console.error('admin-bots failed', err);
    return json({ error: err instanceof Error ? err.message : 'unknown' }, 500);
  }
};

export const config: Config = { path: '/api/admin-bots' };
