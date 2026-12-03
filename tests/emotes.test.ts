import { describe, expect, it } from 'vitest';
import { countEmotes, fetchSevenTvEmoteNames } from '../netlify/functions/_lib/emotes';

describe('countEmotes', () => {
  it('counts twitch emote fragments and 7TV words', () => {
    const count = countEmotes({
      fragments: [
        { type: 'emote', text: 'Kappa' },
        { type: 'text', text: ' hola KEKW ' },
        { type: 'emote', text: 'LUL' },
      ],
      sevenTvNames: new Set(['KEKW']),
    });
    expect(count).toBe(3);
  });

  it('counts every occurrence of a 7TV emote', () => {
    const count = countEmotes({
      fragments: [{ type: 'text', text: 'KEKW KEKW' }],
      sevenTvNames: new Set(['KEKW']),
    });
    expect(count).toBe(2);
  });

  it('ignores plain text that is not a 7TV emote', () => {
    const count = countEmotes({
      fragments: [{ type: 'text', text: 'kekw hola' }],
      sevenTvNames: new Set(['KEKW']),
    });
    expect(count).toBe(0);
  });
});

describe('fetchSevenTvEmoteNames', () => {
  it('returns an empty set when the API fails', async () => {
    const failing = (async () => {
      throw new Error('network');
    }) as unknown as typeof fetch;
    const names = await fetchSevenTvEmoteNames('fail-user', failing);
    expect(names.size).toBe(0);
  });

  it('returns the channel emote names and caches them', async () => {
    let calls = 0;
    const ok = (async () => {
      calls++;
      return { ok: true, json: async () => ({ emote_set: { emotes: [{ name: 'KEKW' }, { name: 'Sadge' }] } }) };
    }) as unknown as typeof fetch;
    const first = await fetchSevenTvEmoteNames('ok-user', ok);
    const second = await fetchSevenTvEmoteNames('ok-user', ok);
    expect([...first].sort()).toEqual(['KEKW', 'Sadge']);
    expect(second).toEqual(first);
    expect(calls).toBe(1);
  });
});

describe('fetchSevenTvEmoteNames: resilience', () => {
  it('gives the request a timeout signal so a hung 7TV cannot stall the webhook', async () => {
    let seen: RequestInit | undefined;
    const fetchFn = (async (_url: string, init?: RequestInit) => {
      seen = init;
      return { ok: true, json: async () => ({ emote_set: { emotes: [] } }) };
    }) as unknown as typeof fetch;
    await fetchSevenTvEmoteNames('signal-user', fetchFn);
    expect(seen?.signal).toBeInstanceOf(AbortSignal);
  });

  it('does not hit 7TV again right after a failure', async () => {
    let calls = 0;
    const failing = (async () => {
      calls++;
      throw new Error('timeout');
    }) as unknown as typeof fetch;
    await fetchSevenTvEmoteNames('flaky-user', failing);
    await fetchSevenTvEmoteNames('flaky-user', failing);
    expect(calls).toBe(1);
  });

  it('also treats an HTTP error as a failure and does not retry immediately', async () => {
    let calls = 0;
    const notOk = (async () => {
      calls++;
      return { ok: false, status: 503 };
    }) as unknown as typeof fetch;
    const first = await fetchSevenTvEmoteNames('http-error-user', notOk);
    await fetchSevenTvEmoteNames('http-error-user', notOk);
    expect(first.size).toBe(0);
    expect(calls).toBe(1);
  });
});
