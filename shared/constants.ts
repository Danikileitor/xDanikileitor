export const ECONOMY = {
  message: 1,
  emote: 1,
  follow: 100,
  sub: 100,
  resub: 100,
  giftSub: 60,
  bitsLow: 1, // 1–100 bits
  bitsMid: 10, // 101–499 bits
  bitsHigh: 20, // 500+ bits
  battleWin: 50,
} as const;

export const MILESTONES: number[] = [5, 15, 25, 40, 55, 75, 100];

export const POINTS_PER_POKEMON = 500;
export const SHINY_RATE = 0.04;
export const CHALLENGE_TTL_MS = 90_000;
export const MESSAGE_COOLDOWN_MS = 5_000;
export const MAX_EMOTES_PER_MESSAGE = 10;
export const PAIR_REWARD_COOLDOWN_MS = 60 * 60_000;
