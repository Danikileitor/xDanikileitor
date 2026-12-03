const CACHE_TTL_MS = 10 * 60_000;
const FAILURE_TTL_MS = 60_000;
const REQUEST_TIMEOUT_MS = 1_500;
const cache = new Map<string, { names: Set<string>; expiresAt: number }>();

export function countEmotes(input: {
  fragments: { type: string; text: string }[];
  sevenTvNames: Set<string>;
}): number {
  let count = 0;
  for (const fragment of input.fragments) {
    if (fragment.type === 'emote') {
      count++;
    } else if (fragment.type === 'text') {
      for (const word of fragment.text.split(/\s+/)) {
        if (word && input.sevenTvNames.has(word)) count++;
      }
    }
  }
  return count;
}

/**
 * Emotes de 7TV del canal. Con timeout corto (el webhook de Twitch tiene unos 10 s) y, si falla,
 * se recuerda el fallo durante un minuto para no llamar a 7TV en cada mensaje mientras está caído.
 */
export async function fetchSevenTvEmoteNames(
  twitchUserId: string,
  fetchFn: typeof fetch = fetch,
): Promise<Set<string>> {
  const cached = cache.get(twitchUserId);
  if (cached && cached.expiresAt > Date.now()) return cached.names;

  try {
    const res = await fetchFn(`https://7tv.io/v3/users/twitch/${twitchUserId}`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`7TV respondió ${res.status}`);
    const body = (await res.json()) as { emote_set?: { emotes?: { name: string }[] } };
    const names = new Set((body.emote_set?.emotes ?? []).map((e) => e.name));
    cache.set(twitchUserId, { names, expiresAt: Date.now() + CACHE_TTL_MS });
    return names;
  } catch {
    const names = new Set<string>();
    cache.set(twitchUserId, { names, expiresAt: Date.now() + FAILURE_TTL_MS });
    return names;
  }
}
