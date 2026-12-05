import { useEffect, useRef, useState } from "react";
import type { Meta } from "../lib/api";

/**
 * Porcentaje de la ruta recorrido. Las paradas van equiespaciadas (la salida y cada hito),
 * y entre dos paradas se interpola según los followers.
 */
export function routeProgress(current: number, stops: number[]): number {
  if (stops.length === 0 || current <= 0) return 0;
  const legs = stops.length;
  let previous = 0;
  for (let i = 0; i < legs; i++) {
    if (current < stops[i]) {
      const fraction = (current - previous) / (stops[i] - previous);
      return ((i + fraction) / legs) * 100;
    }
    previous = stops[i];
  }
  return 100;
}

interface Props {
  current: number;
  goal: number;
  milestones: Meta["milestones"];
}

const CONFETTI_COLORS = [
  "#ff5d8f",
  "#ffd23f",
  "#4ade80",
  "#5aa9ff",
  "#ff5ccf",
  "#9146ff",
];
const CELEBRATION_MS = 8_000;

/** Confeti en CSS puro: cada pieza sale con un ángulo, distancia y retardo fijos (sin azar, para que sea estable). */
function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => (
        <span
          key={i}
          className="confetti__piece"
          style={{
            ["--x" as string]: `${((i * 37) % 100) - 50}`,
            ["--rot" as string]: `${(i * 67) % 360}deg`,
            ["--delay" as string]: `${(i % 7) * 0.08}s`,
            background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          }}
        />
      ))}
    </div>
  );
}

/** Devuelve el hito recién conseguido mientras se mira la página (no los que ya estaban al abrirla). */
function useReachedNow(milestones: Meta["milestones"]) {
  const reachedCount = milestones.filter((m) => m.reached).length;
  const previous = useRef(reachedCount);
  const [celebrated, setCelebrated] = useState<
    Meta["milestones"][number] | null
  >(null);

  useEffect(() => {
    if (reachedCount > previous.current) {
      const latest = [...milestones].reverse().find((m) => m.reached) ?? null;
      setCelebrated(latest);
      const id = setTimeout(() => setCelebrated(null), CELEBRATION_MS);
      previous.current = reachedCount;
      return () => clearTimeout(id);
    }
    previous.current = reachedCount;
  }, [reachedCount, milestones]);

  return celebrated;
}

export function GoalBar({ current, goal, milestones }: Props) {
  const percent = routeProgress(
    current,
    milestones.map((m) => m.at),
  );
  const next = milestones.find((m) => !m.reached);
  const celebrated = useReachedNow(milestones);

  return (
    <div className="goal">
      <p className="goal__count">
        <span className="goal__now">{`${current} / ${goal}`}</span> followers
      </p>

      <div
        className="route"
        role="img"
        aria-label={`${current} de ${goal} followers`}
      >
        <div className="route__track">
          <div
            className="route__fill"
            style={{ ["--route-pct" as string]: `${percent}%` }}
          />
        </div>
        <ol className="route__stops">
          {milestones.map((m) => (
            <li
              key={m.at}
              className="route__stop"
              data-reached={m.reached}
              data-next={m === next ? "true" : undefined}
            >
              <span className="route__dot" />
              <span className="route__at">{m.at}</span>
            </li>
          ))}
        </ol>
      </div>

      {celebrated && (
        <div className="goal__party" role="status">
          <Confetti />
          <strong>¡Meta de {celebrated.at} followers conseguida!</strong>{" "}
          {celebrated.reward}
        </div>
      )}

      {!next && (
        <p className="goal__next">
          <strong>Meta completada. Gracias por el apoyo.</strong>
        </p>
      )}

      <ul className="rewards">
        {milestones.map((m) => (
          <li key={m.at} className="rewards__item" data-reached={m.reached}>
            <span className="rewards__at">{m.at} followers</span>
            <span className="rewards__text">{m.reward}</span>
            {m.reached && <span className="rewards__done">Conseguida</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
