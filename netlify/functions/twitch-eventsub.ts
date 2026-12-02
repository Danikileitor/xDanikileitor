import type { Config } from '@netlify/functions';
import { getDb } from './_lib/db';
import { fetchSevenTvEmoteNames } from './_lib/emotes';
import { handleNotification } from './_lib/handlers';
import { createMongoRepo } from './_lib/mongoRepo';
import { createSay } from './_lib/runtime';
import { verifyTwitchSignature } from './_lib/twitchSignature';

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const secret = process.env.TWITCH_EVENTSUB_SECRET;
  if (!secret) return new Response('Server misconfigured', { status: 500 });

  const body = await req.text();
  const messageId = req.headers.get('twitch-eventsub-message-id') ?? '';
  const timestamp = req.headers.get('twitch-eventsub-message-timestamp') ?? '';
  const signature = req.headers.get('twitch-eventsub-message-signature') ?? '';

  if (!verifyTwitchSignature({ secret, messageId, timestamp, body, signature, now: Date.now() })) {
    return new Response('Invalid signature', { status: 403 });
  }

  const messageType = req.headers.get('twitch-eventsub-message-type');
  const payload = JSON.parse(body);

  if (messageType === 'webhook_callback_verification') {
    return new Response(payload.challenge, { status: 200, headers: { 'content-type': 'text/plain' } });
  }
  if (messageType === 'revocation') {
    console.warn('EventSub subscription revoked', payload.subscription?.type, payload.subscription?.status);
    return new Response(null, { status: 204 });
  }
  if (messageType !== 'notification') return new Response(null, { status: 204 });

  try {
    const db = await getDb();
    const repo = await createMongoRepo(db);
    const sevenTvNames = await fetchSevenTvEmoteNames(process.env.TWITCH_BROADCASTER_ID ?? '');
    await handleNotification(
      { repo, say: createSay(db), rng: Math.random, now: Date.now, sevenTvNames },
      payload.subscription.type,
      payload.event,
      messageId,
    );
  } catch (err) {
    // Se responde 2xx igualmente: el evento ya está reclamado y Twitch revoca las suscripciones que fallan.
    console.error('notification failed', err);
  }
  return new Response(null, { status: 204 });
};

export const config: Config = { path: '/api/twitch-eventsub' };
