import type { Db } from 'mongodb';
import { createMongoTokenStore, getSenderToken } from './tokens';
import { refreshAccessToken, sendChatMessage } from './twitchApi';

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
