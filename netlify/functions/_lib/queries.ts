import { CHALLENGE_TTL_MS } from '../../../shared/constants';
import type { BattleDoc, ConfigDoc, OwnedPokemon, UserDoc } from '../../../shared/types';

const FOLLOWERS_CACHE_MS = 60_000;
const RECENT_BATTLES = 20;

export type RankBy = 'points' | 'messages' | 'emotes' | 'wins' | 'bst';
const RANK_KEYS: RankBy[] = ['points', 'messages', 'emotes', 'wins', 'bst'];

export function parseRankBy(value: string | null): RankBy {
  return RANK_KEYS.includes(value as RankBy) ? (value as RankBy) : 'points';
}

export function parseLimit(value: string | null): number {
  const n = Number.parseInt(value ?? '', 10);
  if (Number.isNaN(n)) return 100;
  return Math.min(Math.max(n, 1), 100);
}

const metric = (user: UserDoc, by: RankBy): number =>
  by === 'bst' ? user.team.reduce((sum, p) => sum + p.bst, 0) : user[by];

export function rankUsers(users: UserDoc[], by: RankBy, limit: number) {
  return users
    .map((u) => ({ login: u.login, displayName: u.displayName, value: metric(u, by) }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value || a.login.localeCompare(b.login))
    .slice(0, limit);
}

export interface PublicProfile {
  login: string;
  displayName: string;
  points: number;
  messages: number;
  emotes: number;
  wins: number;
  awardCount: number;
  team: OwnedPokemon[];
  box: OwnedPokemon[];
}

export function publicProfile(
  user: UserDoc | null,
): { status: 200; body: PublicProfile } | { status: 404; body: { error: 'not_found' } } {
  if (!user) return { status: 404, body: { error: 'not_found' } };
  const { login, displayName, points, messages, emotes, wins, awardCount, team, box } = user;
  return { status: 200, body: { login, displayName, points, messages, emotes, wins, awardCount, team, box } };
}

/** Prefijo seguro para buscar logins: minúsculas, solo [a-z0-9_] y al menos 2 caracteres. */
export function searchPrefix(query: string | null): string | null {
  const cleaned = (query ?? '').toLowerCase().replace(/[^a-z0-9_]/g, '');
  return cleaned.length >= 2 ? cleaned : null;
}

export function buildMeta(config: ConfigDoc, current: number) {
  return {
    goal: config.followerGoal,
    current,
    affiliate: config.affiliate,
    milestones: config.milestones.map((m) => ({ at: m.at, reward: m.reward, reached: current >= m.at })),
  };
}

/** Followers actuales: Helix como mucho una vez por minuto; si falla, el último valor guardado. */
export async function resolveFollowers(opts: {
  now: number;
  config: ConfigDoc;
  fetchLive: () => Promise<number>;
}): Promise<{ current: number; refreshed: boolean }> {
  const { now, config, fetchLive } = opts;
  const stored = config.lastFollowers ?? 0;
  if (config.lastFollowersAt != null && now - config.lastFollowersAt < FOLLOWERS_CACHE_MS) {
    return { current: stored, refreshed: false };
  }
  try {
    return { current: await fetchLive(), refreshed: true };
  } catch (err) {
    console.error('followers lookup failed, using stored value', err);
    return { current: stored, refreshed: false };
  }
}

/** Reparte los combates; `expiredNow` son los retos pendientes que han pasado de 90 s y hay que marcar. */
export function splitBattles(battles: BattleDoc[], now: number) {
  const pending: BattleDoc[] = [];
  const expiredNow: BattleDoc[] = [];
  const finished: BattleDoc[] = [];

  for (const b of battles) {
    if (b.status === 'pending') {
      (now - b.createdAt >= CHALLENGE_TTL_MS ? expiredNow : pending).push(b);
    } else if (b.status === 'finished') {
      finished.push(b);
    }
  }

  finished.sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0));
  // Los combates se resuelven al aceptarse, así que nunca hay uno "en curso" entre peticiones.
  return { active: [] as BattleDoc[], pending, recent: finished.slice(0, RECENT_BATTLES), expiredNow };
}
