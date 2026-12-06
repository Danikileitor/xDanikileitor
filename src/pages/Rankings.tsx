import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { Skeleton } from "../components/Skeleton";
import { getRanking, type RankBy, type TeamPreview } from "../lib/api";
import { usePageTitle } from "../lib/usePageTitle";
import { usePolling } from "../lib/usePolling";

const TABS: { by: RankBy; label: string; unit: string }[] = [
  { by: "points", label: "Puntos", unit: "puntos" },
  { by: "messages", label: "Mensajes", unit: "mensajes" },
  { by: "emotes", label: "Emotes", unit: "emotes" },
  { by: "wins", label: "Victorias", unit: "victorias" },
  { by: "bst", label: "Equipo (BST)", unit: "BST" },
];

function Avatar({
  name,
  src,
  size = "md",
}: {
  name: string;
  src?: string;
  size?: "md" | "lg";
}) {
  return src ? (
    <img
      className={`avatar avatar--${size}`}
      src={src}
      alt={name}
      width={size === "lg" ? 72 : 36}
      height={size === "lg" ? 72 : 36}
      loading="lazy"
    />
  ) : (
    <span
      className={`avatar avatar--${size} avatar--initial`}
      aria-hidden="true"
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

const TEAM_SLOTS = 6;

/** Seis huecos en dos filas de tres (el podio) o en una fila (la lista); los que faltan salen vacíos. */
function MiniTeam({
  name,
  team,
  layout,
}: {
  name: string;
  team: TeamPreview[];
  layout: "grid" | "row";
}) {
  return (
    <ul
      className={`mini-team mini-team--${layout}`}
      aria-label={`Equipo de ${name}`}
    >
      {Array.from({ length: TEAM_SLOTS }, (_, i) => {
        const p = team[i]?.name ? team[i] : undefined;
        return p ? (
          <li
            key={i}
            className="mini-team__slot"
            data-tier={p.tier}
            data-shiny={p.shiny}
          >
            <img
              src={p.sprite}
              alt={p.name.replace(/-/g, " ")}
              loading="lazy"
            />
          </li>
        ) : (
          <li
            key={i}
            className="mini-team__slot"
            data-empty="true"
            aria-hidden="true"
          />
        );
      })}
    </ul>
  );
}

const PODIUM_ORDER = [1, 0, 2];

function RankingTable({ by, unit }: { by: RankBy; unit: string }) {
  const fetchRanking = useCallback(() => getRanking(by), [by]);
  const { data, error } = usePolling(fetchRanking, 45_000);

  if (error && !data)
    return (
      <p className="status status--error">
        No se pudo cargar el ranking. Se reintenta solo.
      </p>
    );
  if (!data) return <Skeleton rows={6} label="Cargando ranking…" />;
  if (data.length === 0)
    return (
      <p className="empty">
        Aún no hay nadie en este ranking. Escribe en el chat para ser el
        primero.
      </p>
    );

  const top = data.slice(0, 3);
  const rest = data.slice(3);

  return (
    <>
      <ol className="podium" aria-label="Podio">
        {PODIUM_ORDER.filter((i) => top[i]).map((i) => {
          const r = top[i];
          return (
            <li key={r.login} className="podium__place" data-place={i + 1}>
              <Avatar name={r.displayName} src={r.avatar} size="lg" />
              <Link to={`/usuario/${r.login}`} className="podium__name">
                {r.displayName}
              </Link>
              <span className="podium__value">
                {r.value.toLocaleString("es-ES")}{" "}
                <span className="ranking__unit">{unit}</span>
              </span>
              <div className="podium__step">
                <span className="podium__rank" aria-label={`Puesto ${i + 1}`}>
                  {i + 1}
                </span>
                {r.team && (
                  <MiniTeam name={r.displayName} team={r.team} layout="grid" />
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {rest.length > 0 && (
        <ol className="ranking" start={4} aria-label="Resto del ranking">
          {rest.map((r, i) => (
            <li key={r.login} className="ranking__row">
              <span className="ranking__pos">{i + 4}</span>
              <Avatar name={r.displayName} src={r.avatar} />
              <Link to={`/usuario/${r.login}`} className="ranking__name">
                {r.displayName}
              </Link>
              {r.team && (
                <MiniTeam name={r.displayName} team={r.team} layout="row" />
              )}
              <span className="ranking__value">
                {r.value.toLocaleString("es-ES")}{" "}
                <span className="ranking__unit">{unit}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

export function Rankings() {
  usePageTitle("Rankings");
  const [by, setBy] = useState<RankBy>("points");
  const active = TABS.find((t) => t.by === by)!;

  return (
    <>
      <h1>Rankings</h1>
      <div className="tabs" role="tablist" aria-label="Tipo de ranking">
        {TABS.map((t) => (
          <button
            key={t.by}
            id={`tab-${t.by}`}
            role="tab"
            type="button"
            aria-selected={by === t.by}
            aria-controls="ranking-panel"
            className="tabs__tab"
            onClick={() => setBy(t.by)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div id="ranking-panel" role="tabpanel" aria-labelledby={`tab-${by}`}>
        <RankingTable key={by} by={by} unit={active.unit} />
      </div>
    </>
  );
}
