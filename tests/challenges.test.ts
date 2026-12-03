import { describe, expect, it } from 'vitest';
import { acceptChallenge, createChallenge, pairRewardAllowed } from '../netlify/functions/_lib/challenges';
import type { BattleDoc, OwnedPokemon, UserDoc } from '../shared/types';

const mon: OwnedPokemon = {
  speciesId: 1,
  name: 'm',
  types: ['normal'],
  bst: 300,
  tier: 'C',
  shiny: false,
  sprite: '',
  obtainedAt: 1,
};

const user = (id: string, team: OwnedPokemon[] = [mon]): UserDoc => ({
  twitchId: id,
  login: `user${id}`,
  displayName: `User${id}`,
  points: 0,
  messages: 0,
  emotes: 0,
  wins: 0,
  team,
  box: [],
  awardCount: team.length,
  lastScoredAt: null,
  followed: false,
  createdAt: 1,
});

const battle = (createdAt: number): BattleDoc => ({
  challengerId: '1',
  challengerLogin: 'user1',
  opponentId: '2',
  opponentLogin: 'user2',
  status: 'pending',
  winnerId: null,
  duels: [],
  createdAt,
  finishedAt: null,
});

const now = 1_000_000;

describe('createChallenge', () => {
  it('creates a pending battle', () => {
    const result = createChallenge({ now, challenger: user('1'), opponent: user('2'), openByChallenger: null });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.battle).toMatchObject({
        challengerId: '1',
        opponentId: '2',
        status: 'pending',
        winnerId: null,
        createdAt: now,
      });
    }
  });

  it('rejects self challenges', () => {
    const me = user('1');
    expect(createChallenge({ now, challenger: me, opponent: me, openByChallenger: null })).toEqual({
      ok: false,
      reason: 'self',
    });
  });

  it('rejects a challenger without pokemon', () => {
    expect(createChallenge({ now, challenger: user('1', []), opponent: user('2'), openByChallenger: null })).toEqual({
      ok: false,
      reason: 'no_team',
    });
  });

  it('rejects an opponent without pokemon', () => {
    expect(createChallenge({ now, challenger: user('1'), opponent: user('2', []), openByChallenger: null })).toEqual({
      ok: false,
      reason: 'opponent_no_team',
    });
  });

  it('rejects an unknown opponent', () => {
    expect(createChallenge({ now, challenger: user('1'), opponent: null, openByChallenger: null })).toEqual({
      ok: false,
      reason: 'unknown_opponent',
    });
  });

  it('rejects a second open challenge', () => {
    expect(
      createChallenge({ now, challenger: user('1'), opponent: user('2'), openByChallenger: battle(now - 1000) }),
    ).toEqual({ ok: false, reason: 'already_open' });
  });
});

describe('acceptChallenge', () => {
  it('accepts a live challenge', () => {
    expect(acceptChallenge({ now, pending: battle(now - 30_000) })).toEqual({ ok: true });
  });

  it('rejects an expired challenge', () => {
    expect(acceptChallenge({ now, pending: battle(now - 91_000) })).toEqual({ ok: false, reason: 'expired' });
  });

  it('rejects when there is no challenge', () => {
    expect(acceptChallenge({ now, pending: null })).toEqual({ ok: false, reason: 'none' });
  });
});

describe('pairRewardAllowed', () => {
  it('allows one reward per hour per pair', () => {
    expect(pairRewardAllowed(now - 30 * 60_000, now)).toBe(false);
    expect(pairRewardAllowed(now - 61 * 60_000, now)).toBe(true);
    expect(pairRewardAllowed(null, now)).toBe(true);
  });
});
