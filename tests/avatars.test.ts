import { describe, expect, it, vi } from "vitest";
import { fetchAvatars } from "../netlify/functions/_lib/twitchApi";

const ctx = { accessToken: "t", clientId: "c" };
const reply = (users: { login: string; profile_image_url: string }[]) =>
  ({ ok: true, status: 200, json: async () => ({ data: users }) }) as Response;

describe("fetchAvatars", () => {
  it("maps each login to its Twitch profile picture, asking for all of them in one request", async () => {
    const fetchFn = vi.fn(async () =>
      reply([
        { login: "ana", profile_image_url: "a.png" },
        { login: "bea", profile_image_url: "b.png" },
      ]),
    );
    const out = await fetchAvatars(
      ctx,
      ["ana", "Bea", "nadie"],
      fetchFn as unknown as typeof fetch,
    );
    expect(out).toEqual({ ana: "a.png", bea: "b.png" });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const url = (fetchFn.mock.calls[0] as unknown as [string])[0];
    expect(url).toContain("login=ana");
    expect(url).toContain("login=bea");
    expect(url).toContain("helix/users");
  });

  it("splits more than 100 logins into several requests", async () => {
    const fetchFn = vi.fn(async () => reply([]));
    await fetchAvatars(
      ctx,
      Array.from({ length: 230 }, (_, i) => `u${i}`),
      fetchFn as unknown as typeof fetch,
    );
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it("skips the request when there is nobody to look up", async () => {
    const fetchFn = vi.fn();
    expect(
      await fetchAvatars(ctx, [], fetchFn as unknown as typeof fetch),
    ).toEqual({});
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("returns what it has when Twitch fails, instead of breaking", async () => {
    const fetchFn = vi.fn(
      async () =>
        ({
          ok: false,
          status: 500,
          text: async () => "",
          json: async () => ({}),
        }) as Response,
    );
    expect(
      await fetchAvatars(ctx, ["ana"], fetchFn as unknown as typeof fetch),
    ).toEqual({});
  });
});
