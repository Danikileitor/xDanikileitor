import type { Db } from 'mongodb';
import type { Deps } from './handlers';
import { createMongoRepo } from './mongoRepo';
import { createMongoTokenStore, getSenderToken } from './tokens';
import { fetchFollowerCount, refreshAccessToken, sendChatMessage } from './twitchApi';

export function oauthConfig() {
  const clientId = process.env.TWITCH_CLIENT_ID;
  const clientSecret = process.env.TWITCH_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error('Faltan TWITCH_CLIENT_ID / TWITCH_CLIENT_SECRET');
  return { clientId, clientSecret };
}

export function tokenStore(db: Db) {
  const key = process.env.TOKEN_ENCRYPTION_KEY;
  if (!key) throw new Error('Falta TOKEN_ENCRYPTION_KEY');
  return createMongoTokenStore(db, key);
}

/** Token del streamer listo para usar (se renueva si caduca). */
export async function broadcasterAccess(db: Db) {
  const { clientId, clientSecret } = oauthConfig();
  const broadcasterId = process.env.TWITCH_BROADCASTER_ID;
  if (!broadcasterId) throw new Error('Falta TWITCH_BROADCASTER_ID');
  const store = tokenStore(db);
  let token = await store.get('broadcaster');
  if (!token) throw new Error('El streamer aún no ha autorizado la app');
  if (token.expiresAt - Date.now() < 60_000) {
    token = await refreshAccessToken(token, { clientId, clientSecret, now: Date.now() });
    await store.put('broadcaster', token);
  }
  return { accessToken: token.accessToken, clientId, broadcasterId };
}

/** Total de followers leído de Helix con el token del streamer. */
export async function liveFollowerCount(db: Db): Promise<number> {
  return fetchFollowerCount(await broadcasterAccess(db));
}

/** Función con la que el bot escribe en el chat: usa la cuenta `bot` si existe y, si no, la del streamer. */
export function createSay(db: Db): (text: string) => Promise<void> {
  return async (text) => {
    const { clientId, clientSecret } = oauthConfig();
    const broadcasterId = process.env.TWITCH_BROADCASTER_ID;
    if (!broadcasterId) throw new Error('Falta TWITCH_BROADCASTER_ID');
    const store = tokenStore(db);
    await sendChatMessage(
      {
        broadcasterId,
        clientId,
        getSender: () =>
          getSenderToken(store, {
            now: Date.now(),
            refresh: (t) => refreshAccessToken(t, { clientId, clientSecret, now: Date.now() }),
          }),
      },
      text,
    );
  };
}

/** Dependencias de los handlers para las funciones de administración (bot que habla, azar real, reloj real). */
export async function createAdminDeps(db: Db): Promise<Deps> {
  return { repo: await createMongoRepo(db), say: createSay(db), rng: Math.random, now: Date.now, sevenTvNames: new Set() };
}
