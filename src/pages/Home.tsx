import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { EconomyGuide } from '../components/EconomyGuide';
import { GoalBar } from '../components/GoalBar';
import { SocialLinks } from '../components/SocialLinks';
import { getMeta } from '../lib/api';
import { usePolling } from '../lib/usePolling';

export function Home() {
  const fetchMeta = useCallback(getMeta, []);
  const { data: meta, error } = usePolling(fetchMeta, 60_000);

  return (
    <>
      <section className="hero">
        <h1 className="hero__title">Randomlocke de xDanikileitor</h1>
        <p className="hero__lead">
          Escribe en el chat, suma puntos y consigue un Pokémon aleatorio cada 500. Con tu equipo, reta a otros viewers
          escribiendo <code>!combate @usuario</code>.
        </p>
        <div className="hero__actions">
          <a className="button button--primary" href="https://www.twitch.tv/xdanikileitor" target="_blank" rel="noopener noreferrer">
            Ver el directo
          </a>
          <Link className="button" to="/rankings">
            Ver rankings
          </Link>
        </div>
      </section>

      <section className="section" aria-labelledby="meta-title">
        <h2 id="meta-title">Meta de followers</h2>
        {meta ? (
          <GoalBar current={meta.current} goal={meta.goal} milestones={meta.milestones} />
        ) : error ? (
          <p className="status status--error">No se pudo cargar la meta. Se reintenta sola cada minuto.</p>
        ) : (
          <p className="status">Cargando la meta…</p>
        )}
      </section>

      <section className="section split">
        <div>
          <h2>Cómo se ganan puntos</h2>
          <EconomyGuide affiliate={meta?.affiliate ?? false} />
        </div>
        <div>
          <h2>Dónde encontrarme</h2>
          <SocialLinks />
        </div>
      </section>
    </>
  );
}
