import type { Config } from '@netlify/functions';
import { secretIsWeak } from './_lib/admin';
import { getDb } from './_lib/db';
import { createMongoRepo } from './_lib/mongoRepo';
import { isAdmin } from './_lib/oauthState';
import { liveFollowerCount, oauthConfig, tokenStore } from './_lib/runtime';
import { fetchAppToken } from './_lib/twitchApi';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Intenta una lectura y devuelve el valor de reserva si falla: el estado debe cargar aunque una pieza esté rota. */
async function attempt<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read();
  } catch (err) {
    console.error('admin-status read failed', err);
    return fallback;
  }
}

/**
 * POST /api/admin-status con `Authorization: Bearer ADMIN_SECRET`: resumen para el panel /admin (cifras, cuentas de
 * Twitch conectadas, suscripciones de EventSub y avisos). Nunca devuelve tokens ni claves.
 */
export default async (req: Request): Promise<Response> => {
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!isAdmin(bearer, process.env.ADMIN_SECRET)) return json({ error: 'unauthorized' }, 401);
  if (req.method !== 'POST') return json({ error: 'use POST' }, 405);

  try {
    const db = await getDb();
    const repo = await createMongoRepo(db);
    const [users, followers, activity, battles, pokemonPool, config] = await Promise.all([
      db.collection('users').countDocuments(),
      db.collection('users').countDocuments({ followed: true }),
      db.collection('activity').countDocuments(),
      db.collection('battles').countDocuments(),
      db.collection('pokemon_pool').countDocuments(),
      repo.getConfig(),
    ]);

    const account = async (role: 'broadcaster' | 'bot') => {
      const token = await attempt(() => tokenStore(db).get(role), null);
      return token ? { connected: true, login: token.login } : { connected: false };
    };
    const [broadcaster, bot] = await Promise.all([account('broadcaster'), account('bot')]);
    const liveFollowers = await attempt(() => liveFollowerCount(db), null);

    const eventsub = await attempt(async () => {
      const { clientId, clientSecret } = oauthConfig();
      const token = await fetchAppToken({ clientId, clientSecret });
      const res = await fetch('https://api.twitch.tv/helix/eventsub/subscriptions?first=100', {
        headers: { Authorization: `Bearer ${token}`, 'Client-Id': clientId },
      });
      if (!res.ok) throw new Error(`Helix ${res.status}`);
      const body = (await res.json()) as { data?: { type: string; status: string }[] };
      return (body.data ?? []).map((s) => ({ type: s.type, status: s.status }));
    }, [] as { type: string; status: string }[]);

    const warnings: string[] = [];
    if (secretIsWeak(process.env.ADMIN_SECRET)) warnings.push('ADMIN_SECRET es demasiado corto o predecible: cámbialo.');
    if (!broadcaster.connected) warnings.push('El streamer no ha autorizado la app: /api/twitch-auth?role=broadcaster.');
    if (pokemonPool === 0) warnings.push('El catálogo de Pokémon está vacío: ejecuta el seed.');
    if (!eventsub.some((s) => s.type === 'channel.chat.message' && s.status === 'enabled'))
      warnings.push('No hay una suscripción activa a channel.chat.message: crea las suscripciones EventSub.');

    return json({
      counts: { users, followers, activity, battles, pokemonPool },
      twitch: { broadcaster, bot, liveFollowers },
      eventsub,
      config: { affiliate: config.affiliate },
      warnings,
    });
  } catch (err) {
    console.error('admin-status failed', err);
    return json({ error: err instanceof Error ? err.message : 'unknown' }, 500);
  }
};

export const config: Config = { path: '/api/admin-status' };
