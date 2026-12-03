import { describe, expect, it } from 'vitest';
import { exchangeCode, refreshAccessToken } from '../netlify/functions/_lib/twitchApi';
import type { TokenData } from '../netlify/functions/_lib/tokens';

const now = 2_000_000;
const cfg = { clientId: 'client', clientSecret: 'secret', now };

function fakeFetch(routes: Record<string, unknown>, seen: { url: string; init?: RequestInit }[] = []) {
  return (async (url: string, init?: RequestInit) => {
    seen.push({ url, init });
    const key = Object.keys(routes).find((k) => url.startsWith(k));
    if (!key) return { ok: false, status: 404, text: async () => 'no route' };
    return { ok: true, status: 200, json: async () => routes[key] };
  }) as unknown as typeof fetch;
}

describe('exchangeCode', () => {
  it('trades the code for tokens and looks up the account', async () => {
    const seen: { url: string; init?: RequestInit }[] = [];
    const fetchFn = fakeFetch(
      {
        'https://id.twitch.tv/oauth2/token': {
          access_token: 'acc',
          refresh_token: 'ref',
          expires_in: 3600,
          scope: ['user:read:chat'],
        },
        'https://api.twitch.tv/helix/users': { data: [{ id: '42', login: 'danikileitor' }] },
      },
      seen,
    );

    const token = await exchangeCode('the-code', { ...cfg, redirectUri: 'https://site.test/api/twitch-auth' }, fetchFn);

    expect(token).toEqual({
      accessToken: 'acc',
      refreshToken: 'ref',
      expiresAt: now + 3_600_000,
      scopes: ['user:read:chat'],
      userId: '42',
      login: 'danikileitor',
    });
    const body = new URLSearchParams(seen[0].init?.body as string);
    expect(body.get('grant_type')).toBe('authorization_code');
    expect(body.get('code')).toBe('the-code');
    expect(body.get('redirect_uri')).toBe('https://site.test/api/twitch-auth');
  });
});

describe('refreshAccessToken', () => {
  it('refreshes and keeps the account identity', async () => {
    const seen: { url: string; init?: RequestInit }[] = [];
    const fetchFn = fakeFetch(
      {
        'https://id.twitch.tv/oauth2/token': {
          access_token: 'new-acc',
          refresh_token: 'new-ref',
          expires_in: 7200,
          scope: ['user:write:chat'],
        },
      },
      seen,
    );
    const old: TokenData = {
      accessToken: 'old',
      refreshToken: 'old-ref',
      expiresAt: 1,
      scopes: ['user:read:chat'],
      userId: '42',
      login: 'danikileitor',
    };

    const token = await refreshAccessToken(old, cfg, fetchFn);

    expect(token).toMatchObject({
      accessToken: 'new-acc',
      refreshToken: 'new-ref',
      expiresAt: now + 7_200_000,
      userId: '42',
      login: 'danikileitor',
    });
    const body = new URLSearchParams(seen[0].init?.body as string);
    expect(body.get('grant_type')).toBe('refresh_token');
    expect(body.get('refresh_token')).toBe('old-ref');
  });

  it('throws when Twitch rejects the refresh token', async () => {
    const fetchFn = (async () => ({ ok: false, status: 400, text: async () => 'Invalid refresh token' })) as unknown as typeof fetch;
    await expect(
      refreshAccessToken(
        { accessToken: 'a', refreshToken: 'r', expiresAt: 1, scopes: [], userId: '1', login: 'x' },
        cfg,
        fetchFn,
      ),
    ).rejects.toThrow(/400/);
  });
});
