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

/**
 * Pokémon que le corresponden por sus puntos y que aún no ha recibido. Se calcula desde el total (y no desde
 * el salto de puntos) para que un hito cruzado sin poder entregar el Pokémon se recupere en la siguiente ocasión.
 */
export function pokemonOwed(points: number, awardCount: number): number {
  return Math.max(0, Math.floor(points / POINTS_PER_POKEMON) - awardCount);
}
