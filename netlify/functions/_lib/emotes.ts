const CACHE_TTL_MS = 10 * 60_000;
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

export async function fetchSevenTvEmoteNames(
  twitchUserId: string,
  fetchFn: typeof fetch = fetch,
): Promise<Set<string>> {
  const cached = cache.get(twitchUserId);
  if (cached && cached.expiresAt > Date.now()) return cached.names;

  try {
    const res = await fetchFn(`https://7tv.io/v3/users/twitch/${twitchUserId}`);
    if (!res.ok) return new Set();
    const body = (await res.json()) as { emote_set?: { emotes?: { name: string }[] } };
    const names = new Set((body.emote_set?.emotes ?? []).map((e) => e.name));
    cache.set(twitchUserId, { names, expiresAt: Date.now() + CACHE_TTL_MS });
    return names;
  } catch {
    return new Set();
  }
}
