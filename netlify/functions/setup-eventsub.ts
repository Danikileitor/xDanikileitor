import type { Config } from '@netlify/functions';
import { getDb } from './_lib/db';
import { createMongoRepo } from './_lib/mongoRepo';
import { isAdmin } from './_lib/oauthState';
import { oauthConfig, tokenStore } from './_lib/runtime';
import { getSenderToken } from './_lib/tokens';
import { buildSubscriptionRequest, neededSubscriptions, refreshAccessToken } from './_lib/twitchApi';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data, null, 2), { status, headers: { 'content-type': 'application/json' } });

/** POST /api/setup-eventsub con `Authorization: Bearer ADMIN_SECRET`: crea las suscripciones que falten. */
export default async (req: Request): Promise<Response> => {
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!isAdmin(bearer, process.env.ADMIN_SECRET)) return json({ error: 'unauthorized' }, 401);
  if (req.method !== 'POST') return json({ error: 'use POST' }, 405);

  const broadcasterId = process.env.TWITCH_BROADCASTER_ID;
  const secret = process.env.TWITCH_EVENTSUB_SECRET;
  const siteUrl = (process.env.SITE_URL ?? '').replace(/\/$/, '');
  if (!broadcasterId || !secret || !siteUrl) return json({ error: 'missing TWITCH_BROADCASTER_ID / TWITCH_EVENTSUB_SECRET / SITE_URL' }, 500);

  try {
    const { clientId, clientSecret } = oauthConfig();
    const db = await getDb();
    const config = await (await createMongoRepo(db)).getConfig();
    const store = tokenStore(db);

    // Quién lee el chat: la cuenta que enviará los mensajes (bot si existe, si no el streamer).
    const sender = await getSenderToken(store, {
      now: Date.now(),
      refresh: (t) => refreshAccessToken(t, { clientId, clientSecret, now: Date.now() }),
    });

    // Los webhooks de EventSub se gestionan con un token de aplicación.
    const appRes = await fetch('https://id.twitch.tv/oauth2/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: 'client_credentials' }).toString(),
    });
    if (!appRes.ok) return json({ error: 'app token failed', status: appRes.status }, 502);
    const appToken = (await appRes.json()).access_token as string;
    const headers = { Authorization: `Bearer ${appToken}`, 'Client-Id': clientId, 'content-type': 'application/json' };

    const existingRes = await fetch('https://api.twitch.tv/helix/eventsub/subscriptions?first=100', { headers });
    const existing: { type: string; status: string }[] = existingRes.ok ? (await existingRes.json()).data ?? [] : [];
    const active = new Set(existing.filter((s) => s.status === 'enabled' || s.status.includes('pending')).map((s) => s.type));

    const results: Record<string, string> = {};
    for (const sub of neededSubscriptions(config.affiliate)) {
      if (active.has(sub.type)) {
        results[sub.type] = 'ya existía';
        continue;
      }
      const res = await fetch('https://api.twitch.tv/helix/eventsub/subscriptions', {
        method: 'POST',
        headers,
        body: JSON.stringify(
          buildSubscriptionRequest(sub, {
            broadcasterId,
            chatUserId: sender.userId,
            callback: `${siteUrl}/api/twitch-eventsub`,
            secret,
          }),
        ),
      });
      results[sub.type] = res.ok ? 'creada' : `error ${res.status}: ${await res.text()}`;
    }
    return json({ affiliate: config.affiliate, readingAs: sender.role, results });
  } catch (err) {
    console.error('setup-eventsub failed', err);
    return json({ error: err instanceof Error ? err.message : 'unknown' }, 500);
  }
};

export const config: Config = { path: '/api/setup-eventsub' };
