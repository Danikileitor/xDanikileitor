import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { CHALLENGE_TTL_MS, ECONOMY } from '../../shared/constants';
import type { BattleDoc } from '../../shared/types';
import { getBattles } from '../lib/api';
import { usePolling } from '../lib/usePolling';

const RECENT_SHOWN = 4;
const secondsLeft = (b: BattleDoc) => Math.max(0, Math.ceil((b.createdAt + CHALLENGE_TTL_MS - Date.now()) / 1000));

function Player({ login }: { login: string }) {
  return <Link to={`/usuario/${login}`}>@{login}</Link>;
}

/** Resumen de combates para el inicio: retos abiertos y últimos ganadores. El detalle está en /combates. */
export function BattlesPanel() {
  const fetchBattles = useCallback(getBattles, []);
  const { data, error } = usePolling(fetchBattles, 7_000);

  return (
    <div className="battles">
      <div className="battles__how">
        <ol className="steps">
          <li>
            Reta con <code>!combate @usuario</code>
          </li>
          <li>
            El rival responde <code>!acepto @retador</code> en {CHALLENGE_TTL_MS / 1000}&nbsp;s
          </li>
          <li>El ganador suma {ECONOMY.battleWin} puntos</li>
        </ol>
        <p className="battles__more">
          <Link to="/combates">Ver todos los combates</Link>
        </p>
      </div>

      <div className="battles__live">
        {error && !data && <p className="status status--error">No se pudieron cargar los combates. Se reintenta solo.</p>}
        {!data && !error && <p className="status">Cargando combates…</p>}

        {data && (
          <>
            <h3>Retos en espera</h3>
            {data.pending.length === 0 ? (
              <p className="empty">No hay retos abiertos ahora mismo.</p>
            ) : (
              <ul className="list">
                {data.pending.map((b) => (
                  <li key={`${b.challengerId}-${b.createdAt}`} className="list__row">
                    <span>
                      <Player login={b.challengerLogin} /> reta a <Player login={b.opponentLogin} />
                    </span>
                    <span className="list__aside">caduca en {secondsLeft(b)} s</span>
                  </li>
                ))}
              </ul>
            )}

            <h3>Últimos ganadores</h3>
            {data.recent.length === 0 ? (
              <p className="empty">Todavía no ha terminado ningún combate.</p>
            ) : (
              <ul className="list">
                {data.recent.slice(0, RECENT_SHOWN).map((b) => {
                  const winner = b.winnerId === b.challengerId ? b.challengerLogin : b.opponentLogin;
                  const loser = b.winnerId === b.challengerId ? b.opponentLogin : b.challengerLogin;
                  return (
                    <li key={`${b.challengerId}-${b.createdAt}`} className="list__row">
                      <span>
                        <Player login={winner} /> gana a <Player login={loser} />
                      </span>
                      {b.rewarded && <span className="chip chip--win">+{ECONOMY.battleWin} puntos</span>}
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
