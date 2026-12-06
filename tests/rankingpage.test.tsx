// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Rankings } from "../src/pages/Rankings";

const team = (...names: string[]) =>
  names.map((n) => ({
    name: n,
    sprite: `${n}.png`,
    tier: "C" as const,
    shiny: n === "shinymon",
  }));
const items = [
  {
    login: "ana",
    displayName: "Ana",
    value: 3000,
    avatar: "ana.png",
    team: team("a1", "a2", "a3", "a4", "a5", "shinymon"),
  },
  { login: "bea", displayName: "Bea", value: 2000, team: team("b1", "b2") },
  { login: "cy", displayName: "Cy", value: 1000, avatar: "cy.png" },
  {
    login: "dan",
    displayName: "Dan",
    value: 500,
    team: team("d1", "d2", "d3"),
  },
  { login: "eli", displayName: "Eli", value: 400, avatar: "eli.png" },
];
let current = items;
vi.mock("../src/lib/api", () => ({ getRanking: async () => current }));

afterEach(() => {
  cleanup();
  current = items;
});
const mount = () =>
  render(
    <MemoryRouter>
      <Rankings />
    </MemoryRouter>,
  );

describe("Rankings podium", () => {
  it("puts the top three on a podium, first place in the middle, and the rest in the list", async () => {
    mount();
    const podium = await screen.findByRole("list", { name: "Podio" });
    const places = Array.from(podium.children) as HTMLElement[];
    expect(places.map((p) => p.getAttribute("data-place"))).toEqual([
      "2",
      "1",
      "3",
    ]);
    expect(places[1].textContent).toMatch(/Ana/);
    expect(places[1].textContent).toMatch(/3\.?000/);
    const rest = screen.getByRole("list", { name: "Resto del ranking" });
    const rows = Array.from(rest.children) as HTMLElement[];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toMatch(/4/);
    expect(rows[0].textContent).toMatch(/Dan/);
  });

  it("shows each avatar, and an initial when Twitch gave none", async () => {
    mount();
    const podium = await screen.findByRole("list", { name: "Podio" });
    expect(
      within(podium).getByRole("img", { name: "Ana" }).getAttribute("src"),
    ).toBe("ana.png");
    const bea = (Array.from(podium.children) as HTMLElement[])[0];
    expect(bea.querySelector("img.avatar")).toBeNull();
    expect(bea.querySelector(".avatar--initial")?.textContent).toBe("B");
    const rest = screen.getByRole("list", { name: "Resto del ranking" });
    expect(
      within(rest).getByRole("img", { name: "Eli" }).getAttribute("src"),
    ).toBe("eli.png");
  });

  it("links every name to its profile", async () => {
    mount();
    const podium = await screen.findByRole("list", { name: "Podio" });
    expect(
      within(podium).getByRole("link", { name: /Ana/ }).getAttribute("href"),
    ).toBe("/usuario/ana");
  });

  it("works with fewer than three players", async () => {
    current = items.slice(0, 1);
    mount();
    const podium = await screen.findByRole("list", { name: "Podio" });
    expect(Array.from(podium.children) as HTMLElement[]).toHaveLength(1);
    expect(
      screen.queryByRole("list", { name: "Resto del ranking" }),
    ).toBeNull();
  });

  it("shows each podium team inside the pillar as six slots, two rows of three", async () => {
    mount();
    const podium = await screen.findByRole("list", { name: "Podio" });
    const first = (Array.from(podium.children) as HTMLElement[])[1];
    const grid = within(first).getByRole("list", { name: "Equipo de Ana" });
    expect(grid.closest(".podium__step")).toBeTruthy();
    expect(grid.className).toContain("mini-team");
    expect(within(grid).getAllByRole("img")).toHaveLength(6);
    expect(grid.querySelectorAll("li")).toHaveLength(6);
    expect(
      within(grid).getByRole("img", { name: "a1" }).getAttribute("src"),
    ).toBe("a1.png");
  });

  it("keeps six slots even when the team is smaller, and marks shiny ones", async () => {
    mount();
    const podium = await screen.findByRole("list", { name: "Podio" });
    const second = (Array.from(podium.children) as HTMLElement[])[0];
    const grid = within(second).getByRole("list", { name: "Equipo de Bea" });
    expect(grid.querySelectorAll("li")).toHaveLength(6);
    expect(within(grid).getAllByRole("img")).toHaveLength(2);
    expect(grid.querySelectorAll('li[data-empty="true"]')).toHaveLength(4);
    const ana = within(
      (Array.from(podium.children) as HTMLElement[])[1],
    ).getByRole("list", { name: "Equipo de Ana" });
    expect(ana.querySelector('li[data-shiny="true"]')).toBeTruthy();
  });

  it("shows the team of everyone below the podium too", async () => {
    mount();
    const rest = await screen.findByRole("list", { name: "Resto del ranking" });
    const rows = Array.from(rest.children) as HTMLElement[];
    const dan = within(rows[0]).getByRole("list", { name: "Equipo de Dan" });
    expect(within(dan).getAllByRole("img")).toHaveLength(3);
  });

  it("still renders players whose data has no team preview", async () => {
    current = [
      { login: "zed", displayName: "Zed", value: 10 } as (typeof items)[number],
    ];
    mount();
    const podium = await screen.findByRole("list", { name: "Podio" });
    expect(
      within(podium).queryByRole("list", { name: /Equipo de/ }),
    ).toBeNull();
  });

  it("does not crash the page when a team entry arrives empty", async () => {
    current = [
      {
        login: "zed",
        displayName: "Zed",
        value: 10,
        team: [{}],
      } as unknown as (typeof items)[number],
    ];
    mount();
    const podium = await screen.findByRole("list", { name: "Podio" });
    const grid = within(podium).getByRole("list", { name: "Equipo de Zed" });
    expect(grid.querySelectorAll("li")).toHaveLength(6);
    expect(within(grid).queryAllByRole("img")).toHaveLength(0);
  });
});
