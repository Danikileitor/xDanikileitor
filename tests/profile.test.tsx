// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Profile } from "../src/pages/Profile";
import { Search } from "../src/pages/Search";

const mons = [540, 570, 555, 600, 590].map((bst, i) => ({
  speciesId: i + 1,
  name: `mon-${i + 1}`,
  types: ["fire"] as ["fire"],
  bst,
  tier: "S" as const,
  shiny: false,
  sprite: `s${i}.png`,
  obtainedAt: i,
}));

vi.mock("../src/lib/api", () => ({
  getMeta: vi.fn(async () => ({
    goal: 100,
    current: 1,
    affiliate: false,
    milestones: [],
  })),
  searchUsers: vi.fn(async () => []),
  getProfile: vi.fn(async () => ({
    login: "ana",
    displayName: "Ana",
    points: 7247,
    messages: 27,
    emotes: 3,
    wins: 2,
    awardCount: 14,
    team: mons,
    prizes: [
      {
        at: 5,
        name: "flutter-mane",
        tier: "S",
        shiny: true,
        sprite: "fm.png",
        outcome: "added",
        gift: false,
      },
      {
        at: 4,
        name: "mewtwo",
        tier: "Z",
        shiny: false,
        sprite: "mt.png",
        outcome: "tier",
        gift: false,
        from: "rattata",
      },
      {
        at: 3,
        name: "pidgey",
        tier: "C",
        shiny: true,
        sprite: "pg.png",
        outcome: "shiny",
        gift: false,
      },
      {
        at: 2,
        name: "zubat",
        tier: "C",
        shiny: false,
        sprite: "zb.png",
        outcome: "added",
        gift: true,
      },
    ],
    battles: [
      { at: 9, opponent: "bea", won: true, score: "4 – 2", rewarded: true },
      { at: 8, opponent: "cy", won: false, score: "1 – 5", rewarded: false },
    ],
  })),
}));

afterEach(cleanup);

const renderProfile = () =>
  render(
    <MemoryRouter initialEntries={["/usuario/ana"]}>
      <Routes>
        <Route path="/usuario/:login" element={<Profile />} />
      </Routes>
    </MemoryRouter>,
  );

describe("Profile history", () => {
  it("lists the latest prizes with sprite, tier and what happened", async () => {
    renderProfile();
    const section = (
      await screen.findByRole("heading", { name: "Últimos premios" })
    ).closest("section")!;
    const rows = within(section).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    expect(rows[0].textContent).toMatch(/Consiguió a flutter mane/);
    expect(rows[0].textContent).toMatch(/Tier S/);
    expect(rows[0].textContent).toMatch(/✨/);
    expect(
      within(rows[0])
        .getByRole("img", { name: "flutter mane" })
        .getAttribute("src"),
    ).toBe("fm.png");
    expect(rows[0].getAttribute("data-tier")).toBe("S");
    expect(rows[1].textContent).toMatch(/Mejoró a rattata en mewtwo/);
    expect(rows[2].textContent).toMatch(/Hizo shiny a pidgey/);
    expect(rows[3].textContent).toMatch(/Regalo: zubat/);
  });

  it("lists the latest battles as won or lost with the rival and the score", async () => {
    renderProfile();
    const section = (
      await screen.findByRole("heading", { name: "Combates" })
    ).closest("section")!;
    const rows = within(section).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toMatch(/Victoria/);
    expect(rows[0].textContent).toMatch(/@bea/);
    expect(rows[0].textContent).toMatch(/4 – 2/);
    expect(rows[0].textContent).toMatch(/\+50 puntos/);
    expect(
      within(rows[0]).getByRole("link", { name: "@bea" }).getAttribute("href"),
    ).toBe("/usuario/bea");
    expect(rows[1].textContent).toMatch(/Derrota/);
    expect(rows[1].textContent).not.toMatch(/puntos/);
  });
});

describe("Profile", () => {
  it("shows the stats as cards, including the Pokémon rolls", async () => {
    renderProfile();
    await screen.findByRole("heading", { name: "Ana" });
    for (const [label, value] of [
      ["Mensajes enviados", "27"],
      ["Emotes enviados", "3"],
      ["Victorias", "2"],
      ["Tiradas Pokémon", "14"],
    ]) {
      const card = screen.getByText(label).closest("div")!;
      expect(within(card).getByText(value)).toBeTruthy();
    }
    expect(screen.getByText("7247 PTS")).toBeTruthy();
  });

  it("shows a progress bar to the next Pokémon with the points still missing", async () => {
    renderProfile();
    const bar = await screen.findByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("247");
    expect(bar.getAttribute("aria-valuemax")).toBe("500");
    expect(screen.getByText("Faltan 253 puntos")).toBeTruthy();
  });

  it("lays the team out as six slots and has no box", async () => {
    renderProfile();
    await screen.findByRole("heading", { name: "Ana" });
    expect(screen.getByText("Equipo Pokémon (5 / 6)")).toBeTruthy();
    expect(screen.getAllByText("Hueco libre")).toHaveLength(1);
    expect(screen.queryByRole("heading", { name: "Caja" })).toBeNull();
  });

  it("shows the total BST of the team", async () => {
    renderProfile();
    expect(await screen.findByText("BST total del equipo: 2855")).toBeTruthy();
  });

  it("keeps the points guide beside the profile", async () => {
    renderProfile();
    expect(
      await screen.findByRole("heading", { name: "Cómo se ganan puntos" }),
    ).toBeTruthy();
  });
});

describe("Search page copy", () => {
  it("no longer mentions a box", () => {
    render(
      <MemoryRouter>
        <Search />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/caja/i)).toBeNull();
  });
});
