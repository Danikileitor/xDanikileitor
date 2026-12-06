import type { Db } from 'mongodb';
import type { ActivityDoc, BattleDoc, ConfigDoc, PokemonSpecies, UserDoc } from '../../../shared/types';
import { defaultConfig } from './config';
import type { Repo } from './repo';

const EVENT_TTL_SECONDS = 7 * 24 * 3600;
const ACTIVITY_TTL_SECONDS = 2 * 24 * 3600;
let indexesReady = false;

async function ensureIndexes(db: Db) {
  if (indexesReady) return;
  await Promise.all([
    db.collection('events').createIndex({ id: 1 }, { unique: true }),
    db.collection('events').createIndex({ createdAt: 1 }, { expireAfterSeconds: EVENT_TTL_SECONDS }),
    db.collection('users').createIndex({ twitchId: 1 }, { unique: true }),
    db.collection('users').createIndex({ login: 1 }),
    db.collection('battles').createIndex({ challengerId: 1, createdAt: -1 }),
    db.collection('battles').createIndex({ opponentId: 1, finishedAt: -1 }),
    db.collection('activity').createIndex({ at: -1 }),
    db.collection('activity').createIndex({ createdAt: 1 }, { expireAfterSeconds: ACTIVITY_TTL_SECONDS }),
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
    async releaseEvent(id) {
      await db.collection('events').deleteOne({ id });
    },
    async getUserById(twitchId) {
      return strip(await users.findOne({ twitchId })) as UserDoc | null;
    },
    async listUsers(afterId, limit) {
      const docs = await users
        .find(afterId ? { twitchId: { $gt: afterId } } : {}, { projection: { twitchId: 1, login: 1, displayName: 1 } })
        .sort({ twitchId: 1 })
        .limit(limit)
        .toArray();
      return docs.map((d) => ({ id: d.twitchId as string, login: d.login as string, displayName: d.displayName as string }));
    },
    async getUserByLogin(login) {
      return strip(await users.findOne({ login: login.toLowerCase() })) as UserDoc | null;
    },
    // Escritura condicional por versión: si otra invocación guardó primero, no coincide ningún documento
    // (o la inserción choca con el índice único) y se devuelve false para que quien llama relea y repita.
    async saveUser(user) {
      if (user.version === undefined) {
        try {
          await users.insertOne({ ...user, version: 1 });
        } catch (err: any) {
          if (err?.code === 11000) return false;
          throw err;
        }
        user.version = 1;
        return true;
      }
      const result = await users.replaceOne(
        { twitchId: user.twitchId, version: user.version },
        { ...user, version: user.version + 1 },
      );
      if (result.matchedCount !== 1) return false;
      user.version += 1;
      return true;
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
    async claimBattle(battle) {
      const result = await battles.updateOne(
        { challengerId: battle.challengerId, createdAt: battle.createdAt, status: 'pending' },
        { $set: { status: 'resolving' } },
      );
      return result.modifiedCount === 1;
    },
    async saveBattle(battle) {
      await battles.replaceOne({ challengerId: battle.challengerId, createdAt: battle.createdAt }, battle);
    },
    async recordActivity(entry) {
      await db.collection('activity').insertOne({ ...entry, createdAt: new Date(entry.at) });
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
