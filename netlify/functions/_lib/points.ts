import {
  ECONOMY,
  MAX_EMOTES_PER_MESSAGE,
  MESSAGE_COOLDOWN_MS,
  POINTS_PER_POKEMON,
} from '../../../shared/constants';

export function scoreChatMessage(input: {
  now: number;
  lastScoredAt: number | null;
  emoteCount: number;
  isBot: boolean;
}): { points: number; scoredAt: number | null } {
  if (input.isBot) return { points: 0, scoredAt: null };
  if (input.lastScoredAt !== null && input.now - input.lastScoredAt < MESSAGE_COOLDOWN_MS) {
    return { points: 0, scoredAt: null };
  }
  const emotes = Math.min(Math.max(input.emoteCount, 0), MAX_EMOTES_PER_MESSAGE);
  return { points: ECONOMY.message + emotes * ECONOMY.emote, scoredAt: input.now };
}

export function bitsPoints(bits: number): number {
  if (bits >= 500) return ECONOMY.bitsHigh;
  if (bits >= 101) return ECONOMY.bitsMid;
  if (bits >= 1) return ECONOMY.bitsLow;
  return 0;
}

export function pokemonDue(prevPoints: number, newPoints: number): number {
  return Math.floor(newPoints / POINTS_PER_POKEMON) - Math.floor(prevPoints / POINTS_PER_POKEMON);
}
