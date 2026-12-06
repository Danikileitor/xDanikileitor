import type { Config } from '@netlify/functions';
import { createMongoAuditStore } from './_lib/audit';
import { getDb } from './_lib/db';
import { isAdmin } from './_lib/oauthState';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  });

/** GET /api/admin-audit con `Authorization: Bearer ADMIN_SECRET`: las últimas 50 acciones hechas desde el panel. */
export default async (req: Request): Promise<Response> => {
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!isAdmin(bearer, process.env.ADMIN_SECRET)) return json({ error: 'unauthorized' }, 401);
  try {
    return json({ items: await createMongoAuditStore(await getDb()).list(50) });
  } catch (err) {
    console.error('admin-audit failed', err);
    return json({ error: err instanceof Error ? err.message : 'unknown' }, 500);
  }
};

export const config: Config = { path: '/api/admin-audit' };
