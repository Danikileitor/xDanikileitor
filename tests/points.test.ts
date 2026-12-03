import { describe, expect, it } from 'vitest';
import { bitsPoints, pokemonOwed, scoreChatMessage } from '../netlify/functions/_lib/points';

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

describe('pokemonOwed', () => {
  it('is the number of 500-point milestones reached minus the pokemon already awarded', () => {
    expect(pokemonOwed(499, 0)).toBe(0);
    expect(pokemonOwed(500, 0)).toBe(1);
    expect(pokemonOwed(1050, 0)).toBe(2);
    expect(pokemonOwed(1200, 1)).toBe(1);
  });

  it('never goes negative', () => {
    expect(pokemonOwed(100, 3)).toBe(0);
    expect(pokemonOwed(500, 1)).toBe(0);
  });
});
