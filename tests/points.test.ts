import { describe, expect, it } from 'vitest';
import { bitsPoints, pokemonDue, scoreChatMessage } from '../netlify/functions/_lib/points';

const base = { now: 100_000, lastScoredAt: null, emoteCount: 0, isBot: false };

describe('scoreChatMessage', () => {
  it('gives 1 point for a plain message', () => {
    expect(scoreChatMessage(base)).toEqual({ points: 1, scoredAt: 100_000 });
  });

  it('adds 1 point per emote', () => {
    expect(scoreChatMessage({ ...base, emoteCount: 3 }).points).toBe(4);
  });

  it('caps emotes at 10 per message', () => {
    expect(scoreChatMessage({ ...base, emoteCount: 25 }).points).toBe(11);
  });

  it('ignores a message 3 s after the last scored one', () => {
    expect(scoreChatMessage({ ...base, lastScoredAt: 97_000 })).toEqual({ points: 0, scoredAt: null });
  });

  it('scores again 5 s after the last scored message', () => {
    expect(scoreChatMessage({ ...base, lastScoredAt: 95_000 }).points).toBe(1);
  });

  it('gives nothing to bots', () => {
    expect(scoreChatMessage({ ...base, isBot: true })).toEqual({ points: 0, scoredAt: null });
  });
});

describe('bitsPoints', () => {
  it('maps bit ranges to points', () => {
    expect(bitsPoints(50)).toBe(1);
    expect(bitsPoints(100)).toBe(1);
    expect(bitsPoints(101)).toBe(10);
    expect(bitsPoints(499)).toBe(10);
    expect(bitsPoints(500)).toBe(20);
  });
});

describe('pokemonDue', () => {
  it('counts crossed 500-point milestones', () => {
    expect(pokemonDue(499, 500)).toBe(1);
    expect(pokemonDue(450, 1050)).toBe(2);
    expect(pokemonDue(0, 499)).toBe(0);
  });
});
