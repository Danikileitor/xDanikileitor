import type { Config } from '@netlify/functions';
import type { UserDoc } from '../../shared/types';
import { getDb } from './_lib/db';
import { json, serverError } from './_lib/http';
import { searchPrefix } from './_lib/queries';

export default async (req: Request): Promise<Response> => {
  try {
    const prefix = searchPrefix(new URL(req.url).searchParams.get('q'));
    if (!prefix) return json({ items: [] });

    // Rango en vez de regex: usa el índice por login y no interpreta la entrada del usuario como patrón.
    const docs = await (await getDb())
      .collection<UserDoc>('users')
      .find({ login: { $gte: prefix, $lt: prefix + '￿' } }, { projection: { _id: 0, login: 1, displayName: 1 } })
      .sort({ login: 1 })
      .limit(10)
      .toArray();

    return json({ items: docs.map((d) => ({ login: d.login, displayName: d.displayName })) }, { ttl: 10 });
  } catch (err) {
    return serverError(err);
  }
};

export const config: Config = { path: '/api/buscar' };
