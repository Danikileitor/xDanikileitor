// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { BattleReplay } from "../src/components/BattleReplay";
import type { BattleDoc } from "../shared/types";

const battle: BattleDoc = {
  challengerId: "1",
  challengerLogin: "ana",
  opponentId: "2",
  opponentLogin: "bea",
  status: "finished",
  winnerId: "1",
  rewarded: true,
  createdAt: 1,
  finishedAt: 2,
  duels: [
    {
      a: "charmander",
      b: "bulbasaur",
      winner: "A",
      aSprite: "c.png",
      bSprite: "b.png",
      aTier: "B",
      bTier: "S",
      aMult: 2,
      bMult: 0.5,
      hp: 62,
    },
    {
      a: "rattata",
      b: "pidgey",
      winner: "B",
      aSprite: "r.png",
      bSprite: "p.png",
      aTier: "C",
      bTier: "C",
      aMult: 1,
      bMult: 1,
      hp: 30,
    },
    {
      a: "zubat",
      b: "geodude",
      winner: "A",
      aSprite: "z.png",
      bSprite: "g.png",
      aTier: "C",
      bTier: "C",
      aMult: 1,
      bMult: 1,
      hp: 10,
    },
  ],
};

afterEach(cleanup);
const show = (b: BattleDoc) =>
  render(
    <MemoryRouter>
      <BattleReplay battle={b} />
    </MemoryRouter>,
  );

describe("BattleReplay", () => {
  it("names the winner and loser with the score and the reward", () => {
    show(battle);
    expect(screen.getByText(/gana a/).textContent).toMatch(/@ana gana a @bea/);
    expect(screen.getByLabelText("Marcador").textContent).toBe("2 – 1");
    expect(screen.getByText("+50 puntos")).toBeTruthy();
  });

  it("draws every duel with both sprites and tiers", () => {
    show(battle);
    const duels = screen.getAllByRole("listitem");
    expect(duels).toHaveLength(3);
    expect(
      within(duels[0])
        .getByRole("img", { name: "charmander" })
        .getAttribute("src"),
    ).toBe("c.png");
    expect(
      within(duels[0])
        .getByRole("img", { name: "bulbasaur" })
        .getAttribute("src"),
    ).toBe("b.png");
    expect(duels[0].textContent).toMatch(/Tier B/);
    expect(duels[0].textContent).toMatch(/Tier S/);
  });

  it("shows the winner standing with its remaining health and the loser at zero", () => {
    show(battle);
    const [first, second] = screen.getAllByRole("listitem");
    expect(first.getAttribute("data-winner")).toBe("A");
    expect(
      within(first)
        .getByLabelText("charmander: 62% de vida")
        .getAttribute("data-hp"),
    ).toBe("62");
    expect(
      within(first)
        .getByLabelText("bulbasaur: 0% de vida")
        .getAttribute("data-hp"),
    ).toBe("0");
    expect(second.getAttribute("data-winner")).toBe("B");
    expect(within(second).getByLabelText("pidgey: 30% de vida")).toBeTruthy();
  });

  it("flags a super effective matchup", () => {
    show(battle);
    const first = screen.getAllByRole("listitem")[0];
    expect(within(first).getByText("Supereficaz")).toBeTruthy();
    expect(
      within(screen.getAllByRole("listitem")[1]).queryByText("Supereficaz"),
    ).toBeNull();
  });

  it("falls back to plain text for battles saved before the details existed", () => {
    show({
      ...battle,
      duels: [{ a: "charmander", b: "bulbasaur", winner: "A" }],
    });
    const row = screen.getByRole("listitem");
    expect(row.textContent).toMatch(
      /charmander contra bulbasaur: gana charmander/,
    );
    expect(within(row).queryByRole("img")).toBeNull();
  });

  it("handles an empty slot", () => {
    show({
      ...battle,
      duels: [
        {
          a: "rattata",
          b: "—",
          winner: "A",
          aSprite: "r.png",
          aTier: "C",
          hp: 100,
        },
      ],
    });
    const row = screen.getByRole("listitem");
    expect(row.textContent).toMatch(/Sin Pokémon/);
  });
});
