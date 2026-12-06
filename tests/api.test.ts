import { describe, expect, it } from "vitest";
import {
  buildMeta,
  parseLimit,
  parseRankBy,
  profileBattles,
  publicProfile,
  RANKING_PROJECTION,
  rankUsers,
  resolveFollowers,
  searchPrefix,
  splitBattles,
} from "../netlify/functions/_lib/queries";
import {
  fetchAllFollowers,
  fetchFollowerCount,
  fetchTwitchUser,
} from "../netlify/functions/_lib/twitchApi";
import { defaultConfig } from "../netlify/functions/_lib/config";
import type { BattleDoc, OwnedPokemon, UserDoc } from "../shared/types";

const mon = (bst: number): OwnedPokemon => ({
  speciesId: 1,
  name: "m",
  types: ["normal"],
  bst,
  tier: "B",
  shiny: false,
  sprite: "",
  obtainedAt: 1,
});

const user = (login: string, over: Partial<UserDoc> = {}): UserDoc => ({
  twitchId: `id-${login}`,
  login,
  displayName: login.toUpperCase(),
  points: 0,
  messages: 0,
  emotes: 0,
  wins: 0,
  team: [],
  awardCount: 0,
  lastScoredAt: 123,
  followed: false,
  createdAt: 1,
  ...over,
});

const battle = (over: Partial<BattleDoc>): BattleDoc => ({
  challengerId: "1",
  challengerLogin: "a",
  opponentId: "2",
  opponentLogin: "b",
  status: "pending",
  winnerId: null,
  duels: [],
  createdAt: 0,
  finishedAt: null,
  ...over,
});

describe("parseRankBy / parseLimit", () => {
  it("defaults to points and falls back on unknown values", () => {
    expect(parseRankBy(null)).toBe("points");
    expect(parseRankBy("hacks")).toBe("points");
    expect(parseRankBy("bst")).toBe("bst");
  });

  it("clamps the limit to 1..100 and defaults to 100", () => {
    expect(parseLimit(null)).toBe(100);
    expect(parseLimit("abc")).toBe(100);
    expect(parseLimit("500")).toBe(100);
    expect(parseLimit("0")).toBe(1);
    expect(parseLimit("5")).toBe(5);
  });
});

describe("rankUsers", () => {
  const users = [
    user("ana", { points: 30, wins: 1, team: [mon(300), mon(400)] }),
    user("bob", { points: 50, wins: 0, team: [mon(900)] }),
    user("cy", { points: 50, wins: 3 }),
    user("dan", { points: 0 }),
  ];

  it("sorts by points descending, breaking ties by login, and drops zeros", () => {
    expect(rankUsers(users, "points", 100).map((r) => r.login)).toEqual([
      "bob",
      "cy",
      "ana",
    ]);
  });

  it("respects the limit", () => {
    expect(rankUsers(users, "points", 1)).toMatchObject([
      { login: "bob", displayName: "BOB", value: 50 },
    ]);
  });

  it("ranks by wins", () => {
    expect(rankUsers(users, "wins", 100).map((r) => r.login)).toEqual([
      "cy",
      "ana",
    ]);
  });

  it("ranks by the BST sum of the team", () => {
    const ranked = rankUsers(users, "bst", 100);
    expect(ranked.map((r) => [r.login, r.value])).toEqual([
      ["bob", 900],
      ["ana", 700],
    ]);
  });
});

describe("RANKING_PROJECTION", () => {
  it("asks the database for every field rankUsers and the team preview read", () => {
    const wanted = [
      "login",
      "displayName",
      "points",
      "messages",
      "emotes",
      "wins",
      "team.bst",
      "team.name",
      "team.sprite",
      "team.tier",
      "team.shiny",
    ];
    for (const field of wanted)
      expect(RANKING_PROJECTION).toHaveProperty([field], 1);
  });
});

describe("rankUsers team preview", () => {
  const p = (
    name: string,
    tier: OwnedPokemon["tier"],
    shiny = false,
  ): OwnedPokemon => ({
    ...mon(300),
    name,
    tier,
    shiny,
    sprite: `${name}.png`,
  });

  it("adds a light preview of each team: name, sprite, tier and shiny, in team order", () => {
    const ranked = rankUsers(
      [
        user("ana", {
          points: 5,
          team: [p("rattata", "C"), p("mewtwo", "Z", true)],
        }),
      ],
      "points",
      10,
    );
    expect(ranked[0].team).toEqual([
      { name: "rattata", sprite: "rattata.png", tier: "C", shiny: false },
      { name: "mewtwo", sprite: "mewtwo.png", tier: "Z", shiny: true },
    ]);
  });

  it("does not leak the rest of the Pokémon data", () => {
    const ranked = rankUsers(
      [user("ana", { points: 5, team: [p("rattata", "C")] })],
      "points",
      10,
    );
    expect(Object.keys(ranked[0].team[0]).sort()).toEqual([
      "name",
      "shiny",
      "sprite",
      "tier",
    ]);
  });

  it("gives an empty team when the user has none", () => {
    expect(
      rankUsers([user("ana", { points: 5 })], "points", 10)[0].team,
    ).toEqual([]);
  });
});

describe("publicProfile", () => {
  it("returns a 404 JSON error for an unknown login", () => {
    expect(publicProfile(null)).toEqual({
      status: 404,
      body: { error: "not_found" },
    });
  });

  it("exposes the profile without internal fields", () => {
    const result = publicProfile(user("ana", { points: 12, team: [mon(300)] }));
    expect(result.status).toBe(200);
    if (result.status === 200) {
      expect(result.body).toMatchObject({
        login: "ana",
        displayName: "ANA",
        points: 12,
      });
      expect(result.body.team).toHaveLength(1);
      expect(result.body).not.toHaveProperty("twitchId");
      expect(result.body).not.toHaveProperty("lastScoredAt");
    }
  });
});

describe("profile history", () => {
  const prize = (at: number, name: string) => ({
    at,
    name,
    tier: "C" as const,
    shiny: false,
    sprite: `${name}.png`,
    outcome: "added" as const,
    gift: false,
  });
  const battle = (over: Partial<BattleDoc>): BattleDoc => ({
    challengerId: "id-ana",
    challengerLogin: "ana",
    opponentId: "id-bea",
    opponentLogin: "bea",
    status: "finished",
    winnerId: "id-ana",
    duels: [
      { a: "x", b: "y", winner: "A" },
      { a: "x", b: "y", winner: "A" },
      { a: "x", b: "y", winner: "B" },
    ],
    rewarded: true,
    createdAt: 1,
    finishedAt: 100,
    ...over,
  });

  it("lists the latest prizes newest first, at most 20", () => {
    const prizes = Array.from({ length: 25 }, (_, i) =>
      prize(i + 1, `m${i + 1}`),
    );
    const result = publicProfile(user("ana", { prizes }));
    if (result.status !== 200) throw new Error("404");
    expect(result.body.prizes).toHaveLength(20);
    expect(result.body.prizes[0].name).toBe("m25");
    expect(result.body.prizes[19].name).toBe("m6");
  });

  it("has an empty history for users that never had one", () => {
    const result = publicProfile(user("ana", {}));
    if (result.status !== 200) throw new Error("404");
    expect(result.body.prizes).toEqual([]);
    expect(result.body.battles).toEqual([]);
  });

  it("describes a battle from the point of view of the profile owner", () => {
    expect(profileBattles([battle({})], "id-ana")).toEqual([
      { at: 100, opponent: "bea", won: true, score: "2 – 1", rewarded: true },
    ]);
    expect(profileBattles([battle({ winnerId: "id-ana" })], "id-bea")).toEqual([
      { at: 100, opponent: "ana", won: false, score: "1 – 2", rewarded: true },
    ]);
  });

  it("keeps only finished battles, newest first, at most 10", () => {
    const list = [
      ...Array.from({ length: 12 }, (_, i) => battle({ finishedAt: i + 1 })),
      battle({ status: "expired", finishedAt: 999 }),
      battle({ status: "pending", finishedAt: null }),
    ];
    const out = profileBattles(list, "id-ana");
    expect(out).toHaveLength(10);
    expect(out[0].at).toBe(12);
  });

  it("includes the battles in the public profile", () => {
    const result = publicProfile(user("ana", {}), [battle({})]);
    if (result.status !== 200) throw new Error("404");
    expect(result.body.battles).toHaveLength(1);
  });
});

describe("searchPrefix", () => {
  it("normalizes the query and needs at least 2 valid characters", () => {
    expect(searchPrefix("Ab")).toBe("ab");
    expect(searchPrefix("@Ana_1")).toBe("ana_1");
    expect(searchPrefix("a")).toBeNull();
    expect(searchPrefix("   ")).toBeNull();
    expect(searchPrefix(null)).toBeNull();
  });

  it("strips regex metacharacters so the query cannot inject a pattern", () => {
    expect(searchPrefix("ab.*")).toBe("ab");
    expect(searchPrefix(".*")).toBeNull();
  });
});

describe("buildMeta", () => {
  const config = defaultConfig();

  it("marks milestones as reached when current >= at", () => {
    const meta = buildMeta(config, 15);
    expect(meta.goal).toBe(100);
    expect(meta.current).toBe(15);
    expect(meta.milestones.filter((m) => m.reached).map((m) => m.at)).toEqual([
      5, 15,
    ]);
  });

  it("reaches nothing below the first milestone and everything at the goal", () => {
    expect(buildMeta(config, 4).milestones.some((m) => m.reached)).toBe(false);
    expect(buildMeta(config, 100).milestones.every((m) => m.reached)).toBe(
      true,
    );
  });

  it("exposes the affiliate switch so the frontend can hide bits and subs", () => {
    expect(buildMeta({ ...config, affiliate: true }, 0).affiliate).toBe(true);
  });
});

describe("resolveFollowers", () => {
  const now = 1_000_000;
  const config = {
    ...defaultConfig(),
    lastFollowers: 42,
    lastFollowersAt: now - 120_000,
  };

  it("uses the live value when Helix answers", async () => {
    expect(
      await resolveFollowers({ now, config, fetchLive: async () => 57 }),
    ).toEqual({ current: 57, refreshed: true });
  });

  it("falls back to the last stored value when Helix fails, instead of throwing", async () => {
    const result = await resolveFollowers({
      now,
      config,
      fetchLive: async () => {
        throw new Error("helix down");
      },
    });
    expect(result).toEqual({ current: 42, refreshed: false });
  });

  it("returns 0 when Helix fails and nothing was stored yet", async () => {
    const result = await resolveFollowers({
      now,
      config: { ...defaultConfig(), lastFollowers: null },
      fetchLive: async () => {
        throw new Error("helix down");
      },
    });
    expect(result).toEqual({ current: 0, refreshed: false });
  });

  it("does not call Helix again within 60 seconds", async () => {
    let calls = 0;
    const fresh = { ...config, lastFollowersAt: now - 10_000 };
    const result = await resolveFollowers({
      now,
      config: fresh,
      fetchLive: async () => {
        calls++;
        return 99;
      },
    });
    expect(calls).toBe(0);
    expect(result).toEqual({ current: 42, refreshed: false });
  });
});

describe("splitBattles", () => {
  const now = 1_000_000;

  it("expires pending challenges older than 90 seconds and keeps live ones pending", () => {
    const stale = battle({ challengerId: "s", createdAt: now - 100_000 });
    const live = battle({ challengerId: "l", createdAt: now - 30_000 });
    const result = splitBattles([stale, live], now);
    expect(result.expiredNow.map((b) => b.challengerId)).toEqual(["s"]);
    expect(result.pending.map((b) => b.challengerId)).toEqual(["l"]);
  });

  it("lists finished battles newest first and caps them at 20", () => {
    const finished = Array.from({ length: 25 }, (_, i) =>
      battle({
        challengerId: `f${i}`,
        status: "finished",
        winnerId: "1",
        createdAt: i,
        finishedAt: 1000 + i,
      }),
    );
    const { recent } = splitBattles(finished, now);
    expect(recent).toHaveLength(20);
    expect(recent[0].challengerId).toBe("f24");
  });

  it("keeps battles that resolve instantly out of the active list", () => {
    expect(
      splitBattles([battle({ status: "finished", finishedAt: 5 })], now).active,
    ).toEqual([]);
  });
});

describe("fetchFollowerCount", () => {
  it("reads the total from the Helix followers endpoint", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchFn = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return {
        ok: true,
        status: 200,
        json: async () => ({ total: 17, data: [] }),
      };
    }) as unknown as typeof fetch;

    const total = await fetchFollowerCount(
      { accessToken: "tok", clientId: "c", broadcasterId: "b1" },
      fetchFn,
    );

    expect(total).toBe(17);
    expect(calls[0].url).toBe(
      "https://api.twitch.tv/helix/channels/followers?broadcaster_id=b1&first=1",
    );
    expect(
      (calls[0].init?.headers as Record<string, string>).Authorization,
    ).toBe("Bearer tok");
  });

  it("throws when Helix answers with an error", async () => {
    const fetchFn = (async () => ({
      ok: false,
      status: 401,
      text: async () => "nope",
    })) as unknown as typeof fetch;
    await expect(
      fetchFollowerCount(
        { accessToken: "t", clientId: "c", broadcasterId: "b" },
        fetchFn,
      ),
    ).rejects.toThrow(/401/);
  });
});

describe("fetchAllFollowers", () => {
  const ctx = { accessToken: "tok", clientId: "c", broadcasterId: "b1" };
  const page = (ids: string[], cursor?: string) => ({
    ok: true,
    status: 200,
    json: async () => ({
      total: 3,
      data: ids.map((id) => ({
        user_id: `id-${id}`,
        user_login: id,
        user_name: id.toUpperCase(),
      })),
      pagination: cursor ? { cursor } : {},
    }),
  });

  it("follows the pagination cursor until the last page", async () => {
    const urls: string[] = [];
    const pages = [page(["a", "b"], "next1"), page(["c"])];
    const fetchFn = (async (url: string) => {
      urls.push(url);
      return pages.shift();
    }) as unknown as typeof fetch;

    const followers = await fetchAllFollowers(ctx, fetchFn);

    expect(followers).toEqual([
      { id: "id-a", login: "a", displayName: "A" },
      { id: "id-b", login: "b", displayName: "B" },
      { id: "id-c", login: "c", displayName: "C" },
    ]);
    expect(urls[0]).toBe(
      "https://api.twitch.tv/helix/channels/followers?broadcaster_id=b1&first=100",
    );
    expect(urls[1]).toBe(
      "https://api.twitch.tv/helix/channels/followers?broadcaster_id=b1&first=100&after=next1",
    );
  });

  it("throws when Helix answers with an error", async () => {
    const fetchFn = (async () => ({
      ok: false,
      status: 401,
      text: async () => "nope",
    })) as unknown as typeof fetch;
    await expect(fetchAllFollowers(ctx, fetchFn)).rejects.toThrow(/401/);
  });
});

describe("fetchTwitchUser", () => {
  const creds = { accessToken: "app", clientId: "c" };

  it("looks a user up by login and returns the real Twitch id", async () => {
    let url = "";
    const fetchFn = (async (u: string) => {
      url = u;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [{ id: "123", login: "bea", display_name: "Bea" }],
        }),
      };
    }) as unknown as typeof fetch;
    expect(await fetchTwitchUser(creds, "Bea", fetchFn)).toEqual({
      id: "123",
      login: "bea",
      displayName: "Bea",
    });
    expect(url).toBe("https://api.twitch.tv/helix/users?login=bea");
  });

  it("returns null when the user does not exist", async () => {
    const fetchFn = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({ data: [] }),
    })) as unknown as typeof fetch;
    expect(await fetchTwitchUser(creds, "nadie", fetchFn)).toBeNull();
  });

  it("throws when Helix answers with an error", async () => {
    const fetchFn = (async () => ({
      ok: false,
      status: 401,
      text: async () => "no",
    })) as unknown as typeof fetch;
    await expect(fetchTwitchUser(creds, "bea", fetchFn)).rejects.toThrow(/401/);
  });
});
