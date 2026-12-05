// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecentPrizes } from "../src/components/RecentPrizes";
import type { ActivityDoc } from "../shared/types";

const base = { follower: true, totalPoints: 100, gained: 0, emotes: 0 };
const award = (
  at: number,
  login: string,
  name: string,
  tier: "C" | "S",
  extra = {},
): ActivityDoc => ({
  ...base,
  kind: "award",
  at,
  login,
  displayName: login.toUpperCase(),
  award: {
    name,
    tier,
    shiny: false,
    sprite: `${name}.png`,
    outcome: "added",
    gift: false,
    ...extra,
  },
});

let feed: ActivityDoc[] = [];
vi.mock("../src/lib/api", () => ({ getActivity: async () => feed }));

afterEach(() => {
  cleanup();
  feed = [];
});

const mount = () =>
  render(
    <MemoryRouter>
      <RecentPrizes />
    </MemoryRouter>,
  );

describe("RecentPrizes", () => {
  it("shows the latest prizes newest first with sprite, owner and tier, linking to the profile", async () => {
    feed = [
      award(1, "ana", "rattata", "C"),
      {
        ...base,
        kind: "chat",
        at: 2,
        login: "x",
        displayName: "X",
        text: "hola",
      },
      award(3, "eli", "flutter-mane", "S", { shiny: true }),
    ];
    mount();
    const items = await screen.findAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(
      within(items[0])
        .getByRole("img", { name: "flutter mane" })
        .getAttribute("src"),
    ).toBe("flutter-mane.png");
    expect(items[0].textContent).toMatch(/ELI/);
    expect(items[0].textContent).toMatch(/Tier S/);
    expect(items[0].getAttribute("data-tier")).toBe("S");
    expect(items[0].textContent).toMatch(/✨/);
    expect(within(items[0]).getByRole("link").getAttribute("href")).toBe(
      "/usuario/eli",
    );
    expect(items[1].textContent).toMatch(/ANA/);
  });

  it("shows at most six prizes", async () => {
    feed = Array.from({ length: 9 }, (_, i) =>
      award(i + 1, `u${i}`, "rattata", "C"),
    );
    mount();
    expect(await screen.findAllByRole("listitem")).toHaveLength(6);
  });

  it("invites to play when nobody has won anything yet", async () => {
    mount();
    expect(await screen.findByText(/aún no hay premios/i)).toBeTruthy();
  });
});
