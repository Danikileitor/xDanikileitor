import type { Config } from '@netlify/functions';
import { addBotLogin } from './_lib/config';
import { getDb } from './_lib/db';
import { createState, isAdmin, verifyState } from './_lib/oauthState';
import { createMongoRepo } from './_lib/mongoRepo';
import { oauthConfig, tokenStore } from './_lib/runtime';
import { exchangeCode, scopesFor } from './_lib/twitchApi';

const html = (body: string, status = 200) =>
  new Response(`<!doctype html><meta charset="utf-8"><body style="font-family:sans-serif;padding:2rem">${body}</body>`, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });

/**
 * GET /api/twitch-auth?role=broadcaster|bot&key=ADMIN_SECRET → redirige a Twitch.
 * GET /api/twitch-auth?code=...&state=...                    → callback: guarda el token cifrado.
 */
export default async (req: Request): Promise<Response> => {
  const url = new URL(req.url);
  const adminSecret = process.env.ADMIN_SECRET;
  const siteUrl = (process.env.SITE_URL ?? url.origin).replace(/\/$/, '');
  const redirectUri = `${siteUrl}/api/twitch-auth`;

  const code = url.searchParams.get('code');
  if (code) {
    const state = verifyState(url.searchParams.get('state') ?? '', adminSecret ?? '', Date.now());
    if (!adminSecret || !state.ok) return html('Enlace de autorización caducado o no válido. Vuelve a empezar.', 400);

    try {
      const { clientId, clientSecret } = oauthConfig();
      const token = await exchangeCode(code, { clientId, clientSecret, redirectUri, now: Date.now() });
      const db = await getDb();

      if (state.role === 'broadcaster' && token.userId !== process.env.TWITCH_BROADCASTER_ID) {
        return html(
          `La cuenta autorizada (${token.login}) no coincide con TWITCH_BROADCASTER_ID. No se ha guardado nada.`,
          400,
        );
      }
      await tokenStore(db).put(state.role, token);
      const repo = await createMongoRepo(db); // asegura índices

      if (state.role === 'bot') {
        // Los mensajes del propio bot no deben puntuar: se añade su login a la lista de exclusión.
        const current = await repo.getConfig();
        await db
          .collection<{ _id: string }>('config')
          .updateOne({ _id: 'main' }, { $set: { botLogins: addBotLogin(current.botLogins, token.login) } }, { upsert: true });
      }
      return html(`✅ Cuenta <b>${token.login}</b> autorizada como <b>${state.role}</b>. Ya puedes cerrar esta pestaña.`);
    } catch (err) {
      console.error('twitch-auth callback failed', err);
      return html('No se pudo completar la autorización. Revisa los logs de la función.', 500);
    }
  }

  if (!isAdmin(url.searchParams.get('key'), adminSecret)) return html('No autorizado.', 401);
  const role = url.searchParams.get('role');
  if (role !== 'broadcaster' && role !== 'bot') return html('Usa ?role=broadcaster o ?role=bot.', 400);

  const { clientId } = oauthConfig();
  const config = await (await createMongoRepo(await getDb())).getConfig();
  const authorize = new URL('https://id.twitch.tv/oauth2/authorize');
  authorize.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: scopesFor(role, config.affiliate).join(' '),
    state: createState(role, adminSecret!, Date.now()),
    force_verify: 'true',
  }).toString();
  return Response.redirect(authorize.toString(), 302);
};

export const config: Config = { path: '/api/twitch-auth' };
