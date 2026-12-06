import { CHALLENGE_TTL_MS } from '../../../shared/constants';
import type { BattleDoc, ConfigDoc, OwnedPokemon, PrizeEntry, Tier, UserDoc } from '../../../shared/types';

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

/** Campos que lee el ranking: `team.*` incluye todo lo que usa la vista previa del equipo (si falta uno, llega vacío). */
export const RANKING_PROJECTION = {
  _id: 0,
  login: 1,
  displayName: 1,
  points: 1,
  messages: 1,
  emotes: 1,
  wins: 1,
  'team.bst': 1,
  'team.name': 1,
  'team.sprite': 1,
  'team.tier': 1,
  'team.shiny': 1,
} as const;

/** Lo mínimo de cada Pokémon para dibujar el equipo en los rankings. */
export interface TeamPreview {
  name: string;
  sprite: string;
  tier: Tier;
  shiny: boolean;
}

export function rankUsers(users: UserDoc[], by: RankBy, limit: number) {
  return users
    .map((u) => ({
      login: u.login,
      displayName: u.displayName,
      value: metric(u, by),
      team: u.team.map((p): TeamPreview => ({ name: p.name, sprite: p.sprite, tier: p.tier, shiny: p.shiny })),
    }))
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
  prizes: PrizeEntry[];
  battles: ProfileBattle[];
}

/** Un combate visto desde el perfil de un usuario. */
export interface ProfileBattle {
  at: number;
  opponent: string;
  won: boolean;
  /** Duelos ganados por el dueño del perfil frente a los perdidos, p. ej. «4 – 2». */
  score: string;
  rewarded: boolean;
}

const PROFILE_PRIZES = 20;
const PROFILE_BATTLES = 10;

export function profileBattles(battles: BattleDoc[], userId: string): ProfileBattle[] {
  return battles
    .filter((b) => b.status === 'finished' && b.finishedAt !== null)
    .sort((a, b) => b.finishedAt! - a.finishedAt!)
    .slice(0, PROFILE_BATTLES)
    .map((b) => {
      const mine = b.challengerId === userId ? 'A' : 'B';
      const wins = b.duels.filter((d) => d.winner === mine).length;
      return {
        at: b.finishedAt!,
        opponent: mine === 'A' ? b.opponentLogin : b.challengerLogin,
        won: b.winnerId === userId,
        score: `${wins} – ${b.duels.length - wins}`,
        rewarded: b.rewarded === true,
      };
    });
}

export function publicProfile(
  user: UserDoc | null,
  battles: BattleDoc[] = [],
): { status: 200; body: PublicProfile } | { status: 404; body: { error: 'not_found' } } {
  if (!user) return { status: 404, body: { error: 'not_found' } };
  const { login, displayName, points, messages, emotes, wins, awardCount, team } = user;
  const prizes = [...(user.prizes ?? [])].reverse().slice(0, PROFILE_PRIZES);
  return {
    status: 200,
    body: {
      login,
      displayName,
      points,
      messages,
      emotes,
      wins,
      awardCount,
      team,
      prizes,
      battles: profileBattles(battles, user.twitchId),
    },
  };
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
