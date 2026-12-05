// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatFeed } from "../src/components/ChatFeed";
import type { ActivityDoc } from "../shared/types";

const entries: ActivityDoc[] = [
  {
    kind: "chat",
    at: 1,
    login: "ana",
    displayName: "Ana",
    follower: true,
    totalPoints: 726,
    gained: 3,
    emotes: 2,
    text: "o7 miau",
  },
  {
    kind: "chat",
    at: 2,
    login: "dan",
    displayName: "Dan",
    follower: false,
    totalPoints: 93,
    gained: 1,
    emotes: 0,
    text: "bona nit",
  },
  {
    kind: "chat",
    at: 3,
    login: "cy",
    displayName: "Cy",
    follower: true,
    totalPoints: 12,
    gained: 0,
    emotes: 0,
    text: "spam",
  },
  {
    kind: "follow",
    at: 4,
    login: "bea",
    displayName: "Bea",
    follower: true,
    totalPoints: 100,
    gained: 100,
    emotes: 0,
  },
];

const award = (
  outcome: "added" | "tier" | "bst" | "shiny",
  extra = {},
): ActivityDoc => ({
  kind: "award",
  at: 5,
  login: "eli",
  displayName: "Eli",
  follower: true,
  totalPoints: 500,
  gained: 0,
  emotes: 0,
  award: {
    name: "flutter-mane",
    tier: "S",
    shiny: false,
    sprite: "fm.png",
    outcome,
    gift: false,
    ...extra,
  },
});

const getActivity = vi.fn(async () => entries);
vi.mock("../src/lib/api", () => ({ getActivity: () => getActivity() }));

afterEach(() => {
  cleanup();
  getActivity.mockClear();
  getActivity.mockImplementation(async () => entries);
});

describe("ChatFeed", () => {
  it("shows each message with name, total points, text and what it earned", async () => {
    render(<ChatFeed />);
    const row = (await screen.findByText("o7 miau")).closest("li")!;
    expect(within(row).getByText("Ana")).toBeTruthy();
    expect(within(row).getByText("726 PTS")).toBeTruthy();
    expect(within(row).getByText("+3 (MSG + 2E)")).toBeTruthy();
  });

  it("marks followers with a heart badge and nobody else", async () => {
    render(<ChatFeed />);
    await screen.findByText("o7 miau");
    const ana = screen.getByText("o7 miau").closest("li")!;
    const dan = screen.getByText("bona nit").closest("li")!;
    expect(within(ana).getByLabelText("Follower")).toBeTruthy();
    expect(within(dan).queryByLabelText("Follower")).toBeNull();
  });

  it("shows a plain +1 (MSG) for a message without emotes", async () => {
    render(<ChatFeed />);
    const row = (await screen.findByText("bona nit")).closest("li")!;
    expect(within(row).getByText("+1 (MSG)")).toBeTruthy();
  });

  it("shows no points for a message that did not score", async () => {
    render(<ChatFeed />);
    const row = (await screen.findByText("spam")).closest("li")!;
    expect(within(row).queryByText(/^\+/)).toBeNull();
  });

  it("announces a new follow with its 100 points", async () => {
    render(<ChatFeed />);
    const row = (
      await screen.findByText(/ha empezado a seguir el canal/)
    ).closest("li")!;
    expect(within(row).getByText("Bea")).toBeTruthy();
    expect(within(row).getByText("+100 (FOLLOW)")).toBeTruthy();
  });

  it("invites to chat while there is nothing yet", async () => {
    getActivity.mockImplementation(async () => []);
    render(<ChatFeed />);
    expect(await screen.findByText(/Aún no hay mensajes/)).toBeTruthy();
  });

  it("says so when the feed cannot be loaded", async () => {
    getActivity.mockImplementation(async () => {
      throw new Error("boom");
    });
    render(<ChatFeed />);
    expect(await screen.findByText(/No se pudo cargar el chat/)).toBeTruthy();
  });

  it("is a polite live log for screen readers", async () => {
    render(<ChatFeed />);
    await screen.findByText("o7 miau");
    expect(screen.getByRole("log").getAttribute("aria-live")).toBe("polite");
  });

  it("shows a Pokémon won with its sprite, name and tier", async () => {
    getActivity.mockImplementation(async () => [award("added")]);
    render(<ChatFeed />);
    const row = (await screen.findByText(/ha conseguido a/)).closest("li")!;
    expect(within(row).getByText("flutter mane")).toBeTruthy();
    expect(within(row).getByText("Tier S")).toBeTruthy();
    expect(
      within(row)
        .getByRole("img", { name: "flutter mane" })
        .getAttribute("src"),
    ).toBe("fm.png");
    expect(row.getAttribute("data-tier")).toBe("S");
  });

  it("words each kind of award", async () => {
    getActivity.mockImplementation(async () => [
      award("tier", { from: "rattata" }),
      award("bst", { from: "mewtwo", tier: "Z", name: "miraidon" }),
      award("shiny", { tier: "Z", name: "miraidon" }),
      award("added", { gift: true }),
      award("added", { shiny: true }),
    ]);
    render(<ChatFeed />);
    expect(await screen.findByText(/ha mejorado a rattata en/)).toBeTruthy();
    expect(screen.getByText(/ha mejorado a mewtwo en/)).toBeTruthy();
    expect(screen.getByText(/ha hecho shiny a/)).toBeTruthy();
    expect(screen.getByText(/recibe de regalo a/)).toBeTruthy();
    expect(screen.getByText("✨ Shiny")).toBeTruthy();
  });

  it("shows a finished battle as a line with winner, loser and score", async () => {
    getActivity.mockImplementation(async () => [
      {
        kind: "battle",
        at: 9,
        login: "ana",
        displayName: "Ana",
        follower: true,
        totalPoints: 10,
        gained: 0,
        emotes: 0,
        battle: { winner: "Ana", loser: "Bea", score: "4 – 2", rewarded: true },
      },
    ]);
    render(<ChatFeed />);
    const row = (await screen.findByText(/gana el combate a/)).closest("li")!;
    expect(row.textContent).toMatch(/Ana/);
    expect(row.textContent).toMatch(/Bea/);
    expect(row.textContent).toMatch(/4 – 2/);
    expect(row.className).toContain("feed__row--battle");
  });
});
