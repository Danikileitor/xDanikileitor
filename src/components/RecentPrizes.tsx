import { Link } from "react-router-dom";
import { getActivity } from "../lib/api";
import { usePolling } from "../lib/usePolling";

const REFRESH_MS = 15_000;
const MAX_PRIZES = 6;
const pretty = (name: string) => name.replace(/-/g, " ");

/** Tira con los últimos Pokémon conseguidos en el chat: da vida al inicio aunque no haya directo. */
export function RecentPrizes() {
  const { data } = usePolling(getActivity, REFRESH_MS);
  if (!data) return null;
  const prizes = data
    .filter((e) => e.kind === "award" && e.award)
    .reverse()
    .slice(0, MAX_PRIZES);

  if (prizes.length === 0) {
    return (
      <p className="prizes__empty">
        Aún no hay premios. ¡El primer Pokémon puede ser tuyo!
      </p>
    );
  }
  return (
    <ul className="prizes" aria-label="Últimos premios">
      {prizes.map((e) => {
        const a = e.award!;
        return (
          <li
            key={`${e.at}-${e.login}`}
            className="prizes__item"
            data-tier={a.tier}
          >
            <Link
              to={`/usuario/${e.login}`}
              className="prizes__link"
              title={`${e.displayName} · ${pretty(a.name)}`}
            >
              <img
                src={a.sprite}
                alt={pretty(a.name)}
                width={44}
                height={44}
                loading="lazy"
              />
              <span className="prizes__who">{e.displayName}</span>
              <span className="tier" data-tier={a.tier}>
                Tier {a.tier}
              </span>
              {a.shiny && <span aria-label="Shiny">✨</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
