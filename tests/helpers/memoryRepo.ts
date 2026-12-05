import type { ActivityDoc, BattleDoc, ConfigDoc, PokemonSpecies, UserDoc } from '../../shared/types';
import type { Repo } from '../../netlify/functions/_lib/repo';

const clone = <T>(value: T): T => structuredClone(value);

/** Hace que las primeras `count` llamadas esperen entre sí, para forzar que dos invocaciones se solapen. */
function barrier(count?: number) {
  if (!count) return async () => {};
  let arrived = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  return async () => {
    arrived += 1;
    if (arrived >= count) release();
    await gate;
  };
}

export function createMemoryRepo(
  seed: {
    pool?: PokemonSpecies[];
    users?: UserDoc[];
    config?: Partial<ConfigDoc>;
    barriers?: { getUserById?: number; findPendingForOpponent?: number };
  } = {},
) {
  const events = new Set<string>();
  const activity: ActivityDoc[] = [];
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
  for (const u of seed.users ?? []) users.set(u.twitchId, clone({ ...u, version: 1 }));

  const controls = { failNextSave: false };
  const waitForUserRead = barrier(seed.barriers?.getUserById);
  const waitForPendingRead = barrier(seed.barriers?.findPendingForOpponent);

  const repo: Repo = {
    async claimEvent(id) {
      if (events.has(id)) return false;
      events.add(id);
      return true;
    },
    async releaseEvent(id) {
      events.delete(id);
    },
    async getUserById(twitchId) {
      await waitForUserRead();
      const u = users.get(twitchId);
      return u ? clone(u) : null;
    },
    async listUsers(afterId, limit) {
      return [...users.values()]
        .filter((u) => !afterId || u.twitchId > afterId)
        .sort((a, b) => (a.twitchId < b.twitchId ? -1 : 1))
        .slice(0, limit)
        .map((u) => ({ id: u.twitchId, login: u.login, displayName: u.displayName }));
    },
    async getUserByLogin(login) {
      for (const u of users.values()) if (u.login === login) return clone(u);
      return null;
    },
    // Escritura condicional como la de Mongo: solo gana quien parte de la versión vigente.
    async saveUser(user) {
      if (controls.failNextSave) {
        controls.failNextSave = false;
        throw new Error('mongo down');
      }
      const stored = users.get(user.twitchId);
      if (user.version === undefined) {
        if (stored) return false;
        user.version = 1;
      } else {
        if (!stored || stored.version !== user.version) return false;
        user.version += 1;
      }
      users.set(user.twitchId, clone(user));
      return true;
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
      await waitForPendingRead();
      const b = [...battles]
        .reverse()
        .find((x) => x.opponentId === opponentId && x.challengerId === challengerId && x.status === 'pending');
      return b ? clone(b) : null;
    },
    async insertBattle(battle) {
      battles.push(clone(battle));
    },
    async claimBattle(battle) {
      const b = battles.find(
        (x) => x.challengerId === battle.challengerId && x.createdAt === battle.createdAt && x.status === 'pending',
      );
      if (!b) return false;
      b.status = 'resolving';
      return true;
    },
    async saveBattle(battle) {
      const i = battles.findIndex((x) => x.challengerId === battle.challengerId && x.createdAt === battle.createdAt);
      if (i >= 0) battles[i] = clone(battle);
    },
    async recordActivity(entry) {
      activity.push(clone(entry));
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

  return { repo, users, battles, config, events, pool, controls, activity };
}
