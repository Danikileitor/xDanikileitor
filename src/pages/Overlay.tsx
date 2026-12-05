import { useEffect, useRef, useState } from "react";
import type { ActivityDoc } from "../../shared/types";
import { getActivity } from "../lib/api";
import { usePolling } from "../lib/usePolling";

const POLL_MS = 3_000;
const SHOW_MS = 6_000;
const MAX_QUEUE = 8;

const pretty = (name: string) => name.replace(/-/g, " ");
const keyOf = (e: ActivityDoc) => `${e.kind}|${e.at}|${e.login}`;
const isAlert = (e: ActivityDoc) =>
  e.kind === "follow" ||
  (e.kind === "award" && !!e.award) ||
  (e.kind === "battle" && !!e.battle);

function describe(a: NonNullable<ActivityDoc["award"]>): string {
  if (a.outcome === "shiny") return "hace shiny a";
  if (a.outcome === "tier" || a.outcome === "bst")
    return `mejora a ${pretty(a.from ?? "?")} en`;
  return a.gift ? "recibe de regalo a" : "consigue a";
}

function AlertCard({ entry }: { entry: ActivityDoc }) {
  if (entry.kind === "follow") {
    return (
      <div className="alert alert--follow" role="alert">
        <span className="alert__icon" aria-hidden="true">
          ♥
        </span>
        <div>
          <p className="alert__kicker">Nuevo follow</p>
          <p className="alert__title">{entry.displayName}</p>
          <p className="alert__detail">+{entry.gained} puntos de bienvenida</p>
        </div>
      </div>
    );
  }
  if (entry.kind === "battle") {
    const b = entry.battle!;
    return (
      <div className="alert alert--battle" role="alert">
        <span className="alert__icon" aria-hidden="true">
          ⚔
        </span>
        <div>
          <p className="alert__kicker">Combate terminado</p>
          <p className="alert__title">
            {b.winner} gana a {b.loser}
          </p>
          <p className="alert__detail">
            Marcador {b.score}
            {b.rewarded && " · +50 puntos"}
          </p>
        </div>
      </div>
    );
  }
  const a = entry.award!;
  return (
    <div className="alert alert--award" role="alert" data-tier={a.tier}>
      <img className="alert__sprite" src={a.sprite} alt={pretty(a.name)} />
      <div>
        <p className="alert__kicker">
          {entry.displayName} {describe(a)}
        </p>
        <p className="alert__title">{pretty(a.name)}</p>
        <p className="alert__detail">
          <span className="tier" data-tier={a.tier}>
            Tier {a.tier}
          </span>
          {a.shiny && <span className="alert__shiny"> ✨ Shiny</span>}
        </p>
      </div>
    </div>
  );
}

/**
 * Overlay para OBS (Browser Source): fondo transparente y una alerta a la vez para follows y premios.
 * Lo que ya estaba en el historial al abrirlo no se repite.
 */
export function Overlay({
  pollMs = POLL_MS,
  showMs = SHOW_MS,
}: {
  pollMs?: number;
  showMs?: number;
}) {
  const { data } = usePolling(getActivity, pollMs);
  const seen = useRef<Set<string> | null>(null);
  const [queue, setQueue] = useState<ActivityDoc[]>([]);
  const [current, setCurrent] = useState<ActivityDoc | null>(null);

  useEffect(() => {
    document.body.classList.add("overlay-body");
    return () => document.body.classList.remove("overlay-body");
  }, []);

  useEffect(() => {
    if (!data) return;
    if (!seen.current) {
      seen.current = new Set(data.map(keyOf));
      return;
    }
    const fresh = data.filter((e) => !seen.current!.has(keyOf(e)));
    fresh.forEach((e) => seen.current!.add(keyOf(e)));
    const alerts = fresh.filter(isAlert).sort((a, b) => a.at - b.at);
    if (alerts.length) setQueue((q) => [...q, ...alerts].slice(-MAX_QUEUE));
  }, [data]);

  useEffect(() => {
    if (current || queue.length === 0) return;
    setCurrent(queue[0]);
    setQueue((q) => q.slice(1));
  }, [current, queue]);

  useEffect(() => {
    if (!current) return;
    const id = setTimeout(() => setCurrent(null), showMs);
    return () => clearTimeout(id);
  }, [current, showMs]);

  return (
    <main className="overlay">
      {current && <AlertCard key={keyOf(current)} entry={current} />}
    </main>
  );
}
