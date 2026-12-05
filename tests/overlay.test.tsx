// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Overlay } from "../src/pages/Overlay";
import type { ActivityDoc } from "../shared/types";

const base = { follower: true, totalPoints: 100, gained: 0, emotes: 0 };
const old: ActivityDoc = {
  ...base,
  kind: "follow",
  at: 1,
  login: "old",
  displayName: "Vieja",
  gained: 100,
};
const follow: ActivityDoc = {
  ...base,
  kind: "follow",
  at: 10,
  login: "bea",
  displayName: "Bea",
  gained: 100,
};
const chat: ActivityDoc = {
  ...base,
  kind: "chat",
  at: 11,
  login: "cy",
  displayName: "Cy",
  text: "hola",
};
const award = (
  outcome: "added" | "tier" | "shiny",
  at: number,
  extra = {},
): ActivityDoc => ({
  ...base,
  kind: "award",
  at,
  login: "eli",
  displayName: "Eli",
  award: {
    name: "flutter-mane",
    tier: "S",
    shiny: false,
    sprite: "fm.png",
    outcome,
    gift: false,
    from: "rattata",
    ...extra,
  },
});

let feed: ActivityDoc[] = [];
const getActivity = vi.fn(async () => feed);
vi.mock("../src/lib/api", () => ({ getActivity: () => getActivity() }));

afterEach(() => {
  cleanup();
  feed = [];
  getActivity.mockClear();
});

const mount = () => render(<Overlay pollMs={15} showMs={60} />);

describe("Overlay", () => {
  it("has nothing on screen and does not replay what was already in the feed", async () => {
    feed = [old];
    const { container } = mount();
    await waitFor(() => expect(getActivity).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText("Vieja")).toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("announces a new follower with the points they get", async () => {
    feed = [old];
    mount();
    await waitFor(() => expect(getActivity).toHaveBeenCalled());
    feed = [old, follow];
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/Bea/);
    expect(alert.textContent).toMatch(/nuevo follow/i);
    expect(alert.textContent).toMatch(/\+100/);
  });

  it("shows a won Pokémon with its sprite, tier and what happened", async () => {
    mount();
    await waitFor(() => expect(getActivity).toHaveBeenCalled());
    feed = [award("added", 20)];
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/Eli/);
    expect(alert.textContent).toMatch(/flutter mane/);
    expect(alert.textContent).toMatch(/Tier S/);
    expect(alert.getAttribute("data-tier")).toBe("S");
    expect(
      screen.getByRole("img", { name: "flutter mane" }).getAttribute("src"),
    ).toBe("fm.png");
  });

  it("words an upgrade and a shiny differently", async () => {
    mount();
    await waitFor(() => expect(getActivity).toHaveBeenCalled());
    feed = [award("tier", 20)];
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /mejora a rattata/i,
    );
    feed = [award("tier", 20), award("shiny", 21)];
    await waitFor(
      () => expect(screen.getByRole("alert").textContent).toMatch(/shiny/i),
      { timeout: 1000 },
    );
  });

  it("announces a finished battle with the winner, the loser and the score", async () => {
    mount();
    await waitFor(() => expect(getActivity).toHaveBeenCalled());
    feed = [
      {
        ...base,
        kind: "battle",
        at: 30,
        login: "ana",
        displayName: "Ana",
        battle: { winner: "Ana", loser: "Bea", score: "4 – 2", rewarded: true },
      },
    ];
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/Combate/);
    expect(alert.textContent).toMatch(/Ana/);
    expect(alert.textContent).toMatch(/Bea/);
    expect(alert.textContent).toMatch(/4 – 2/);
  });

  it("ignores chat messages", async () => {
    mount();
    await waitFor(() => expect(getActivity).toHaveBeenCalled());
    feed = [chat];
    await new Promise((r) => setTimeout(r, 80));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows queued alerts one after another, never at the same time", async () => {
    mount();
    await waitFor(() => expect(getActivity).toHaveBeenCalled());
    feed = [follow, award("added", 20)];
    const first = await screen.findByRole("alert");
    expect(first.textContent).toMatch(/Bea/);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    await waitFor(
      () =>
        expect(screen.getByRole("alert").textContent).toMatch(/flutter mane/),
      { timeout: 1000 },
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("keeps the page background transparent for OBS", () => {
    mount();
    expect(document.body.classList.contains("overlay-body")).toBe(true);
    cleanup();
    expect(document.body.classList.contains("overlay-body")).toBe(false);
  });
});
