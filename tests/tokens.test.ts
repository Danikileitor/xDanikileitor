import { describe, expect, it } from 'vitest';
import { decrypt, encrypt, getSenderToken, type Role, type TokenData, type TokenStore } from '../netlify/functions/_lib/tokens';

const token = (accessToken: string, expiresAt: number, userId = 'u1'): TokenData => ({
  accessToken,
  refreshToken: `${accessToken}-refresh`,
  expiresAt,
  scopes: ['user:write:chat'],
  userId,
  login: 'someone',
});

function memoryStore(initial: Partial<Record<Role, TokenData>>): TokenStore & { data: Partial<Record<Role, TokenData>> } {
  const data = { ...initial };
  return {
    data,
    async get(role) {
      return data[role] ?? null;
    },
    async put(role, value) {
      data[role] = value;
    },
  };
}

describe('encrypt / decrypt', () => {
  it('round-trips a value', () => {
    expect(decrypt(encrypt('secret-token', 'k'), 'k')).toBe('secret-token');
  });

  it('produces different ciphertexts for the same value', () => {
    expect(encrypt('x', 'k')).not.toBe(encrypt('x', 'k'));
  });

  it('throws with the wrong key', () => {
    expect(() => decrypt(encrypt('secret-token', 'k'), 'other')).toThrow();
  });

  it('throws when the payload was tampered with', () => {
    const payload = encrypt('secret-token', 'k');
    const tampered = payload.slice(0, -2) + (payload.endsWith('AA') ? 'BB' : 'AA');
    expect(() => decrypt(tampered, 'k')).toThrow();
  });
});

describe('getSenderToken', () => {
  const now = 1_000_000;
  const refresh = async (t: TokenData): Promise<TokenData> => ({ ...t, accessToken: 'refreshed', expiresAt: now + 3_600_000 });

  it('prefers the bot account when it exists', async () => {
    const store = memoryStore({ bot: token('bot-tok', now + 3_600_000, 'bot1'), broadcaster: token('b-tok', now + 3_600_000, 'b1') });
    expect(await getSenderToken(store, { now, refresh })).toEqual({ role: 'bot', accessToken: 'bot-tok', userId: 'bot1' });
  });

  it('falls back to the broadcaster when there is no bot', async () => {
    const store = memoryStore({ broadcaster: token('b-tok', now + 3_600_000, 'b1') });
    expect(await getSenderToken(store, { now, refresh })).toEqual({ role: 'broadcaster', accessToken: 'b-tok', userId: 'b1' });
  });

  it('refreshes and stores a token that is about to expire', async () => {
    const store = memoryStore({ broadcaster: token('old', now + 30_000, 'b1') });
    const result = await getSenderToken(store, { now, refresh });
    expect(result.accessToken).toBe('refreshed');
    expect(store.data.broadcaster?.accessToken).toBe('refreshed');
  });

  it('throws when no account is authorized', async () => {
    await expect(getSenderToken(memoryStore({}), { now, refresh })).rejects.toThrow(/autoriz/i);
  });
});
