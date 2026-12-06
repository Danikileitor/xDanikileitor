import type { Config } from '@netlify/functions';
import type { Tier } from '../../shared/types';
import { auditTo } from './_lib/audit';
import { getDb } from './_lib/db';
import { giftToUsers } from './_lib/handlers';
import { isAdmin } from './_lib/oauthState';
import { createAdminDeps } from './_lib/runtime';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  });

const BUDGET_MS = 7_000;
const PAGE = 200;
const MAX_LOGINS = 200;
const TIERS: Tier[] = ['C', 'B', 'A', 'S', 'Z'];
const LOGIN = /^[a-z0-9_]{1,25}$/;

interface Body {
  mode?: unknown;
  logins?: unknown;
  after?: unknown;
  count?: unknown;
  tier?: unknown;
  announce?: unknown;
}

/**
 * POST /api/admin-gift con `Authorization: Bearer ADMIN_SECRET`. Cuerpo:
 *  - mode "users" + logins: ["ana", "bea"]  → regalo a esos usuarios (los que no existan se devuelven en `notFound`)
 *  - mode "all" (+ after opcional)           → regalo a todos, por lotes
 * count (1–6), tier (C–Z), announce (bool). Si `finished` es false, repetir con `remaining` / `nextAfter`.
 */
export default async (req: Request): Promise<Response> => {
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!isAdmin(bearer, process.env.ADMIN_SECRET)) return json({ error: 'unauthorized' }, 401);
  if (req.method !== 'POST') return json({ error: 'use POST' }, 405);

  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body) return json({ error: 'cuerpo no válido' }, 400);
  const count = Number(body.count);
  if (!Number.isInteger(count) || count < 1 || count > 6)
    return json({ error: 'count debe ser un entero de 1 a 6' }, 400);
  if (!TIERS.includes(body.tier as Tier)) return json({ error: 'tier no válido' }, 400);
  const options = {
    count,
    tier: body.tier as Tier,
    announce: body.announce !== false,
  };

  const started = Date.now();
  const deadline = started + BUDGET_MS;
  try {
    const deps = await createAdminDeps(await getDb());

    if (body.mode === 'users') {
      const raw = Array.isArray(body.logins) ? body.logins : [];
      const logins = [...new Set(raw.map((l) => String(l).trim().replace(/^@/, '').toLowerCase()).filter(Boolean))];
      if (logins.length === 0 || logins.length > MAX_LOGINS || logins.some((l) => !LOGIN.test(l)))
        return json({ error: `indica entre 1 y ${MAX_LOGINS} usuarios válidos` }, 400);

      const found: { id: string; login: string; displayName: string }[] = [];
      const notFound: string[] = [];
      for (const login of logins) {
        const user = await deps.repo.getUserByLogin(login);
        if (user)
          found.push({
            id: user.twitchId,
            login: user.login,
            displayName: user.displayName,
          });
        else notFound.push(login);
      }
      const result = await giftToUsers(deps, found, options, deadline);
      await auditTo(
        await getDb(),
        'regalo',
        `${options.count}× tier ${options.tier} a ${found.map((f) => '@' + f.login).join(', ')} (${result.gifted} regalos)`,
      );
      return json({
        ...result,
        notFound,
        remaining: found.slice(result.processed).map((f) => f.login),
      });
    }

    if (body.mode === 'all') {
      let after = typeof body.after === 'string' && body.after ? body.after : null;
      let processed = 0;
      let gifted = 0;
      for (;;) {
        const page = await deps.repo.listUsers(after, PAGE);
        if (page.length === 0) return json({ processed, gifted, finished: true });
        const result = await giftToUsers(deps, page, options, deadline);
        processed += result.processed;
        gifted += result.gifted;
        await auditTo(
          await getDb(),
          'regalo',
          `${options.count}× tier ${options.tier} a todos: lote de ${result.processed} usuarios (${result.gifted} regalos)`,
        );
        if (!result.finished) {
          const last = page[result.processed - 1]?.id ?? after;
          return json({ processed, gifted, finished: false, nextAfter: last });
        }
        after = page[page.length - 1].id;
        if (page.length < PAGE) return json({ processed, gifted, finished: true });
        if (Date.now() >= deadline) return json({ processed, gifted, finished: false, nextAfter: after });
      }
    }

    return json({ error: 'mode debe ser "users" o "all"' }, 400);
  } catch (err) {
    console.error('admin-gift failed', err);
    return json({ error: err instanceof Error ? err.message : 'unknown' }, 500);
  }
};

export const config: Config = { path: '/api/admin-gift' };
