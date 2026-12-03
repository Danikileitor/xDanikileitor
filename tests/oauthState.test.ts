import { describe, expect, it } from 'vitest';
import { createState, isAdmin, verifyState } from '../netlify/functions/_lib/oauthState';

const secret = 'admin-secret';
const now = 5_000_000;

describe('oauth state', () => {
  it('round-trips the role', () => {
    const state = createState('bot', secret, now);
    expect(verifyState(state, secret, now + 1000)).toEqual({ ok: true, role: 'bot' });
  });

  it('rejects an expired state (older than 10 minutes)', () => {
    const state = createState('broadcaster', secret, now);
    expect(verifyState(state, secret, now + 11 * 60_000)).toEqual({ ok: false });
  });

  it('rejects a state signed with another secret', () => {
    const state = createState('bot', 'other', now);
    expect(verifyState(state, secret, now)).toEqual({ ok: false });
  });

  it('rejects a state whose role was tampered with', () => {
    const state = createState('broadcaster', secret, now);
    const tampered = state.replace('broadcaster', 'bot');
    expect(verifyState(tampered, secret, now)).toEqual({ ok: false });
  });

  it('rejects garbage without throwing', () => {
    expect(verifyState('nope', secret, now)).toEqual({ ok: false });
    expect(verifyState('', secret, now)).toEqual({ ok: false });
  });
});

describe('isAdmin', () => {
  it('accepts the exact secret and rejects everything else', () => {
    expect(isAdmin('admin-secret', secret)).toBe(true);
    expect(isAdmin('admin-secreT', secret)).toBe(false);
    expect(isAdmin('', secret)).toBe(false);
    expect(isAdmin(null, secret)).toBe(false);
  });

  it('rejects everything when no secret is configured', () => {
    expect(isAdmin('', '')).toBe(false);
    expect(isAdmin('x', undefined)).toBe(false);
  });
});
