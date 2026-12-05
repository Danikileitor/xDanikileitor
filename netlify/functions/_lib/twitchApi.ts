import type { Role, TokenData } from "./tokens";

const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const HELIX = "https://api.twitch.tv/helix";
const MAX_CHAT_LENGTH = 500;

export interface Subscription {
  type: string;
  version: string;
}

export function neededSubscriptions(affiliate: boolean): Subscription[] {
  const base: Subscription[] = [
    { type: "channel.chat.message", version: "1" },
    { type: "channel.follow", version: "2" },
  ];
  if (!affiliate) return base;
  return [
    ...base,
    { type: "channel.subscribe", version: "1" },
    { type: "channel.subscription.gift", version: "1" },
    { type: "channel.subscription.message", version: "1" },
    { type: "channel.cheer", version: "1" },
  ];
}

export function scopesFor(role: Role, affiliate: boolean): string[] {
  if (role === "bot") return ["user:read:chat", "user:write:chat", "user:bot"];
  // user:bot y channel:bot: con webhooks (token de app) Twitch los exige para leer el chat; channel:bot además
  // permite que una cuenta bot lea el chat de este canal más adelante.
  const scopes = [
    "user:read:chat",
    "user:write:chat",
    "user:bot",
    "channel:bot",
    "moderator:read:followers",
  ];
  return affiliate
    ? [...scopes, "channel:read:subscriptions", "bits:read"]
    : scopes;
}

export function buildSubscriptionRequest(
  sub: Subscription,
  ctx: {
    broadcasterId: string;
    chatUserId: string;
    callback: string;
    secret: string;
  },
) {
  let condition: Record<string, string>;
  if (sub.type === "channel.chat.message") {
    condition = {
      broadcaster_user_id: ctx.broadcasterId,
      user_id: ctx.chatUserId,
    };
  } else if (sub.type === "channel.follow") {
    condition = {
      broadcaster_user_id: ctx.broadcasterId,
      moderator_user_id: ctx.broadcasterId,
    };
  } else {
    condition = { broadcaster_user_id: ctx.broadcasterId };
  }
  return {
    type: sub.type,
    version: sub.version,
    condition,
    transport: {
      method: "webhook",
      callback: ctx.callback,
      secret: ctx.secret,
    },
  };
}

async function failure(
  res: Response | { status: number; text?: () => Promise<string> },
  what: string,
): Promise<never> {
  const detail = "text" in res && res.text ? await res.text() : "";
  throw new Error(`${what} falló (${res.status}) ${detail}`.trim());
}

interface OAuthConfig {
  clientId: string;
  clientSecret: string;
  now: number;
}

function toTokenData(
  body: {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    scope?: string[];
  },
  now: number,
  identity: { userId: string; login: string },
): TokenData {
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    expiresAt: now + body.expires_in * 1000,
    scopes: body.scope ?? [],
    ...identity,
  };
}

export async function exchangeCode(
  code: string,
  cfg: OAuthConfig & { redirectUri: string },
  fetchFn: typeof fetch = fetch,
): Promise<TokenData> {
  const res = await fetchFn(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: cfg.redirectUri,
    }).toString(),
  });
  if (!res.ok) return failure(res, "Intercambio del código OAuth");
  const body = await res.json();

  const me = await fetchFn(`${HELIX}/users`, {
    headers: {
      Authorization: `Bearer ${body.access_token}`,
      "Client-Id": cfg.clientId,
    },
  });
  if (!me.ok) return failure(me, "Consulta del usuario autorizado");
  const user = (await me.json()).data?.[0];
  if (!user) throw new Error("Twitch no devolvió el usuario autorizado");

  return toTokenData(body, cfg.now, { userId: user.id, login: user.login });
}

export async function refreshAccessToken(
  token: TokenData,
  cfg: OAuthConfig,
  fetchFn: typeof fetch = fetch,
): Promise<TokenData> {
  const res = await fetchFn(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      grant_type: "refresh_token",
      refresh_token: token.refreshToken,
    }).toString(),
  });
  if (!res.ok) return failure(res, "Renovación del token");
  return toTokenData(await res.json(), cfg.now, {
    userId: token.userId,
    login: token.login,
  });
}

/** Número total de followers. Requiere el token del streamer con el scope moderator:read:followers. */
export async function fetchFollowerCount(
  ctx: { accessToken: string; clientId: string; broadcasterId: string },
  fetchFn: typeof fetch = fetch,
): Promise<number> {
  const res = await fetchFn(
    `${HELIX}/channels/followers?broadcaster_id=${ctx.broadcasterId}&first=1`,
    {
      headers: {
        Authorization: `Bearer ${ctx.accessToken}`,
        "Client-Id": ctx.clientId,
      },
    },
  );
  if (!res.ok) return failure(res, "Consulta de followers");
  const body = (await res.json()) as { total?: number };
  return body.total ?? 0;
}

/** Token de aplicación (client credentials), el que se usa para gestionar las suscripciones de EventSub. */
export async function fetchAppToken(
  creds: { clientId: string; clientSecret: string },
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  const res = await fetchFn("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      grant_type: "client_credentials",
    }).toString(),
  });
  if (!res.ok)
    throw new Error(`Token de aplicación: Twitch respondió ${res.status}`);
  return (await res.json()).access_token as string;
}

/** Busca un usuario de Twitch por su login. Devuelve su id real (el que usan los eventos) o null si no existe. */
export async function fetchTwitchUser(
  ctx: { accessToken: string; clientId: string },
  login: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ id: string; login: string; displayName: string } | null> {
  const res = await fetchFn(
    `${HELIX}/users?login=${encodeURIComponent(login.toLowerCase())}`,
    {
      headers: {
        Authorization: `Bearer ${ctx.accessToken}`,
        "Client-Id": ctx.clientId,
      },
    },
  );
  if (!res.ok) return failure(res, "Búsqueda de usuario");
  const user = (
    (await res.json()) as {
      data?: { id: string; login: string; display_name: string }[];
    }
  ).data?.[0];
  return user
    ? { id: user.id, login: user.login, displayName: user.display_name }
    : null;
}

/** Fotos de perfil de Twitch por login (hasta 100 por petición). Si Twitch falla devuelve lo que haya: son solo adorno. */
export async function fetchAvatars(
  ctx: { accessToken: string; clientId: string },
  logins: string[],
  fetchFn: typeof fetch = fetch,
): Promise<Record<string, string>> {
  const unique = [...new Set(logins.map((l) => l.toLowerCase()))];
  const out: Record<string, string> = {};
  for (let i = 0; i < unique.length; i += 100) {
    const query = unique
      .slice(i, i + 100)
      .map((l) => `login=${encodeURIComponent(l)}`)
      .join("&");
    try {
      const res = await fetchFn(`${HELIX}/users?${query}`, {
        headers: {
          Authorization: `Bearer ${ctx.accessToken}`,
          "Client-Id": ctx.clientId,
        },
      });
      if (!res.ok) continue;
      const body = (await res.json()) as {
        data?: { login: string; profile_image_url: string }[];
      };
      for (const u of body.data ?? [])
        out[u.login.toLowerCase()] = u.profile_image_url;
    } catch {
      /* sin foto, se enseña la inicial */
    }
  }
  return out;
}

export interface Follower {
  id: string;
  login: string;
  displayName: string;
}

/** Todos los followers actuales, página a página (100 por página). Requiere moderator:read:followers. */
export async function fetchAllFollowers(
  ctx: { accessToken: string; clientId: string; broadcasterId: string },
  fetchFn: typeof fetch = fetch,
  maxPages = 200,
): Promise<Follower[]> {
  const followers: Follower[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const after = cursor ? `&after=${encodeURIComponent(cursor)}` : "";
    const res = await fetchFn(
      `${HELIX}/channels/followers?broadcaster_id=${ctx.broadcasterId}&first=100${after}`,
      {
        headers: {
          Authorization: `Bearer ${ctx.accessToken}`,
          "Client-Id": ctx.clientId,
        },
      },
    );
    if (!res.ok) return failure(res, "Lista de followers");
    const body = (await res.json()) as {
      data?: { user_id: string; user_login: string; user_name: string }[];
      pagination?: { cursor?: string };
    };
    for (const f of body.data ?? [])
      followers.push({
        id: f.user_id,
        login: f.user_login,
        displayName: f.user_name,
      });
    cursor = body.pagination?.cursor;
    if (!cursor) break;
  }
  return followers;
}

export async function sendChatMessage(
  ctx: {
    getSender: () => Promise<{ accessToken: string; userId: string }>;
    broadcasterId: string;
    clientId: string;
  },
  text: string,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const sender = await ctx.getSender();
  const res = await fetchFn(`${HELIX}/chat/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${sender.accessToken}`,
      "Client-Id": ctx.clientId,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      broadcaster_id: ctx.broadcasterId,
      sender_id: sender.userId,
      message: text.slice(0, MAX_CHAT_LENGTH),
    }),
  });
  if (!res.ok) return failure(res, "Envío al chat");
}
