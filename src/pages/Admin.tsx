import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { callAdmin } from "../lib/adminApi";

const STORAGE_KEY = "admin-key";
const MAX_BACKFILL_PASSES = 60;
const MAX_GIFT_PASSES = 60;
const TIERS = ["C", "B", "A", "S", "Z"] as const;

interface AuditLine {
  at: number;
  action: string;
  summary: string;
}

interface GiftReply {
  processed: number;
  gifted: number;
  finished: boolean;
  notFound?: string[];
  remaining?: string[];
  nextAfter?: string;
}

/** "@Ana, bea  CY, ana" → ["ana", "bea", "cy"] */
const parseLogins = (text: string) => [
  ...new Set(
    text
      .split(/[\s,;]+/)
      .map((l) => l.replace(/^@/, "").toLowerCase())
      .filter(Boolean),
  ),
];

interface Status {
  counts: {
    users: number;
    followers: number;
    activity: number;
    battles: number;
    pokemonPool: number;
  };
  twitch: {
    broadcaster: { connected: boolean; login?: string };
    bot: { connected: boolean; login?: string };
    liveFollowers: number | null;
  };
  eventsub: { type: string; status: string }[];
  config: { affiliate: boolean };
  warnings: string[];
}

interface LogLine {
  at: string;
  text: string;
  error?: boolean;
}

const readKey = () => {
  try {
    return sessionStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
};
const writeKey = (key: string | null) => {
  try {
    if (key === null) sessionStorage.removeItem(STORAGE_KEY);
    else sessionStorage.setItem(STORAGE_KEY, key);
  } catch {
    // sin almacenamiento: la sesión vale solo mientras la página siga abierta
  }
};

const errorText = (data: unknown) => {
  const e = (data as { error?: unknown } | null)?.error;
  return typeof e === "string" ? e : "error desconocido";
};

/** Panel de administración. No está en el menú; protegido por ADMIN_SECRET (lo comprueba cada función). */
export function Admin() {
  const [key, setKey] = useState(readKey);
  const [input, setInput] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [log, setLog] = useState<LogLine[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const lock = useRef(false);

  /** Ejecuta una sola acción a la vez: un segundo clic (o otro botón) mientras una corre se ignora. */
  const exclusive = useCallback(
    async (name: string, task: () => Promise<void>) => {
      if (lock.current) return;
      lock.current = true;
      setBusy(name);
      try {
        await task();
        await refreshAudit.current();
      } finally {
        lock.current = false;
        setBusy(null);
      }
    },
    [],
  );

  const [giftMode, setGiftMode] = useState<"users" | "all">("users");
  const [giftLogins, setGiftLogins] = useState("");
  const [giftTier, setGiftTier] = useState<(typeof TIERS)[number]>("C");
  const [giftCount, setGiftCount] = useState("1");
  const [giftAnnounce, setGiftAnnounce] = useState(true);
  const [giftError, setGiftError] = useState<string | null>(null);

  const [newLogin, setNewLogin] = useState("");
  const [newFollower, setNewFollower] = useState(false);
  const [newError, setNewError] = useState<string | null>(null);

  const [pointsLogin, setPointsLogin] = useState("");
  const [pointsDelta, setPointsDelta] = useState("");
  const [pointsReason, setPointsReason] = useState("");
  const [pointsError, setPointsError] = useState<string | null>(null);

  const [streamerPlays, setStreamerPlays] = useState<boolean | null>(null);
  const [bots, setBots] = useState<string[] | null>(null);
  const [botLogin, setBotLogin] = useState("");
  const [botError, setBotError] = useState<string | null>(null);

  const [audit, setAudit] = useState<AuditLine[] | null>(null);
  const refreshAudit = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  const write = useCallback((text: string, error = false) => {
    setLog((l) => [
      ...l,
      { at: new Date().toLocaleTimeString("es-ES"), text, error },
    ]);
  }, []);

  const logout = useCallback(() => {
    writeKey(null);
    setKey("");
    setStatus(null);
    setLog([]);
  }, []);

  const loadStatus = useCallback(
    async (secret: string) => {
      const reply = await callAdmin<Status>(
        "/api/admin-status",
        secret,
        "POST",
      );
      if (reply.status === 401) return "unauthorized" as const;
      if (!reply.ok) {
        write(`No se pudo leer el estado: ${errorText(reply.data)}`, true);
        return "error" as const;
      }
      setStatus(reply.data);
      return "ok" as const;
    },
    [write],
  );

  const loadBots = useCallback(async (secret: string) => {
    const reply = await callAdmin<{ bots?: string[] }>(
      "/api/admin-bots",
      secret,
      "GET",
    );
    if (reply.ok) setBots(reply.data.bots ?? []);
  }, []);

  const loadSettings = useCallback(async (secret: string) => {
    const reply = await callAdmin<{ streamerPlays?: boolean }>(
      "/api/admin-settings",
      secret,
      "GET",
    );
    if (reply.ok) setStreamerPlays(reply.data.streamerPlays === true);
  }, []);

  const loadAudit = useCallback(async (secret: string) => {
    const reply = await callAdmin<{ items?: AuditLine[] }>(
      "/api/admin-audit",
      secret,
      "GET",
    );
    if (reply.ok) setAudit(reply.data.items ?? []);
  }, []);

  useEffect(() => {
    refreshAudit.current = async () => {
      if (key) await loadAudit(key);
    };
  }, [key, loadAudit]);

  useEffect(() => {
    if (!key) return;
    void loadBots(key);
    void loadSettings(key);
    void loadAudit(key);
  }, [key, loadBots, loadSettings, loadAudit]);

  useEffect(() => {
    if (!key) return;
    void loadStatus(key).then((r) => {
      if (r === "unauthorized") logout();
    });
  }, [key, loadStatus, logout]);

  async function onLogin(event: FormEvent) {
    event.preventDefault();
    setLoginError(null);
    const secret = input.trim();
    if (!secret) return;
    await exclusive("login", async () => {
      const result = await loadStatus(secret);
      if (result === "unauthorized") return setLoginError("Clave incorrecta");
      if (result === "error")
        return setLoginError(
          "No se pudo comprobar la clave. Inténtalo de nuevo.",
        );
      writeKey(secret);
      setInput("");
      setKey(secret);
    });
  }

  const runSetup = () =>
    exclusive("setup", async () => {
      write("Creando suscripciones EventSub…");
      const reply = await callAdmin<{ results?: Record<string, string> }>(
        "/api/setup-eventsub",
        key,
        "POST",
      );
      if (reply.ok) {
        for (const [type, result] of Object.entries(reply.data.results ?? {})) {
          write(`${type}: ${result}`, result.startsWith("error"));
        }
      } else {
        write(`EventSub falló: ${errorText(reply.data)}`, true);
      }
      await loadStatus(key);
    });

  const runBackfill = () =>
    exclusive("backfill", async () => {
      write("Dando recompensas a los followers antiguos…");
      let rewarded = 0;
      let followers = 0;
      for (let pass = 1; pass <= MAX_BACKFILL_PASSES; pass++) {
        const reply = await callAdmin<{
          followers: number;
          processed: number;
          rewarded: number;
          finished: boolean;
        }>("/api/backfill-followers", key, "POST");
        if (!reply.ok) {
          write(`Backfill falló: ${errorText(reply.data)}`, true);
          break;
        }
        rewarded += reply.data.rewarded;
        followers = reply.data.followers;
        write(
          `Pasada ${pass}: ${reply.data.processed} de ${followers} followers revisados, ${reply.data.rewarded} recompensados`,
        );
        if (reply.data.finished) {
          write(
            `Backfill terminado: ${rewarded} followers recompensados de ${followers}.`,
          );
          break;
        }
        if (pass === MAX_BACKFILL_PASSES)
          write("Backfill sin terminar: vuelve a lanzarlo.", true);
      }
      await loadStatus(key);
    });

  async function runGift(event: FormEvent) {
    event.preventDefault();
    setGiftError(null);
    const count = Math.min(6, Math.max(1, Math.floor(Number(giftCount)) || 1));
    let logins = parseLogins(giftLogins);
    if (giftMode === "users" && logins.length === 0)
      return setGiftError("Indica al menos un usuario");
    if (
      giftMode === "all" &&
      !window.confirm(
        `¿Regalar ${count} Pokémon de tier ${giftTier} a TODOS los usuarios?`,
      )
    )
      return;

    await exclusive("gift", async () => {
      const notFound = new Set<string>();
      let processed = 0;
      let gifted = 0;
      let after: string | undefined;
      write(
        giftMode === "all"
          ? "Regalando a todos los usuarios…"
          : `Regalando a ${logins.length} usuario(s)…`,
      );
      for (let pass = 1; pass <= MAX_GIFT_PASSES; pass++) {
        const payload =
          giftMode === "all"
            ? {
                mode: "all",
                ...(after ? { after } : {}),
                count,
                tier: giftTier,
                announce: giftAnnounce,
              }
            : {
                mode: "users",
                logins,
                count,
                tier: giftTier,
                announce: giftAnnounce,
              };
        const reply = await callAdmin<GiftReply>(
          "/api/admin-gift",
          key,
          "POST",
          payload,
        );
        if (!reply.ok) {
          write(`Regalo falló: ${errorText(reply.data)}`, true);
          break;
        }
        processed += reply.data.processed;
        gifted += reply.data.gifted;
        reply.data.notFound?.forEach((l) => notFound.add(l));
        if (reply.data.finished) {
          write(`Regalo terminado: ${processed} usuarios, ${gifted} Pokémon.`);
          break;
        }
        if (reply.data.processed === 0) {
          write(
            "Regalo detenido: no hubo progreso. Vuelve a intentarlo.",
            true,
          );
          break;
        }
        after = reply.data.nextAfter;
        logins = reply.data.remaining ?? logins;
      }
      if (notFound.size > 0)
        write(
          `No encontrados: ${[...notFound].join(", ")} (regístralos primero).`,
          true,
        );
    });
  }

  async function runRegister(event: FormEvent) {
    event.preventDefault();
    setNewError(null);
    const login = newLogin.trim().replace(/^@/, "").toLowerCase();
    if (!login) return setNewError("Escribe el usuario de Twitch");
    await exclusive("register", async () => {
      const reply = await callAdmin<{
        created: boolean;
        rewarded: boolean;
        user?: { displayName: string };
      }>("/api/admin-user", key, "POST", { login, follower: newFollower });
      if (!reply.ok) {
        write(`Registro falló: ${errorText(reply.data)}`, true);
      } else {
        const name = reply.data.user?.displayName ?? login;
        const extra = reply.data.rewarded
          ? " (+100 puntos y regalo de bienvenida)"
          : "";
        write(
          reply.data.created
            ? `${name} registrado${extra}.`
            : `${name} ya estaba registrado${extra}.`,
        );
        setNewLogin("");
      }
      await loadStatus(key);
    });
  }

  async function runPoints(event: FormEvent) {
    event.preventDefault();
    setPointsError(null);
    const login = pointsLogin.trim().replace(/^@/, "").toLowerCase();
    if (!login) return setPointsError("Escribe el usuario de Twitch");
    const delta = Number(pointsDelta);
    if (pointsDelta.trim() === "" || !Number.isInteger(delta))
      return setPointsError("La cantidad debe ser un número entero");
    if (delta === 0)
      return setPointsError("La cantidad debe ser distinto de 0");
    const reason = pointsReason.trim();
    if (!reason) return setPointsError("Indica el motivo de la corrección");
    await exclusive("points", async () => {
      const reply = await callAdmin<{
        before: number;
        after: number;
        awarded: number;
      }>("/api/admin-points", key, "POST", { login, delta, reason });
      if (!reply.ok) {
        write(`Corrección falló: ${errorText(reply.data)}`, true);
        return;
      }
      const extra = reply.data.awarded
        ? ` (+${reply.data.awarded} Pokémon)`
        : "";
      write(
        `${login}: ${reply.data.before} → ${reply.data.after} puntos${extra}.`,
      );
      setPointsDelta("");
      setPointsReason("");
      await loadStatus(key);
    });
  }

  const runStreamerPlays = (value: boolean) =>
    exclusive("settings", async () => {
      const reply = await callAdmin<{ streamerPlays?: boolean }>(
        "/api/admin-settings",
        key,
        "POST",
        { streamerPlays: value },
      );
      if (!reply.ok) {
        write(`Ajuste falló: ${errorText(reply.data)}`, true);
        return;
      }
      setStreamerPlays(reply.data.streamerPlays === true);
      write(
        value
          ? "El streamer participa: puntúa y puede combatir."
          : "El streamer deja de participar.",
      );
    });

  async function runBot(action: "add" | "remove", raw: string) {
    setBotError(null);
    const login = raw.trim().replace(/^@/, "").toLowerCase();
    if (!login) return setBotError("Escribe el usuario del bot");
    await exclusive(`bot-${action}`, async () => {
      const reply = await callAdmin<{ bots?: string[] }>(
        "/api/admin-bots",
        key,
        "POST",
        { action, login },
      );
      if (!reply.ok) {
        write(`Bots falló: ${errorText(reply.data)}`, true);
        return;
      }
      setBots(reply.data.bots ?? []);
      if (action === "add") setBotLogin("");
      write(
        action === "add"
          ? `${login} ya no puntúa.`
          : `${login} vuelve a puntuar.`,
      );
    });
  }

  if (!key) {
    return (
      <>
        <h1>Administración</h1>
        <form className="admin-login" onSubmit={onLogin}>
          <label htmlFor="admin-key">Clave de administrador</label>
          <input
            id="admin-key"
            type="password"
            autoComplete="current-password"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button
            type="submit"
            className="button"
            disabled={busy !== null}
            aria-busy={busy === "login"}
          >
            Entrar
          </button>
          {loginError && (
            <p className="status status--error" role="alert">
              {loginError}
            </p>
          )}
        </form>
      </>
    );
  }

  const cards: [string, number | string][] = status
    ? [
        ["Usuarios", status.counts.users],
        ["Followers conocidos", status.counts.followers],
        ["Followers en Twitch", status.twitch.liveFollowers ?? "—"],
        ["Líneas de chat", status.counts.activity],
        ["Combates", status.counts.battles],
        ["Pokémon en el catálogo", status.counts.pokemonPool],
      ]
    : [];

  return (
    <div className="admin">
      <div className="admin__head">
        <h1>Administración</h1>
        <div className="admin__head-actions">
          <button
            type="button"
            className="button button--small"
            disabled={busy !== null}
            aria-busy={busy === "status"}
            onClick={() =>
              void exclusive("status", async () => void (await loadStatus(key)))
            }
          >
            Actualizar estado
          </button>
          <button
            type="button"
            className="button button--small"
            disabled={busy !== null}
            onClick={logout}
          >
            Cerrar sesión
          </button>
        </div>
      </div>

      {status?.warnings.length ? (
        <ul className="admin__warnings" aria-label="Avisos">
          {status.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}

      {status ? (
        <>
          <dl className="stat-cards">
            {cards.map(([label, value]) => (
              <div key={label} className="stat-card">
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>

          <section className="section" aria-labelledby="twitch-title">
            <h2 id="twitch-title">Twitch</h2>
            <ul className="admin__list">
              <li>
                Streamer:{" "}
                {status.twitch.broadcaster.connected
                  ? `conectado (${status.twitch.broadcaster.login})`
                  : "sin conectar"}
              </li>
              <li>
                Bot:{" "}
                {status.twitch.bot.connected
                  ? `conectado (${status.twitch.bot.login})`
                  : "sin conectar (se escribe con la cuenta del streamer)"}
              </li>
              <li>Afiliado: {status.config.affiliate ? "sí" : "no"}</li>
            </ul>
            <h3>Suscripciones EventSub</h3>
            {status.eventsub.length > 0 ? (
              <ul className="admin__list">
                {status.eventsub.map((s) => (
                  <li key={s.type}>
                    <code>{s.type}</code>{" "}
                    <span className="pill pill--outline">{s.status}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="status">No hay suscripciones activas.</p>
            )}
          </section>
        </>
      ) : (
        <p className="status">Cargando el estado…</p>
      )}

      <section className="section" aria-labelledby="actions-title">
        <h2 id="actions-title">Acciones</h2>
        <div className="admin__actions">
          <button
            type="button"
            className="button"
            disabled={busy !== null}
            aria-busy={busy === "setup"}
            onClick={() => void runSetup()}
          >
            Crear suscripciones EventSub
          </button>
          <button
            type="button"
            className="button"
            disabled={busy !== null}
            aria-busy={busy === "backfill"}
            onClick={() => void runBackfill()}
          >
            Dar recompensas a followers antiguos
          </button>
        </div>
        <p className="status">
          Ambas son seguras de repetir: no duplican suscripciones ni
          recompensas.
        </p>
      </section>

      <section className="section" aria-labelledby="gift-title">
        <h2 id="gift-title">Regalar Pokémon</h2>
        <form className="admin-form" onSubmit={runGift}>
          <fieldset className="admin-form__row">
            <legend>Quién lo recibe</legend>
            <label>
              <input
                type="radio"
                name="gift-mode"
                checked={giftMode === "users"}
                onChange={() => setGiftMode("users")}
              />
              Usuarios concretos
            </label>
            <label>
              <input
                type="radio"
                name="gift-mode"
                checked={giftMode === "all"}
                onChange={() => setGiftMode("all")}
              />
              Todos los usuarios
            </label>
          </fieldset>
          {giftMode === "users" && (
            <>
              <label htmlFor="gift-logins">
                Usuarios (separados por comas o espacios)
              </label>
              <textarea
                id="gift-logins"
                rows={2}
                value={giftLogins}
                onChange={(e) => setGiftLogins(e.target.value)}
              />
            </>
          )}
          <div className="admin-form__row">
            <label>
              Tier del regalo
              <select
                value={giftTier}
                onChange={(e) =>
                  setGiftTier(e.target.value as (typeof TIERS)[number])
                }
              >
                {TIERS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Cantidad por usuario
              <input
                type="number"
                min={1}
                max={6}
                value={giftCount}
                onChange={(e) => setGiftCount(e.target.value)}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={giftAnnounce}
                onChange={(e) => setGiftAnnounce(e.target.checked)}
              />
              Avisar en el chat
            </label>
          </div>
          <p className="status">
            Con el equipo completo, el regalo mejora al Pokémon de menor BST
            (como un premio normal). No gasta los premios por puntos.
          </p>
          <button
            type="submit"
            className="button"
            disabled={busy !== null}
            aria-busy={busy === "gift"}
          >
            Regalar Pokémon
          </button>
          {giftError && (
            <p className="status status--error" role="alert">
              {giftError}
            </p>
          )}
        </form>
      </section>

      <section className="section" aria-labelledby="register-title">
        <h2 id="register-title">Registrar usuario</h2>
        <form className="admin-form" onSubmit={runRegister}>
          <label htmlFor="new-login">Usuario de Twitch</label>
          <input
            id="new-login"
            value={newLogin}
            onChange={(e) => setNewLogin(e.target.value)}
          />
          <label>
            <input
              type="checkbox"
              checked={newFollower}
              onChange={(e) => setNewFollower(e.target.checked)}
            />
            Es follower (+100 puntos y regalo de bienvenida)
          </label>
          <button
            type="submit"
            className="button"
            disabled={busy !== null}
            aria-busy={busy === "register"}
          >
            Registrar usuario
          </button>
          {newError && (
            <p className="status status--error" role="alert">
              {newError}
            </p>
          )}
        </form>
      </section>

      <section className="section" aria-labelledby="points-title">
        <h2 id="points-title">Corregir puntos</h2>
        <form className="admin-form" onSubmit={runPoints}>
          <label htmlFor="points-login">Usuario a corregir</label>
          <input
            id="points-login"
            value={pointsLogin}
            onChange={(e) => setPointsLogin(e.target.value)}
          />
          <label htmlFor="points-delta">
            Puntos a sumar o restar (negativo resta)
          </label>
          <input
            id="points-delta"
            inputMode="numeric"
            value={pointsDelta}
            onChange={(e) => setPointsDelta(e.target.value)}
          />
          <label htmlFor="points-reason">Motivo</label>
          <input
            id="points-reason"
            value={pointsReason}
            onChange={(e) => setPointsReason(e.target.value)}
          />
          <p className="status">
            Sumar da los Pokémon que desbloquee. Restar no quita Pokémon: el
            siguiente hay que volver a ganarlo. El motivo queda en el historial.
          </p>
          <button
            type="submit"
            className="button"
            disabled={busy !== null}
            aria-busy={busy === "points"}
          >
            Aplicar corrección
          </button>
          {pointsError && (
            <p className="status status--error" role="alert">
              {pointsError}
            </p>
          )}
        </form>
      </section>

      <section className="section" aria-labelledby="settings-title">
        <h2 id="settings-title">Participación del streamer</h2>
        <label>
          <input
            type="checkbox"
            checked={streamerPlays === true}
            disabled={streamerPlays === null || busy !== null}
            aria-busy={busy === "settings"}
            onChange={(e) => void runStreamerPlays(e.target.checked)}
          />
          El streamer participa (puntos, Pokémon y combates)
        </label>
        <p className="status">
          Desactivado, el streamer no puntúa ni puede combatir. Si su cuenta
          está en la lista de bots ignorados, seguirá sin puntuar.
        </p>
      </section>

      <section className="section" aria-labelledby="bots-title">
        <h2 id="bots-title">Bots ignorados</h2>
        <p className="status">
          Estas cuentas no puntúan ni salen en los rankings nuevos.
        </p>
        {bots === null ? (
          <p className="status">Cargando bots…</p>
        ) : bots.length === 0 ? (
          <p className="status">No hay bots ignorados.</p>
        ) : (
          <ul className="admin__list admin__bots">
            {bots.map((b) => (
              <li key={b}>
                <span>{b}</span>
                <button
                  type="button"
                  className="button button--small"
                  disabled={busy !== null}
                  aria-busy={busy === "bot-remove"}
                  aria-label={`Quitar a ${b}`}
                  onClick={() => void runBot("remove", b)}
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="admin-form"
          onSubmit={(e) => {
            e.preventDefault();
            void runBot("add", botLogin);
          }}
        >
          <label htmlFor="bot-login">Usuario del bot</label>
          <input
            id="bot-login"
            value={botLogin}
            onChange={(e) => setBotLogin(e.target.value)}
          />
          <button
            type="submit"
            className="button"
            disabled={busy !== null}
            aria-busy={busy === "bot-add"}
          >
            Añadir bot
          </button>
          {botError && (
            <p className="status status--error" role="alert">
              {botError}
            </p>
          )}
        </form>
      </section>

      <section className="section" aria-labelledby="audit-title">
        <div className="panel__head">
          <h2 id="audit-title">Historial de acciones</h2>
          <button
            type="button"
            className="button button--small"
            disabled={busy !== null}
            onClick={() => void loadAudit(key)}
          >
            Actualizar historial
          </button>
        </div>
        {audit === null ? (
          <p className="status">Cargando historial…</p>
        ) : audit.length === 0 ? (
          <p className="status">Todavía no hay acciones registradas.</p>
        ) : (
          <ol className="admin__log admin__audit">
            {audit.map((a, i) => (
              <li key={`${a.at}-${i}`}>
                <time dateTime={new Date(a.at).toISOString()}>
                  {new Date(a.at).toLocaleString("es-ES")}
                </time>{" "}
                <span className="pill pill--outline">{a.action}</span>{" "}
                {a.summary}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="section" aria-labelledby="log-title">
        <h2 id="log-title">Registro</h2>
        <ol className="admin__log" role="log" aria-live="polite">
          {log.length === 0 && (
            <li className="status">Aún no has lanzado nada.</li>
          )}
          {log.map((l, i) => (
            <li key={i} className={l.error ? "admin__log-error" : undefined}>
              <time>{l.at}</time> {l.text}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
