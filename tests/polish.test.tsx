// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { Skeleton } from "../src/components/Skeleton";

vi.mock("../src/lib/api", () => ({
  getMeta: vi.fn(async () => ({
    goal: 100,
    current: 1,
    affiliate: false,
    milestones: [],
  })),
  getBattles: vi.fn(async () => ({ active: [], pending: [], recent: [] })),
  getRanking: vi.fn(() => new Promise(() => {})),
  searchUsers: vi.fn(async () => []),
  getProfile: vi.fn(async (login: string) =>
    login === "ana"
      ? {
          login: "ana",
          displayName: "Ana",
          points: 10,
          messages: 1,
          emotes: 0,
          wins: 0,
          awardCount: 0,
          team: [],
        }
      : null,
  ),
  getActivity: vi.fn(async () => []),
}));

afterEach(cleanup);
const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

describe("page titles", () => {
  it.each([
    ["/", "xDanikileitor · Randomlocke"],
    ["/combates", "Combates · xDanikileitor"],
    ["/rankings", "Rankings · xDanikileitor"],
    ["/buscar", "Buscar · xDanikileitor"],
    ["/nada/por/aqui", "Página no encontrada · xDanikileitor"],
  ])("%s -> %s", (path, title) => {
    at(path);
    expect(document.title).toBe(title);
  });

  it("uses the viewer's name on a profile", async () => {
    at("/usuario/ana");
    await waitFor(() => expect(document.title).toBe("Ana · xDanikileitor"));
  });
});

describe("not found page", () => {
  it("explains the address does not exist and offers a way home", () => {
    at("/loquesea");
    expect(
      screen.getByRole("heading", { name: "Página no encontrada" }),
    ).toBeTruthy();
    expect(screen.getByText("404")).toBeTruthy();
    expect(
      (
        screen.getByRole("link", {
          name: "Volver al inicio",
        }) as HTMLAnchorElement
      ).getAttribute("href"),
    ).toBe("/");
  });
});

describe("skeleton loaders", () => {
  it("keeps an accessible loading message while showing placeholder rows", () => {
    const { container } = render(
      <Skeleton rows={4} label="Cargando ranking…" />,
    );
    expect(screen.getByRole("status").textContent).toMatch(/Cargando ranking…/);
    expect(container.querySelectorAll(".skeleton__row")).toHaveLength(4);
  });

  it("is used while the ranking loads", () => {
    const { container } = at("/rankings");
    expect(container.querySelector(".skeleton")).toBeTruthy();
    expect(screen.getByText("Cargando ranking…")).toBeTruthy();
  });
});

describe("sharing metadata", () => {
  const html = readFileSync("index.html", "utf8");
  it.each([
    ["og:title"],
    ["og:description"],
    ["og:image"],
    ["og:url"],
    ["og:locale"],
  ])("has %s", (prop) => {
    expect(html).toMatch(new RegExp(`property="${prop}"`));
  });
  it("has a large Twitter card and a description, with an absolute image URL", () => {
    expect(html).toMatch(/name="twitter:card" content="summary_large_image"/);
    expect(html).toMatch(/name="description"/);
    expect(html).toMatch(
      /property="og:image"\s+content="https:\/\/xdanikileitor\.netlify\.app\/og\.png/,
    );
  });
});

describe("profile without history fields", () => {
  it("still renders for profiles from before the history existed", async () => {
    at("/usuario/ana");
    await waitFor(() => expect(document.title).toBe("Ana · xDanikileitor"));
    expect(screen.getByText("Todavía no ha conseguido premios.")).toBeTruthy();
    expect(screen.getByText("Aún no ha combatido.")).toBeTruthy();
  });
});
