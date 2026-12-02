import type { Config } from '@netlify/functions';
import type { BattleDoc } from '../../shared/types';
import { getDb } from './_lib/db';
import { json, serverError } from './_lib/http';
import { splitBattles } from './_lib/queries';

export default async (): Promise<Response> => {
  try {
    const battles = (await getDb()).collection<BattleDoc>('battles');
    const docs = await battles
      .find({ status: { $in: ['pending', 'finished'] } }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(80)
      .toArray();

    const now = Date.now();
    const { active, pending, recent, expiredNow } = splitBattles(docs, now);

    // Caducidad perezosa: los retos de más de 90 s se marcan al consultarlos.
    if (expiredNow.length > 0) {
      await battles.bulkWrite(
        expiredNow.map((b) => ({
          updateOne: {
            filter: { challengerId: b.challengerId, createdAt: b.createdAt, status: 'pending' as const },
            update: { $set: { status: 'expired' as const, finishedAt: now } },
          },
        })),
      );
    }

    return json({ active, pending, recent }, { ttl: 5 });
  } catch (err) {
    return serverError(err);
  }
};

export const config: Config = { path: '/api/combates' };
