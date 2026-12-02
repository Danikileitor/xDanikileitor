import { CHALLENGE_TTL_MS, PAIR_REWARD_COOLDOWN_MS } from '../../../shared/constants';
import type { BattleDoc, UserDoc } from '../../../shared/types';

export type CreateChallengeResult =
  | { ok: true; battle: BattleDoc }
  | { ok: false; reason: 'self' | 'no_team' | 'opponent_no_team' | 'unknown_opponent' | 'already_open' };

export function createChallenge(ctx: {
  now: number;
  challenger: UserDoc;
  opponent: UserDoc | null;
  openByChallenger: BattleDoc | null;
}): CreateChallengeResult {
  const { now, challenger, opponent, openByChallenger } = ctx;
  if (!opponent) return { ok: false, reason: 'unknown_opponent' };
  if (opponent.twitchId === challenger.twitchId) return { ok: false, reason: 'self' };
  if (challenger.team.length === 0) return { ok: false, reason: 'no_team' };
  if (opponent.team.length === 0) return { ok: false, reason: 'opponent_no_team' };
  if (openByChallenger) return { ok: false, reason: 'already_open' };

  return {
    ok: true,
    battle: {
      challengerId: challenger.twitchId,
      challengerLogin: challenger.login,
      opponentId: opponent.twitchId,
      opponentLogin: opponent.login,
      status: 'pending',
      winnerId: null,
      duels: [],
      createdAt: now,
      finishedAt: null,
    },
  };
}

export function acceptChallenge(ctx: {
  now: number;
  pending: BattleDoc | null;
}): { ok: true } | { ok: false; reason: 'none' | 'expired' } {
  const { now, pending } = ctx;
  if (!pending || pending.status !== 'pending') return { ok: false, reason: 'none' };
  if (now - pending.createdAt >= CHALLENGE_TTL_MS) return { ok: false, reason: 'expired' };
  return { ok: true };
}

export function pairRewardAllowed(lastWinAtForPair: number | null, now: number): boolean {
  return lastWinAtForPair === null || now - lastWinAtForPair >= PAIR_REWARD_COOLDOWN_MS;
}
