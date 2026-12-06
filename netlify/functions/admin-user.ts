import type { Config } from '@netlify/functions';
import { auditTo } from './_lib/audit';
import { getDb } from './_lib/db';
import { registerUser } from './_lib/handlers';
import { isAdmin } from './_lib/oauthState';
import { createAdminDeps, oauthConfig } from './_lib/runtime';
import { fetchAppToken, fetchTwitchUser } from './_lib/twitchApi';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  });

const LOGIN = /^[a-z0-9_]{1,25}$/;

/**
 * POST /api/admin-user con `Authorization: Bearer ADMIN_SECRET` y cuerpo `{ login, follower }`: da de alta a un usuario
 * con su id real de Twitch. Si ya existe no se toca; con `follower` recibe lo de cualquier follower (una sola vez).
 */
export default async (req: Request): Promise<Response> => {
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!isAdmin(bearer, process.env.ADMIN_SECRET)) return json({ error: 'unauthorized' }, 401);
  if (req.method !== 'POST') return json({ error: 'use POST' }, 405);

  const body = (await req.json().catch(() => null)) as {
    login?: unknown;
    follower?: unknown;
  } | null;
  const login = String(body?.login ?? '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase();
  if (!LOGIN.test(login)) return json({ error: 'usuario de Twitch no válido' }, 400);

  try {
    const { clientId, clientSecret } = oauthConfig();
    const profile = await fetchTwitchUser(
      {
        accessToken: await fetchAppToken({ clientId, clientSecret }),
        clientId,
      },
      login,
    );
    if (!profile) return json({ error: 'Ese usuario no existe en Twitch' }, 404);

    const deps = await createAdminDeps(await getDb());
    const result = await registerUser(deps, profile, {
      follower: body?.follower === true,
    });
    await auditTo(
      await getDb(),
      'usuario',
      `Alta manual de @${profile.login}${body?.follower === true ? ' como follower' : ''}${result.created ? '' : ' (ya existía)'}`,
    );
    return json({ ...result, user: profile });
  } catch (err) {
    console.error('admin-user failed', err);
    return json({ error: err instanceof Error ? err.message : 'unknown' }, 500);
  }
};

export const config: Config = { path: '/api/admin-user' };
