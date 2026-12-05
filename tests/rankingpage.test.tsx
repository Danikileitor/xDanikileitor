// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Rankings } from "../src/pages/Rankings";

const items = [
  { login: "ana", displayName: "Ana", value: 3000, avatar: "ana.png" },
  { login: "bea", displayName: "Bea", value: 2000 },
  { login: "cy", displayName: "Cy", value: 1000, avatar: "cy.png" },
  { login: "dan", displayName: "Dan", value: 500 },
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
    const places = within(podium).getAllByRole("listitem");
    expect(places.map((p) => p.getAttribute("data-place"))).toEqual([
      "2",
      "1",
      "3",
    ]);
    expect(places[1].textContent).toMatch(/Ana/);
    expect(places[1].textContent).toMatch(/3\.?000/);
    const rest = screen.getByRole("list", { name: "Resto del ranking" });
    const rows = within(rest).getAllByRole("listitem");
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
    const bea = within(podium).getAllByRole("listitem")[0];
    expect(within(bea).queryByRole("img")).toBeNull();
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
    expect(within(podium).getAllByRole("listitem")).toHaveLength(1);
    expect(
      screen.queryByRole("list", { name: "Resto del ranking" }),
    ).toBeNull();
  });
});
