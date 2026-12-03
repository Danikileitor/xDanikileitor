import type { Config } from '@netlify/functions';
import type { UserDoc } from '../../shared/types';
import { getDb } from './_lib/db';
import { json, serverError } from './_lib/http';
import { publicProfile } from './_lib/queries';

export default async (req: Request): Promise<Response> => {
  try {
    const login = (new URL(req.url).searchParams.get('login') ?? '').toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!login) return json({ error: 'not_found' }, { status: 404 });

    const user = await (await getDb()).collection<UserDoc>('users').findOne({ login });
    const result = publicProfile(user);
    return json(result.body, { status: result.status, ttl: 10 });
  } catch (err) {
    return serverError(err);
  }
};

export const config: Config = { path: '/api/usuario' };
