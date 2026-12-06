import { useCallback, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { ChatFeed } from "../components/ChatFeed";
import { RecentPrizes } from "../components/RecentPrizes";
import { GoalBar } from "../components/GoalBar";
import { SocialLinks } from "../components/SocialLinks";
import { getMeta } from "../lib/api";
import { TWITCH_CHANNEL, useStreamSlot } from "../lib/stream";
import { usePageTitle } from "../lib/usePageTitle";
import { usePolling } from "../lib/usePolling";

const CHAT_POPUP_URL = `https://www.twitch.tv/popout/${TWITCH_CHANNEL}/chat?popout=`;

/** Abre el chat en una ventana emergente. Si el navegador la bloquea, el enlace funciona como siempre. */
function openChatPopup(event: MouseEvent<HTMLAnchorElement>) {
  const left = Math.max(0, window.screenX + window.outerWidth - 420);
  const popup = window.open(
    CHAT_POPUP_URL,
    "twitch-chat",
    `popup=yes,width=400,height=700,left=${left},top=80`,
  );
  if (popup) event.preventDefault();
}

/** Inicio: cuatro recuadros, de izquierda a derecha y de arriba abajo: título y redes, metas, directo y chat. */
export function Home() {
  usePageTitle();
  const fetchMeta = useCallback(getMeta, []);
  const { data: meta, error } = usePolling(fetchMeta, 60_000);
  const streamSlot = useStreamSlot();

  return (
    <div className="board" data-testid="board">
      <section className="panel board__hero" aria-labelledby="home-title">
        <h1 id="home-title" className="hero__title">
          xDanikileitor
        </h1>
        <p className="hero__lead">
          Randomlocke de Pokémon en directo. Suma puntos en el chat, consigue un
          Pokémon cada 500 y reta a otros con <code>!combate @usuario</code>.
          Mira tu equipo con <code>!equipo</code>.
        </p>
        <div className="hero__actions">
          <Link className="button button--primary" to="/rankings">
            Ver ranking global
          </Link>
        </div>
        <div className="hero__prizes">
          <p className="hero__follow-label">Últimos premios</p>
          <RecentPrizes />
        </div>
        <div className="hero__follow">
          <p className="hero__follow-label">Sígueme en redes</p>
          <SocialLinks />
        </div>
      </section>

      <section className="panel board__goal" aria-labelledby="meta-title">
        <h2 id="meta-title">Meta de followers</h2>
        {meta ? (
          <GoalBar
            current={meta.current}
            goal={meta.goal}
            milestones={meta.milestones}
          />
        ) : error ? (
          <p className="status status--error">
            No se pudo cargar la meta. Se reintenta sola cada minuto.
          </p>
        ) : (
          <p className="status">Cargando la meta…</p>
        )}
      </section>

      <section className="panel board__stream" aria-labelledby="stream-title">
        <div className="panel__head">
          <h2 id="stream-title">Directo en Twitch</h2>
          <a
            className="button button--small"
            href={`https://www.twitch.tv/${TWITCH_CHANNEL}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir en Twitch
          </a>
        </div>
        {/* El reproductor real vive en el Layout y se coloca sobre este hueco. */}
        <div className="stream-slot" ref={streamSlot} />
      </section>

      <section className="panel board__chat" aria-labelledby="chat-title">
        <div className="panel__head">
          <h2 id="chat-title">Chat en tiempo real</h2>
          <a
            className="button button--small"
            href={CHAT_POPUP_URL}
            onClick={openChatPopup}
            target="_blank"
            rel="noopener noreferrer"
          >
            Escribir en Twitch
          </a>
        </div>
        <ChatFeed />
      </section>
    </div>
  );
}
