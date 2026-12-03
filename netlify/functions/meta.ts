import type { Config } from '@netlify/functions';
import { getDb } from './_lib/db';
import { json, serverError } from './_lib/http';
import { createMongoRepo } from './_lib/mongoRepo';
import { buildMeta, resolveFollowers } from './_lib/queries';
import { liveFollowerCount } from './_lib/runtime';

export default async (): Promise<Response> => {
  try {
    const db = await getDb();
    const config = await (await createMongoRepo(db)).getConfig();
    const now = Date.now();

    const { current, refreshed } = await resolveFollowers({ now, config, fetchLive: () => liveFollowerCount(db) });
    if (refreshed) {
      await db
        .collection<{ _id: string }>('config')
        .updateOne({ _id: 'main' }, { $set: { lastFollowers: current, lastFollowersAt: now } }, { upsert: true });
    }

    return json(buildMeta(config, current), { ttl: 30 });
  } catch (err) {
    return serverError(err);
  }
};

export const config: Config = { path: '/api/meta' };
