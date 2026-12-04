import type { Config } from '@netlify/functions';
import type { ActivityDoc } from '../../shared/types';
import { getDb } from './_lib/db';
import { json, serverError } from './_lib/http';

const LIMIT = 40;

/** Últimas líneas del chat en directo (mensajes y follows), de la más antigua a la más reciente. */
export default async (): Promise<Response> => {
  try {
    const docs = await (await getDb())
      .collection<ActivityDoc>('activity')
      .find({}, { projection: { _id: 0, createdAt: 0 } })
      .sort({ at: -1 })
      .limit(LIMIT)
      .toArray();
    return json({ items: docs.reverse() }, { ttl: 2 });
  } catch (err) {
    return serverError(err);
  }
};

export const config: Config = { path: '/api/actividad' };
