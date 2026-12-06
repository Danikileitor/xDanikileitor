// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";

const callAdmin = vi.fn();
vi.mock("../src/lib/adminApi", () => ({
  callAdmin: (...args: unknown[]) => callAdmin(...args),
}));
vi.mock("../src/lib/api", () => ({
  getMeta: vi.fn(async () => ({
    goal: 100,
    current: 1,
    affiliate: false,
    milestones: [],
  })),
  getActivity: vi.fn(async () => []),
}));

const status = {
  counts: {
    users: 12,
    followers: 9,
    activity: 40,
    battles: 3,
    pokemonPool: 1025,
  },
  twitch: {
    broadcaster: { connected: true, login: "xdanikileitor" },
    bot: { connected: false },
    liveFollowers: 27,
  },
  eventsub: [],
  config: { affiliate: false },
  warnings: [],
};

let streamerPlays = false;
let bots = ["nightbot", "streamlabs"];
let audit = [
  {
    at: Date.UTC(2026, 11, 5, 21, 0),
    action: "regalo",
    summary: "1× tier C a @ana (1 regalos)",
  },
  {
    at: Date.UTC(2026, 11, 5, 20, 0),
    action: "bots",
    summary: "@mibot ya no puntúa (bot)",
  },
];

beforeEach(() => {
  callAdmin.mockReset();
  sessionStorage.clear();
  bots = ["nightbot", "streamlabs"];
  streamerPlays = false;
  callAdmin.mockImplementation(
    async (path: string, secret: string, _m: string, body?: any) => {
      if (secret !== "buena")
        return { ok: false, status: 401, data: { error: "unauthorized" } };
      if (path === "/api/admin-status")
        return { ok: true, status: 200, data: status };
      if (path === "/api/admin-bots") {
        if (body?.action === "add") bots = [...bots, body.login];
        if (body?.action === "remove")
          bots = bots.filter((b) => b !== body.login);
        return { ok: true, status: 200, data: { bots } };
      }
      if (path === "/api/admin-settings") {
      if (body && typeof body.streamerPlays === "boolean") streamerPlays = body.streamerPlays;
      return { ok: true, status: 200, data: { streamerPlays } };
    }
    if (path === "/api/admin-audit")
        return { ok: true, status: 200, data: { items: audit } };
      if (path === "/api/admin-points")
        return {
          ok: true,
          status: 200,
          data: { before: 600, after: 550, awarded: 0 },
        };
      return { ok: true, status: 200, data: {} };
    },
  );
});
afterEach(cleanup);

async function openAdmin() {
  render(
    <MemoryRouter initialEntries={["/admin"]}>
      <App />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText("Clave de administrador"), {
    target: { value: "buena" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
  await screen.findByRole("heading", { name: "Corregir puntos" });
}

const calls = (path: string) =>
  callAdmin.mock.calls.filter((c) => c[0] === path);

describe("/admin: correct points", () => {
  const fill = (login: string, delta: string, reason: string) => {
    fireEvent.change(
      screen.getByLabelText("Usuario a corregir"),
      { target: { value: login } },
    );
    fireEvent.change(screen.getByLabelText(/Puntos a sumar o restar/), {
      target: { value: delta },
    });
    fireEvent.change(screen.getByLabelText("Motivo"), {
      target: { value: reason },
    });
  };

  it("sends the correction with its reason and logs before and after", async () => {
    await openAdmin();
    fill("@Ana", "-50", "puntos de un bot");
    fireEvent.click(screen.getByRole("button", { name: "Aplicar corrección" }));
    const log = await screen.findByRole("log");
    expect(await within(log).findByText(/ana: 600 → 550/)).toBeTruthy();
    expect(callAdmin).toHaveBeenCalledWith(
      "/api/admin-points",
      "buena",
      "POST",
      { login: "ana", delta: -50, reason: "puntos de un bot" },
    );
  });

  it.each([
    ["", "10", "x", /usuario/i],
    ["ana", "0", "x", /distinto de 0/i],
    ["ana", "1.5", "x", /entero/i],
    ["ana", "abc", "x", /entero/i],
    ["ana", "10", "  ", /motivo/i],
  ])(
    "refuses %j / %j / %j without calling the server",
    async (login, delta, reason, message) => {
      await openAdmin();
      fill(login, delta, reason);
      fireEvent.click(
        screen.getByRole("button", { name: "Aplicar corrección" }),
      );
      expect(
        (await screen.findAllByRole("alert")).some((a) =>
          message.test(a.textContent ?? ""),
        ),
      ).toBe(true);
      expect(calls("/api/admin-points")).toHaveLength(0);
    },
  );

  it("reports a server error in the log", async () => {
    await openAdmin();
    callAdmin.mockImplementationOnce(async () => ({
      ok: false,
      status: 404,
      data: { error: "Ese usuario no existe en la web" },
    }));
    fill("nadie", "10", "prueba");
    fireEvent.click(screen.getByRole("button", { name: "Aplicar corrección" }));
    expect(
      await within(await screen.findByRole("log")).findByText(
        /no existe en la web/,
      ),
    ).toBeTruthy();
  });
});

describe("/admin: ignored bots", () => {
  it("lists the bots that do not score", async () => {
    await openAdmin();
    const section = (
      await screen.findByRole("heading", { name: "Bots ignorados" })
    ).closest("section")!;
    expect(await within(section).findByText("nightbot")).toBeTruthy();
    expect(within(section).getByText("streamlabs")).toBeTruthy();
  });

  it("adds a bot and shows the updated list", async () => {
    await openAdmin();
    const section = (
      await screen.findByRole("heading", { name: "Bots ignorados" })
    ).closest("section")!;
    await within(section).findByText("nightbot");
    fireEvent.change(within(section).getByLabelText("Usuario del bot"), {
      target: { value: "@MiBot" },
    });
    fireEvent.click(
      within(section).getByRole("button", { name: "Añadir bot" }),
    );
    expect(await within(section).findByText("mibot")).toBeTruthy();
    expect(callAdmin).toHaveBeenCalledWith("/api/admin-bots", "buena", "POST", {
      action: "add",
      login: "mibot",
    });
  });

  it("removes a bot", async () => {
    await openAdmin();
    const section = (
      await screen.findByRole("heading", { name: "Bots ignorados" })
    ).closest("section")!;
    fireEvent.click(
      await within(section).findByRole("button", { name: "Quitar a nightbot" }),
    );
    await waitFor(() =>
      expect(within(section).queryByText("nightbot")).toBeNull(),
    );
    expect(callAdmin).toHaveBeenCalledWith("/api/admin-bots", "buena", "POST", {
      action: "remove",
      login: "nightbot",
    });
  });
});

describe("/admin: action history", () => {
  it("shows the latest actions with their summary, newest first", async () => {
    await openAdmin();
    const section = (
      await screen.findByRole("heading", { name: "Historial de acciones" })
    ).closest("section")!;
    const items = await within(section).findAllByRole("listitem");
    expect(items[0].textContent).toMatch(/1× tier C a @ana/);
    expect(items[1].textContent).toMatch(/@mibot ya no puntúa/);
  });

  it("refreshes after an action so the new line shows up", async () => {
    await openAdmin();
    await screen.findByText(/1× tier C a @ana/);
    const before = calls("/api/admin-audit").length;
    fireEvent.change(
      screen.getByLabelText("Usuario a corregir"),
      { target: { value: "ana" } },
    );
    fireEvent.change(screen.getByLabelText(/Puntos a sumar o restar/), {
      target: { value: "10" },
    });
    fireEvent.change(screen.getByLabelText("Motivo"), {
      target: { value: "sorteo" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar corrección" }));
    await waitFor(() =>
      expect(calls("/api/admin-audit").length).toBeGreaterThan(before),
    );
  });

  it("has a button to refresh it by hand", async () => {
    await openAdmin();
    await screen.findByText(/1× tier C a @ana/);
    const before = calls("/api/admin-audit").length;
    fireEvent.click(
      screen.getByRole("button", { name: "Actualizar historial" }),
    );
    await waitFor(() =>
      expect(calls("/api/admin-audit").length).toBe(before + 1),
    );
  });

  it("says so when nothing has been done yet", async () => {
    audit = [];
    await openAdmin();
    expect(await screen.findByText(/Todavía no hay acciones/)).toBeTruthy();
  });
});


describe('/admin: streamer participation', () => {
  it('shows whether the streamer plays, off by default', async () => {
    await openAdmin();
    const toggle = await screen.findByRole('checkbox', { name: /El streamer participa/ });
    await waitFor(() => expect((toggle as HTMLInputElement).disabled).toBe(false));
    expect((toggle as HTMLInputElement).checked).toBe(false);
  });

  it('turns it on and sends the new value', async () => {
    await openAdmin();
    const toggle = await screen.findByRole('checkbox', { name: /El streamer participa/ });
    await waitFor(() => expect((toggle as HTMLInputElement).disabled).toBe(false));
    fireEvent.click(toggle);
    await waitFor(() => expect(callAdmin).toHaveBeenCalledWith('/api/admin-settings', 'buena', 'POST', { streamerPlays: true }));
    await waitFor(() => expect((screen.getByRole('checkbox', { name: /El streamer participa/ }) as HTMLInputElement).checked).toBe(true));
    expect(await within(await screen.findByRole('log')).findByText(/streamer participa/i)).toBeTruthy();
  });

  it('shows it already on when the saved setting says so', async () => {
    streamerPlays = true;
    await openAdmin();
    await waitFor(() =>
      expect((screen.getByRole('checkbox', { name: /El streamer participa/ }) as HTMLInputElement).checked).toBe(true),
    );
  });
});
