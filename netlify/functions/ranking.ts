import type { Config } from '@netlify/functions';
import type { UserDoc } from '../../shared/types';
import { getDb } from './_lib/db';
import { json, serverError } from './_lib/http';
import { parseLimit, parseRankBy, rankUsers } from './_lib/queries';

export default async (req: Request): Promise<Response> => {
  try {
    const url = new URL(req.url);
    const by = parseRankBy(url.searchParams.get('by'));
    const limit = parseLimit(url.searchParams.get('limit'));
    const users = (await getDb()).collection<UserDoc>('users');

    const projection = { _id: 0, login: 1, displayName: 1, points: 1, messages: 1, emotes: 1, wins: 1, 'team.bst': 1 };
    const docs =
      by === 'bst'
        ? await users.find({ 'team.0': { $exists: true } }, { projection }).toArray()
        : await users
            .find({ [by]: { $gt: 0 } }, { projection })
            .sort({ [by]: -1, login: 1 })
            .limit(limit)
            .toArray();

    return json({ items: rankUsers(docs as UserDoc[], by, limit) }, { ttl: 30 });
  } catch (err) {
    return serverError(err);
  }
};

export const config: Config = { path: '/api/ranking' };
