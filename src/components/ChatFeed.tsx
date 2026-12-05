import { useEffect, useRef } from "react";
import type { ActivityDoc } from "../../shared/types";
import { getActivity } from "../lib/api";
import { usePolling } from "../lib/usePolling";

const REFRESH_MS = 4_000;
const NEAR_BOTTOM_PX = 48;

function gainedLabel(entry: ActivityDoc): string | null {
  if (entry.kind === "follow") return `+${entry.gained} (FOLLOW)`;
  if (entry.gained <= 0) return null;
  return entry.emotes > 0
    ? `+${entry.gained} (MSG + ${entry.emotes}E)`
    : `+${entry.gained} (MSG)`;
}

const pretty = (name: string) => name.replace(/-/g, " ");

function awardVerb(a: NonNullable<ActivityDoc["award"]>): string {
  if (a.outcome === "shiny") return "ha hecho shiny a";
  if (a.outcome === "tier" || a.outcome === "bst")
    return `ha mejorado a ${pretty(a.from ?? "?")} en`;
  return a.gift ? "recibe de regalo a" : "ha conseguido a";
}

function AwardRow({ entry }: { entry: ActivityDoc }) {
  const a = entry.award!;
  return (
    <li className="feed__row feed__row--award" data-tier={a.tier}>
      <img
        className="feed__sprite"
        src={a.sprite}
        alt={pretty(a.name)}
        width={32}
        height={32}
        loading="lazy"
      />
      <strong className="feed__name">{entry.displayName}</strong>
      <span className="feed__text">{awardVerb(a)}</span>
      <strong className="feed__mon">{pretty(a.name)}</strong>
      <span className="tier" data-tier={a.tier}>
        Tier {a.tier}
      </span>
      {a.shiny && a.outcome !== "shiny" && (
        <span className="feed__shiny">✨ Shiny</span>
      )}
    </li>
  );
}

function BattleRow({ entry }: { entry: ActivityDoc }) {
  const b = entry.battle!;
  return (
    <li className="feed__row feed__row--battle">
      <span aria-hidden="true">⚔️</span>
      <strong className="feed__name">{b.winner}</strong>
      <span className="feed__text">gana el combate a</span>
      <strong className="feed__name">{b.loser}</strong>
      <span className="feed__gain">{b.score}</span>
    </li>
  );
}

function HeartBadge() {
  return (
    <span
      className="feed__badge"
      role="img"
      aria-label="Follower"
      title="Follower"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path
          fill="currentColor"
          d="M12 21.2 10.6 20C5.4 15.3 2 12.2 2 8.5 2 5.4 4.4 3 7.5 3c1.7 0 3.4.8 4.5 2.1C13.1 3.8 14.8 3 16.5 3 19.6 3 22 5.4 22 8.5c0 3.7-3.4 6.8-8.6 11.5L12 21.2z"
        />
      </svg>
    </span>
  );
}

/** Historial del chat en directo: mensajes con su badge, puntos totales y puntos ganados, y los follows nuevos. */
export function ChatFeed() {
  const { data, error } = usePolling(getActivity, REFRESH_MS);
  const box = useRef<HTMLOListElement | null>(null);
  const stuck = useRef(true);

  // Si estabas leyendo lo último, la lista baja sola con cada mensaje; si subiste a mirar atrás, no te mueve.
  const last = data?.[data.length - 1]?.at;
  useEffect(() => {
    const el = box.current;
    if (el && stuck.current) el.scrollTop = el.scrollHeight;
  }, [last, data?.length]);

  const onScroll = () => {
    const el = box.current;
    if (el)
      stuck.current =
        el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };

  return (
    <div className="feed">
      {data && data.length > 0 ? (
        <ol
          className="feed__list"
          role="log"
          aria-live="polite"
          aria-label="Chat en directo"
          ref={box}
          onScroll={onScroll}
        >
          {data.map((e, i) => {
            if (e.kind === "battle" && e.battle)
              return <BattleRow key={`${e.at}-${e.login}-${i}`} entry={e} />;
            if (e.kind === "award" && e.award)
              return <AwardRow key={`${e.at}-${e.login}-${i}`} entry={e} />;
            const gained = gainedLabel(e);
            return (
              <li
                key={`${e.at}-${e.login}-${i}`}
                className={
                  e.kind === "follow"
                    ? "feed__row feed__row--follow"
                    : "feed__row"
                }
              >
                {e.follower && <HeartBadge />}
                <strong className="feed__name">{e.displayName}</strong>
                <span className="feed__pts">{e.totalPoints} PTS</span>
                <span className="feed__text">
                  {e.kind === "follow"
                    ? "ha empezado a seguir el canal"
                    : e.text}
                </span>
                {gained && <span className="feed__gain">{gained}</span>}
              </li>
            );
          })}
        </ol>
      ) : error ? (
        <p className="status status--error feed__empty">
          No se pudo cargar el chat. Se reintenta solo.
        </p>
      ) : data ? (
        <p className="status feed__empty">
          Aún no hay mensajes. Escribe en el chat de Twitch para aparecer aquí.
        </p>
      ) : (
        <p className="status feed__empty">Cargando el chat…</p>
      )}
    </div>
  );
}
