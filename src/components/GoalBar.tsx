import type { Meta } from '../lib/api';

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
  milestones: Meta['milestones'];
}

export function GoalBar({ current, goal, milestones }: Props) {
  const percent = routeProgress(
    current,
    milestones.map((m) => m.at),
  );
  const next = milestones.find((m) => !m.reached);

  return (
    <div className="goal">
      <p className="goal__count">
        <span className="goal__now">{`${current} / ${goal}`}</span> followers
      </p>

      <div className="route" role="img" aria-label={`${current} de ${goal} followers`}>
        <div className="route__track">
          <div className="route__fill" style={{ ['--route-pct' as string]: `${percent}%` }} />
        </div>
        <ol className="route__stops">
          {milestones.map((m) => (
            <li key={m.at} className="route__stop" data-reached={m.reached}>
              <span className="route__dot" />
              <span className="route__at">{m.at}</span>
            </li>
          ))}
        </ol>
      </div>

      <p className="goal__next">
        {next ? (
          <>
            Siguiente recompensa a los {next.at} followers: <strong>{next.reward}</strong>
          </>
        ) : (
          <strong>Meta completada. Gracias por el apoyo.</strong>
        )}
      </p>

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
