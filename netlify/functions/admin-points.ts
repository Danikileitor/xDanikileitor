import type { Config } from '@netlify/functions';
import { auditTo } from './_lib/audit';
import { normalizeLogin } from './_lib/config';
import { getDb } from './_lib/db';
import { adjustPoints } from './_lib/handlers';
import { isAdmin } from './_lib/oauthState';
import { createAdminDeps } from './_lib/runtime';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  });

const MAX_DELTA = 100_000;

/**
 * POST /api/admin-points con `Authorization: Bearer ADMIN_SECRET` y cuerpo `{ login, delta, reason }`: suma o resta
 * puntos a un usuario. Restar no quita Pokémon. El motivo es obligatorio y queda en el historial del panel.
 */
export default async (req: Request): Promise<Response> => {
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!isAdmin(bearer, process.env.ADMIN_SECRET)) return json({ error: 'unauthorized' }, 401);
  if (req.method !== 'POST') return json({ error: 'use POST' }, 405);

  const body = (await req.json().catch(() => null)) as {
    login?: unknown;
    delta?: unknown;
    reason?: unknown;
  } | null;
  const login = normalizeLogin(String(body?.login ?? ''));
  if (!login) return json({ error: 'usuario de Twitch no válido' }, 400);
  const delta = Number(body?.delta);
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > MAX_DELTA)
    return json({ error: `delta debe ser un entero distinto de 0 (máximo ${MAX_DELTA})` }, 400);
  const reason = String(body?.reason ?? '')
    .trim()
    .slice(0, 200);
  if (!reason) return json({ error: 'indica el motivo de la corrección' }, 400);

  try {
    const db = await getDb();
    const result = await adjustPoints(await createAdminDeps(db), login, delta);
    if (!result) return json({ error: 'Ese usuario no existe en la web' }, 404);
    await auditTo(
      db,
      'puntos',
      `${delta > 0 ? '+' : ''}${delta} a @${login}: ${result.before} → ${result.after}${result.awarded ? ` (+${result.awarded} Pokémon)` : ''}. Motivo: ${reason}`,
    );
    return json(result);
  } catch (err) {
    console.error('admin-points failed', err);
    return json({ error: err instanceof Error ? err.message : 'unknown' }, 500);
  }
};

export const config: Config = { path: '/api/admin-points' };
