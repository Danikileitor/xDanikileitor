import { describe, expect, it } from 'vitest';
import {
  buildSubscriptionRequest,
  neededSubscriptions,
  scopesFor,
  sendChatMessage,
} from '../netlify/functions/_lib/twitchApi';

describe('neededSubscriptions', () => {
  it('only subscribes to chat and follows while affiliate is false', () => {
    const subs = neededSubscriptions(false);
    expect(subs).toEqual([
      { type: 'channel.chat.message', version: '1' },
      { type: 'channel.follow', version: '2' },
    ]);
    expect(subs.some((s) => s.type === 'channel.cheer')).toBe(false);
  });

  it('adds subs and bits when affiliate is true', () => {
    const types = neededSubscriptions(true).map((s) => s.type);
    expect(types).toEqual(
      expect.arrayContaining([
        'channel.chat.message',
        'channel.follow',
        'channel.subscribe',
        'channel.subscription.gift',
        'channel.subscription.message',
        'channel.cheer',
      ]),
    );
  });
});

describe('scopesFor', () => {
  it('returns the broadcaster scopes, with extra ones when affiliate', () => {
    // user:bot y channel:bot: Twitch los exige para suscribirse a channel.chat.message con webhooks (token de app).
    expect(scopesFor('broadcaster', false)).toEqual([
      'user:read:chat',
      'user:write:chat',
      'user:bot',
      'channel:bot',
      'moderator:read:followers',
    ]);
    expect(scopesFor('broadcaster', true)).toEqual([
      'user:read:chat',
      'user:write:chat',
      'user:bot',
      'channel:bot',
      'moderator:read:followers',
      'channel:read:subscriptions',
      'bits:read',
    ]);
  });

  it('returns the bot scopes', () => {
    expect(scopesFor('bot', false)).toEqual(['user:read:chat', 'user:write:chat', 'user:bot']);
  });
});

describe('buildSubscriptionRequest', () => {
  const ctx = { broadcasterId: 'b1', chatUserId: 'bot1', callback: 'https://site.test/api/twitch-eventsub', secret: 's3cret' };

  it('uses the reading account as user_id for chat messages', () => {
    const body = buildSubscriptionRequest({ type: 'channel.chat.message', version: '1' }, ctx);
    expect(body.condition).toEqual({ broadcaster_user_id: 'b1', user_id: 'bot1' });
    expect(body.transport).toEqual({ method: 'webhook', callback: ctx.callback, secret: 's3cret' });
  });

  it('uses the broadcaster as moderator for follows v2', () => {
    const body = buildSubscriptionRequest({ type: 'channel.follow', version: '2' }, ctx);
    expect(body.version).toBe('2');
    expect(body.condition).toEqual({ broadcaster_user_id: 'b1', moderator_user_id: 'b1' });
  });

  it('only needs the broadcaster for cheers', () => {
    const body = buildSubscriptionRequest({ type: 'channel.cheer', version: '1' }, ctx);
    expect(body.condition).toEqual({ broadcaster_user_id: 'b1' });
  });
});

describe('sendChatMessage', () => {
  it('posts to Helix with sender, broadcaster and the message cut to 500 characters', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return { ok: true, status: 200 };
    }) as unknown as typeof fetch;

    await sendChatMessage(
      {
        getSender: async () => ({ accessToken: 'tok', userId: 'bot1' }),
        broadcasterId: 'b1',
        clientId: 'client',
      },
      'x'.repeat(700),
      fetchFn,
    );

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.twitch.tv/helix/chat/messages');
    expect(calls[0].init.method).toBe('POST');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    expect((calls[0].init.headers as Record<string, string>)['Client-Id']).toBe('client');
    const body = JSON.parse(calls[0].init.body as string);
    expect(body.broadcaster_id).toBe('b1');
    expect(body.sender_id).toBe('bot1');
    expect(body.message).toHaveLength(500);
  });

  it('throws when Helix answers with an error', async () => {
    const fetchFn = (async () => ({ ok: false, status: 401, text: async () => 'unauthorized' })) as unknown as typeof fetch;
    await expect(
      sendChatMessage(
        { getSender: async () => ({ accessToken: 't', userId: 'u' }), broadcasterId: 'b', clientId: 'c' },
        'hola',
        fetchFn,
      ),
    ).rejects.toThrow(/401/);
  });
});
