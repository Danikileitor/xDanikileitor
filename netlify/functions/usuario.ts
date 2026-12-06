import type { Config } from '@netlify/functions';
import type { BattleDoc, UserDoc } from '../../shared/types';
import { getDb } from './_lib/db';
import { json, serverError } from './_lib/http';
import { publicProfile } from './_lib/queries';

export default async (req: Request): Promise<Response> => {
  try {
    const login = (new URL(req.url).searchParams.get('login') ?? '').toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!login) return json({ error: 'not_found' }, { status: 404 });

    const db = await getDb();
    const user = await db.collection<UserDoc>('users').findOne({ login });
    const battles = user
      ? await db
          .collection<BattleDoc>('battles')
          .find(
            { status: 'finished', $or: [{ challengerId: user.twitchId }, { opponentId: user.twitchId }] },
            { projection: { _id: 0 } },
          )
          .sort({ finishedAt: -1 })
          .limit(10)
          .toArray()
      : [];
    const result = publicProfile(user, battles as BattleDoc[]);
    return json(result.body, { status: result.status, ttl: 10 });
  } catch (err) {
    return serverError(err);
  }
};

export const config: Config = { path: '/api/usuario' };
