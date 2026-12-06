import { useCallback } from "react";
import { Link, useParams } from "react-router-dom";
import { POINTS_PER_POKEMON } from "../../shared/constants";
import type { PrizeEntry } from "../../shared/types";
import { PokemonCard } from "../components/PokemonCard";
import { Skeleton } from "../components/Skeleton";
import { ViewerShell } from "../components/ViewerShell";
import { getProfile } from "../lib/api";
import { usePageTitle } from "../lib/usePageTitle";
import { usePolling } from "../lib/usePolling";

const TEAM_SIZE = 6;

const pretty = (name: string) => name.replace(/-/g, " ");
const day = (at: number) =>
  new Date(at).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

function prizeText(p: PrizeEntry): string {
  const name = pretty(p.name);
  if (p.outcome === "shiny") return `Hizo shiny a ${name}`;
  if (p.outcome === "tier" || p.outcome === "bst")
    return `Mejoró a ${pretty(p.from ?? "?")} en ${name}`;
  return p.gift ? `Regalo: ${name}` : `Consiguió a ${name}`;
}

export function Profile() {
  const { login = "" } = useParams();
  // Se envuelve el resultado: `loaded === null` es "cargando", y `loaded.profile === null` es "no existe".
  const fetchProfile = useCallback(
    async () => ({ profile: await getProfile(login) }),
    [login],
  );
  const { data: loaded, error } = usePolling(fetchProfile, 30_000);
  usePageTitle(
    loaded?.profile
      ? loaded.profile.displayName
      : loaded
        ? "Viewer no encontrado"
        : "Perfil",
  );

  if (!loaded && error)
    return (
      <p className="status status--error">
        No se pudo cargar el perfil. Se reintenta solo.
      </p>
    );
  if (!loaded) return <Skeleton rows={4} label="Cargando perfil…" />;

  const data = loaded.profile;
  if (!data) {
    return (
      <>
        <h1>Viewer no encontrado</h1>
        <p className="empty">
          No hay ningún viewer con el nombre «{login}». Aparece en la web cuando
          escribe por primera vez en el chat.{" "}
          <Link to="/buscar">Buscar otro viewer</Link>
        </p>
      </>
    );
  }

  const progress = data.points % POINTS_PER_POKEMON;
  const missing = POINTS_PER_POKEMON - progress;
  const slots = Array.from({ length: TEAM_SIZE }, (_, i) => data.team[i]);
  const teamBst = data.team.reduce((sum, p) => sum + p.bst, 0);
  const fmt = (n: number) => n.toLocaleString("es-ES");
  const cards = [
    ["Mensajes enviados", data.messages],
    ["Emotes enviados", data.emotes],
    ["Victorias", data.wins],
    ["Tiradas Pokémon", data.awardCount],
  ] as const;

  return (
    <ViewerShell>
      <div className="profile__head">
        <h1>{data.displayName}</h1>
        <span className="pill">{fmt(data.points)} PTS</span>
        <span className="pill pill--outline profile__bst">
          BST total del equipo: {teamBst}
        </span>
      </div>

      <div className="progress">
        <div className="progress__label">
          <span>Progreso hacia el próximo Pokémon</span>
          <span>Faltan {missing} puntos</span>
        </div>
        <div
          className="progress__bar"
          role="progressbar"
          aria-label="Progreso hacia el próximo Pokémon"
          aria-valuemin={0}
          aria-valuemax={POINTS_PER_POKEMON}
          aria-valuenow={progress}
        >
          <div
            className="progress__fill"
            style={{ width: `${(progress / POINTS_PER_POKEMON) * 100}%` }}
          />
        </div>
      </div>

      <dl className="stat-cards">
        {cards.map(([label, value]) => (
          <div key={label} className="stat-card">
            <dt>{label}</dt>
            <dd>{fmt(value)}</dd>
          </div>
        ))}
      </dl>

      <section className="section" aria-labelledby="team-title">
        <h2 id="team-title">
          Equipo Pokémon ({data.team.length} / {TEAM_SIZE})
        </h2>
        <div className="team">
          {slots.map((p, i) => (
            <PokemonCard
              key={p ? `${p.speciesId}-${p.obtainedAt}` : `empty-${i}`}
              pokemon={p}
            />
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="prizes-title">
        <h2 id="prizes-title">Últimos premios</h2>
        {(data.prizes ?? []).length === 0 ? (
          <p className="status">Todavía no ha conseguido premios.</p>
        ) : (
          <ul className="history">
            {data.prizes!.map((p, i) => (
              <li
                key={`${p.at}-${i}`}
                className="history__row"
                data-tier={p.tier}
              >
                <img
                  src={p.sprite}
                  alt={pretty(p.name)}
                  width={40}
                  height={40}
                  loading="lazy"
                />
                <span className="history__text">{prizeText(p)}</span>
                <span className="tier" data-tier={p.tier}>
                  Tier {p.tier}
                </span>
                {p.shiny && <span aria-label="Shiny">✨</span>}
                <time
                  className="history__when"
                  dateTime={new Date(p.at).toISOString()}
                >
                  {day(p.at)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="section" aria-labelledby="battles-title">
        <h2 id="battles-title">Combates</h2>
        {(data.battles ?? []).length === 0 ? (
          <p className="status">Aún no ha combatido.</p>
        ) : (
          <ul className="history">
            {data.battles!.map((b, i) => (
              <li
                key={`${b.at}-${i}`}
                className="history__row"
                data-result={b.won ? "win" : "loss"}
              >
                <span className="history__result">
                  {b.won ? "Victoria" : "Derrota"}
                </span>
                <span className="history__text">
                  contra{" "}
                  <Link to={`/usuario/${b.opponent}`}>@{b.opponent}</Link>
                </span>
                <span className="history__score">{b.score}</span>
                {b.won && b.rewarded && (
                  <span className="chip chip--win">+50 puntos</span>
                )}
                <time
                  className="history__when"
                  dateTime={new Date(b.at).toISOString()}
                >
                  {day(b.at)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </ViewerShell>
  );
}
