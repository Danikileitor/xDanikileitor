import type { BattleDoc, ConfigDoc, PokemonSpecies, UserDoc } from '../../shared/types';
import type { Repo } from '../../netlify/functions/_lib/repo';

const clone = <T>(value: T): T => structuredClone(value);

export function createMemoryRepo(seed: { pool?: PokemonSpecies[]; users?: UserDoc[]; config?: Partial<ConfigDoc> } = {}) {
  const events = new Set<string>();
  const users = new Map<string, UserDoc>();
  const battles: BattleDoc[] = [];
  const pool = seed.pool ?? [];
  const config: ConfigDoc = {
    affiliate: false,
    followerGoal: 100,
    milestones: [],
    lastFollowers: null,
    botLogins: ['nightbot'],
    ...seed.config,
  };
  for (const u of seed.users ?? []) users.set(u.twitchId, clone(u));

  const repo: Repo = {
    async claimEvent(id) {
      if (events.has(id)) return false;
      events.add(id);
      return true;
    },
    async getUserById(twitchId) {
      const u = users.get(twitchId);
      return u ? clone(u) : null;
    },
    async getUserByLogin(login) {
      for (const u of users.values()) if (u.login === login) return clone(u);
      return null;
    },
    async saveUser(user) {
      users.set(user.twitchId, clone(user));
    },
    async getPool() {
      return clone(pool);
    },
    async getConfig() {
      return clone(config);
    },
    async findOpenByChallenger(challengerId) {
      const b = battles.find((x) => x.challengerId === challengerId && x.status === 'pending');
      return b ? clone(b) : null;
    },
    async findPendingForOpponent(opponentId, challengerId) {
      const b = [...battles]
        .reverse()
        .find((x) => x.opponentId === opponentId && x.challengerId === challengerId && x.status === 'pending');
      return b ? clone(b) : null;
    },
    async insertBattle(battle) {
      battles.push(clone(battle));
    },
    async saveBattle(battle) {
      const i = battles.findIndex((x) => x.challengerId === battle.challengerId && x.createdAt === battle.createdAt);
      if (i >= 0) battles[i] = clone(battle);
    },
    async lastWinForPair(a, b) {
      const times = battles
        .filter(
          (x) =>
            x.status === 'finished' &&
            x.rewarded === true &&
            ((x.challengerId === a && x.opponentId === b) || (x.challengerId === b && x.opponentId === a)),
        )
        .map((x) => x.finishedAt ?? 0);
      return times.length ? Math.max(...times) : null;
    },
  };

  return { repo, users, battles, config, events };
}
