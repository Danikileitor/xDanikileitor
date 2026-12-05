import { useCallback } from "react";
import { Link } from "react-router-dom";
import { CHALLENGE_TTL_MS } from "../../shared/constants";
import type { BattleDoc } from "../../shared/types";
import { getBattles } from "../lib/api";
import { Skeleton } from "../components/Skeleton";
import { usePageTitle } from "../lib/usePageTitle";
import { usePolling } from "../lib/usePolling";

const secondsLeft = (b: BattleDoc) =>
  Math.max(0, Math.ceil((b.createdAt + CHALLENGE_TTL_MS - Date.now()) / 1000));

function Player({ login }: { login: string }) {
  return <Link to={`/usuario/${login}`}>@{login}</Link>;
}

export function Battles() {
  usePageTitle("Combates");
  const fetchBattles = useCallback(getBattles, []);
  const { data, error } = usePolling(fetchBattles, 7_000);

  return (
    <>
      <h1>Combates</h1>
      <p className="lead">
        Reta en el chat con <code>!combate @usuario</code>. El rival responde
        con <code>!acepto @retador</code> en menos de 90 segundos. Gana el
        equipo con mejores tipos y BST, y el ganador suma 50 puntos.
      </p>

      {error && !data && (
        <p className="status status--error">
          No se pudieron cargar los combates. Se reintenta solo.
        </p>
      )}
      {!data && !error && <Skeleton rows={3} label="Cargando combates…" />}

      {data && (
        <>
          <section className="section" aria-labelledby="pending-title">
            <h2 id="pending-title">Retos esperando respuesta</h2>
            {data.pending.length === 0 ? (
              <p className="empty">
                No hay retos abiertos. Lanza uno en el chat con{" "}
                <code>!combate @usuario</code>.
              </p>
            ) : (
              <ul className="list">
                {data.pending.map((b) => (
                  <li
                    key={`${b.challengerId}-${b.createdAt}`}
                    className="list__row"
                  >
                    <span>
                      <Player login={b.challengerLogin} /> reta a{" "}
                      <Player login={b.opponentLogin} />
                    </span>
                    <span className="list__aside">
                      caduca en {secondsLeft(b)} s
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="section" aria-labelledby="recent-title">
            <h2 id="recent-title">Últimos combates</h2>
            {data.recent.length === 0 ? (
              <p className="empty">Todavía no ha terminado ningún combate.</p>
            ) : (
              <ul className="list">
                {data.recent.map((b) => {
                  const winner =
                    b.winnerId === b.challengerId
                      ? b.challengerLogin
                      : b.opponentLogin;
                  const loser =
                    b.winnerId === b.challengerId
                      ? b.opponentLogin
                      : b.challengerLogin;
                  return (
                    <li
                      key={`${b.challengerId}-${b.createdAt}`}
                      className="list__row list__row--block"
                    >
                      <details>
                        <summary>
                          <Player login={winner} /> gana a{" "}
                          <Player login={loser} />
                          {b.rewarded && (
                            <span className="chip chip--win">+50 puntos</span>
                          )}
                        </summary>
                        <ol className="duels">
                          {b.duels.map((d, i) => (
                            <li key={i} data-winner={d.winner}>
                              {d.a} contra {d.b}: gana{" "}
                              {d.winner === "A" ? d.a : d.b}
                            </li>
                          ))}
                        </ol>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}
