import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { getRanking, type RankBy } from '../lib/api';
import { usePolling } from '../lib/usePolling';

const TABS: { by: RankBy; label: string; unit: string }[] = [
  { by: 'points', label: 'Puntos', unit: 'puntos' },
  { by: 'messages', label: 'Mensajes', unit: 'mensajes' },
  { by: 'emotes', label: 'Emotes', unit: 'emotes' },
  { by: 'wins', label: 'Victorias', unit: 'victorias' },
  { by: 'bst', label: 'Equipo (BST)', unit: 'BST' },
];

function RankingTable({ by, unit }: { by: RankBy; unit: string }) {
  const fetchRanking = useCallback(() => getRanking(by), [by]);
  const { data, error } = usePolling(fetchRanking, 45_000);

  if (error && !data) return <p className="status status--error">No se pudo cargar el ranking. Se reintenta solo.</p>;
  if (!data) return <p className="status">Cargando ranking…</p>;
  if (data.length === 0) return <p className="empty">Aún no hay nadie en este ranking. Escribe en el chat para ser el primero.</p>;

  return (
    <ol className="ranking">
      {data.map((r, i) => (
        <li key={r.login} className="ranking__row" data-podium={i < 3}>
          <span className="ranking__pos">{i + 1}</span>
          <Link to={`/usuario/${r.login}`} className="ranking__name">
            {r.displayName}
          </Link>
          <span className="ranking__value">
            {r.value.toLocaleString('es-ES')} <span className="ranking__unit">{unit}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Rankings() {
  const [by, setBy] = useState<RankBy>('points');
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
