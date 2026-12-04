import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { BattlesPanel } from '../components/BattlesPanel';
import { ChatEmbed } from '../components/ChatEmbed';
import { EconomyGuide } from '../components/EconomyGuide';
import { GoalBar } from '../components/GoalBar';
import { SocialLinks } from '../components/SocialLinks';
import { getMeta } from '../lib/api';
import { TWITCH_CHANNEL, useStreamSlot } from '../lib/stream';
import { usePolling } from '../lib/usePolling';

export function Home() {
  const fetchMeta = useCallback(getMeta, []);
  const { data: meta, error } = usePolling(fetchMeta, 60_000);
  const streamSlot = useStreamSlot();

  return (
    <>
      <section className="hero">
        <h1 className="hero__title">Randomlocke de xDanikileitor</h1>
        <p className="hero__lead">
          Escribe en el chat, suma puntos y consigue un Pokémon aleatorio cada 500. Con tu equipo, reta a otros viewers
          escribiendo <code>!combate @usuario</code>.
        </p>
        <div className="hero__actions">
          <Link className="button button--primary" to="/rankings">
            Ver ranking global
          </Link>
        </div>
        <div className="hero__follow">
          <p className="hero__follow-label">Sígueme en redes</p>
          <SocialLinks />
        </div>
      </section>

      <div className="board" data-testid="board">
        <section className="panel board__goal" aria-labelledby="meta-title">
          <h2 id="meta-title">Meta de followers</h2>
          {meta ? (
            <GoalBar current={meta.current} goal={meta.goal} milestones={meta.milestones} />
          ) : error ? (
            <p className="status status--error">No se pudo cargar la meta. Se reintenta sola cada minuto.</p>
          ) : (
            <p className="status">Cargando la meta…</p>
          )}
        </section>

        <section className="panel board__stream" aria-labelledby="stream-title">
          <div className="panel__head">
            <h2 id="stream-title">Directo en Twitch</h2>
            <a className="button button--small" href={`https://www.twitch.tv/${TWITCH_CHANNEL}`} target="_blank" rel="noopener noreferrer">
              Abrir en Twitch
            </a>
          </div>
          {/* El reproductor real vive en el Layout y se coloca sobre este hueco. */}
          <div className="stream-slot" ref={streamSlot} />
        </section>

        <section className="panel board__chat" aria-labelledby="chat-title">
          <h2 id="chat-title">Chat en tiempo real</h2>
          <ChatEmbed />
        </section>

        <section className="panel board__battles" aria-labelledby="battles-title">
          <h2 id="battles-title">Zona de combate</h2>
          <BattlesPanel />
        </section>
      </div>

      <section className="section" aria-labelledby="guide-title">
        <h2 id="guide-title">Cómo se ganan puntos</h2>
        <EconomyGuide affiliate={meta?.affiliate ?? false} />
      </section>
    </>
  );
}
