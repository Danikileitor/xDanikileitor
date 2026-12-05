import type { Config } from "@netlify/functions";
import type { UserDoc } from "../../shared/types";
import { getDb } from "./_lib/db";
import { json, serverError } from "./_lib/http";
import { oauthConfig } from "./_lib/runtime";
import { fetchAppToken, fetchAvatars } from "./_lib/twitchApi";
import { parseLimit, parseRankBy, rankUsers } from "./_lib/queries";

const AVATAR_TTL_MS = 60 * 60 * 1000;
const avatarCache = new Map<string, { url: string | null; until: number }>();
let appToken: { value: string; until: number } | null = null;

/** Fotos de Twitch con caché en memoria (1 h); si algo falla, el ranking sale igual sin fotos. */
async function avatarsFor(logins: string[]): Promise<Record<string, string>> {
  const now = Date.now();
  const missing = logins.filter((l) => (avatarCache.get(l)?.until ?? 0) <= now);
  if (missing.length > 0) {
    try {
      const creds = oauthConfig();
      if (!appToken || appToken.until <= now)
        appToken = {
          value: await fetchAppToken(creds),
          until: now + 30 * 60 * 1000,
        };
      const found = await fetchAvatars(
        { accessToken: appToken.value, clientId: creds.clientId },
        missing,
      );
      for (const l of missing)
        avatarCache.set(l, {
          url: found[l] ?? null,
          until: now + AVATAR_TTL_MS,
        });
    } catch {
      /* sin fotos esta vez */
    }
  }
  const out: Record<string, string> = {};
  for (const l of logins) {
    const url = avatarCache.get(l)?.url;
    if (url) out[l] = url;
  }
  return out;
}

export default async (req: Request): Promise<Response> => {
  try {
    const url = new URL(req.url);
    const by = parseRankBy(url.searchParams.get("by"));
    const limit = parseLimit(url.searchParams.get("limit"));
    const users = (await getDb()).collection<UserDoc>("users");

    const projection = {
      _id: 0,
      login: 1,
      displayName: 1,
      points: 1,
      messages: 1,
      emotes: 1,
      wins: 1,
      "team.bst": 1,
    };
    const docs =
      by === "bst"
        ? await users
            .find({ "team.0": { $exists: true } }, { projection })
            .toArray()
        : await users
            .find({ [by]: { $gt: 0 } }, { projection })
            .sort({ [by]: -1, login: 1 })
            .limit(limit)
            .toArray();

    const ranked = rankUsers(docs as UserDoc[], by, limit);
    const avatars = await avatarsFor(ranked.map((r) => r.login));
    return json(
      { items: ranked.map((r) => ({ ...r, avatar: avatars[r.login] })) },
      { ttl: 30 },
    );
  } catch (err) {
    return serverError(err);
  }
};

export const config: Config = { path: "/api/ranking" };
