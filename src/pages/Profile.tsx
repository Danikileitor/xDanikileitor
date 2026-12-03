import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { POINTS_PER_POKEMON } from '../../shared/constants';
import { PokemonCard } from '../components/PokemonCard';
import { getProfile } from '../lib/api';
import { usePolling } from '../lib/usePolling';

const TEAM_SIZE = 6;

export function Profile() {
  const { login = '' } = useParams();
  // Se envuelve el resultado: `loaded === null` es "cargando", y `loaded.profile === null` es "no existe".
  const fetchProfile = useCallback(async () => ({ profile: await getProfile(login) }), [login]);
  const { data: loaded, error } = usePolling(fetchProfile, 30_000);

  if (!loaded && error) return <p className="status status--error">No se pudo cargar el perfil. Se reintenta solo.</p>;
  if (!loaded) return <p className="status">Cargando perfil…</p>;

  const data = loaded.profile;
  if (!data) {
    return (
      <>
        <h1>Viewer no encontrado</h1>
        <p className="empty">
          No hay ningún viewer con el nombre «{login}». Aparece en la web cuando escribe por primera vez en el chat.{' '}
          <Link to="/buscar">Buscar otro viewer</Link>
        </p>
      </>
    );
  }

  const toNext = POINTS_PER_POKEMON - (data.points % POINTS_PER_POKEMON);
  const slots = Array.from({ length: TEAM_SIZE }, (_, i) => data.team[i]);

  return (
    <>
      <h1>{data.displayName}</h1>

      <dl className="stats">
        <div>
          <dt>Puntos</dt>
          <dd>{data.points.toLocaleString('es-ES')}</dd>
        </div>
        <div>
          <dt>Mensajes</dt>
          <dd>{data.messages.toLocaleString('es-ES')}</dd>
        </div>
        <div>
          <dt>Emotes</dt>
          <dd>{data.emotes.toLocaleString('es-ES')}</dd>
        </div>
        <div>
          <dt>Victorias</dt>
          <dd>{data.wins.toLocaleString('es-ES')}</dd>
        </div>
      </dl>
      <p className="lead">
        Le faltan {toNext} puntos para su siguiente Pokémon.
      </p>

      <section className="section" aria-labelledby="team-title">
        <h2 id="team-title">Equipo</h2>
        <div className="box">
          {slots.map((p, i) => (
            <PokemonCard key={p ? `${p.speciesId}-${p.obtainedAt}` : `empty-${i}`} pokemon={p} />
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="box-title">
        <h2 id="box-title">Caja</h2>
        {data.box.length === 0 ? (
          <p className="empty">La caja está vacía. Aquí van los Pokémon que no entran en el equipo.</p>
        ) : (
          <div className="box">
            {data.box.map((p) => (
              <PokemonCard key={`${p.speciesId}-${p.obtainedAt}`} pokemon={p} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
