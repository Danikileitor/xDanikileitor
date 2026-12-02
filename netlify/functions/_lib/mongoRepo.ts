import type { Db } from 'mongodb';
import type { BattleDoc, ConfigDoc, PokemonSpecies, UserDoc } from '../../../shared/types';
import { defaultConfig } from './config';
import type { Repo } from './repo';

const EVENT_TTL_SECONDS = 7 * 24 * 3600;
let indexesReady = false;

async function ensureIndexes(db: Db) {
  if (indexesReady) return;
  await Promise.all([
    db.collection('events').createIndex({ id: 1 }, { unique: true }),
    db.collection('events').createIndex({ createdAt: 1 }, { expireAfterSeconds: EVENT_TTL_SECONDS }),
    db.collection('users').createIndex({ twitchId: 1 }, { unique: true }),
    db.collection('users').createIndex({ login: 1 }),
    db.collection('battles').createIndex({ challengerId: 1, createdAt: -1 }),
  ]);
  indexesReady = true;
}

export async function createMongoRepo(db: Db): Promise<Repo> {
  await ensureIndexes(db);
  const users = db.collection<UserDoc>('users');
  const battles = db.collection<BattleDoc>('battles');
  const pool = db.collection<PokemonSpecies>('pokemon_pool');
  const config = db.collection<ConfigDoc & { _id: string }>('config');
  const strip = <T extends { _id?: unknown }>(doc: T | null) => {
    if (!doc) return null;
    const { _id, ...rest } = doc;
    return rest as Omit<T, '_id'>;
  };

  return {
    async claimEvent(id) {
      try {
        await db.collection('events').insertOne({ id, createdAt: new Date() });
        return true;
      } catch (err: any) {
        if (err?.code === 11000) return false;
        throw err;
      }
    },
    async getUserById(twitchId) {
      return strip(await users.findOne({ twitchId })) as UserDoc | null;
    },
    async getUserByLogin(login) {
      return strip(await users.findOne({ login: login.toLowerCase() })) as UserDoc | null;
    },
    async saveUser(user) {
      await users.replaceOne({ twitchId: user.twitchId }, user, { upsert: true });
    },
    async getPool() {
      return (await pool.find({}, { projection: { _id: 0 } }).toArray()) as PokemonSpecies[];
    },
    async getConfig() {
      const stored = await config.findOne({ _id: 'main' });
      return { ...defaultConfig(), ...(strip(stored) ?? {}) } as ConfigDoc;
    },
    async findOpenByChallenger(challengerId) {
      return strip(await battles.findOne({ challengerId, status: 'pending' })) as BattleDoc | null;
    },
    async findPendingForOpponent(opponentId, challengerId) {
      return strip(
        await battles.findOne({ opponentId, challengerId, status: 'pending' }, { sort: { createdAt: -1 } }),
      ) as BattleDoc | null;
    },
    async insertBattle(battle) {
      await battles.insertOne({ ...battle });
    },
    async saveBattle(battle) {
      await battles.replaceOne({ challengerId: battle.challengerId, createdAt: battle.createdAt }, battle);
    },
    async lastWinForPair(a, b) {
      const last = await battles.findOne(
        {
          status: 'finished',
          rewarded: true,
          $or: [
            { challengerId: a, opponentId: b },
            { challengerId: b, opponentId: a },
          ],
        },
        { sort: { finishedAt: -1 } },
      );
      return last?.finishedAt ?? null;
    },
  };
}
