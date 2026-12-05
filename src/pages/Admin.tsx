import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { callAdmin } from '../lib/adminApi';

const STORAGE_KEY = 'admin-key';
const MAX_BACKFILL_PASSES = 60;

interface Status {
  counts: { users: number; followers: number; activity: number; battles: number; pokemonPool: number };
  twitch: {
    broadcaster: { connected: boolean; login?: string };
    bot: { connected: boolean; login?: string };
    liveFollowers: number | null;
  };
  eventsub: { type: string; status: string }[];
  config: { affiliate: boolean };
  warnings: string[];
}

interface LogLine {
  at: string;
  text: string;
  error?: boolean;
}

const readKey = () => {
  try {
    return sessionStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
};
const writeKey = (key: string | null) => {
  try {
    if (key === null) sessionStorage.removeItem(STORAGE_KEY);
    else sessionStorage.setItem(STORAGE_KEY, key);
  } catch {
    // sin almacenamiento: la sesión vale solo mientras la página siga abierta
  }
};

const errorText = (data: unknown) => {
  const e = (data as { error?: unknown } | null)?.error;
  return typeof e === 'string' ? e : 'error desconocido';
};

/** Panel de administración. No está en el menú; protegido por ADMIN_SECRET (lo comprueba cada función). */
export function Admin() {
  const [key, setKey] = useState(readKey);
  const [input, setInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [log, setLog] = useState<LogLine[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  const write = useCallback((text: string, error = false) => {
    setLog((l) => [...l, { at: new Date().toLocaleTimeString('es-ES'), text, error }]);
  }, []);

  const logout = useCallback(() => {
    writeKey(null);
    setKey('');
    setStatus(null);
    setLog([]);
  }, []);

  const loadStatus = useCallback(
    async (secret: string) => {
      const reply = await callAdmin<Status>('/api/admin-status', secret, 'POST');
      if (reply.status === 401) return 'unauthorized' as const;
      if (!reply.ok) {
        write(`No se pudo leer el estado: ${errorText(reply.data)}`, true);
        return 'error' as const;
      }
      setStatus(reply.data);
      return 'ok' as const;
    },
    [write],
  );

  useEffect(() => {
    if (!key) return;
    void loadStatus(key).then((r) => {
      if (r === 'unauthorized') logout();
    });
  }, [key, loadStatus, logout]);

  async function onLogin(event: FormEvent) {
    event.preventDefault();
    setLoginError(null);
    const secret = input.trim();
    if (!secret) return;
    const result = await loadStatus(secret);
    if (result === 'unauthorized') return setLoginError('Clave incorrecta');
    if (result === 'error') return setLoginError('No se pudo comprobar la clave. Inténtalo de nuevo.');
    writeKey(secret);
    setInput('');
    setKey(secret);
  }

  async function runSetup() {
    setBusy('setup');
    write('Creando suscripciones EventSub…');
    const reply = await callAdmin<{ results?: Record<string, string> }>('/api/setup-eventsub', key, 'POST');
    if (reply.ok) {
      for (const [type, result] of Object.entries(reply.data.results ?? {})) {
        write(`${type}: ${result}`, result.startsWith('error'));
      }
    } else {
      write(`EventSub falló: ${errorText(reply.data)}`, true);
    }
    await loadStatus(key);
    setBusy(null);
  }

  async function runBackfill() {
    setBusy('backfill');
    write('Dando recompensas a los followers antiguos…');
    let rewarded = 0;
    let followers = 0;
    for (let pass = 1; pass <= MAX_BACKFILL_PASSES; pass++) {
      const reply = await callAdmin<{ followers: number; processed: number; rewarded: number; finished: boolean }>(
        '/api/backfill-followers',
        key,
        'POST',
      );
      if (!reply.ok) {
        write(`Backfill falló: ${errorText(reply.data)}`, true);
        break;
      }
      rewarded += reply.data.rewarded;
      followers = reply.data.followers;
      write(`Pasada ${pass}: ${reply.data.processed} de ${followers} followers revisados, ${reply.data.rewarded} recompensados`);
      if (reply.data.finished) {
        write(`Backfill terminado: ${rewarded} followers recompensados de ${followers}.`);
        break;
      }
      if (pass === MAX_BACKFILL_PASSES) write('Backfill sin terminar: vuelve a lanzarlo.', true);
    }
    await loadStatus(key);
    setBusy(null);
  }

  if (!key) {
    return (
      <>
        <h1>Administración</h1>
        <form className="admin-login" onSubmit={onLogin}>
          <label htmlFor="admin-key">Clave de administrador</label>
          <input
            id="admin-key"
            type="password"
            autoComplete="current-password"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button type="submit" className="button">
            Entrar
          </button>
          {loginError && (
            <p className="status status--error" role="alert">
              {loginError}
            </p>
          )}
        </form>
      </>
    );
  }

  const cards: [string, number | string][] = status
    ? [
        ['Usuarios', status.counts.users],
        ['Followers conocidos', status.counts.followers],
        ['Followers en Twitch', status.twitch.liveFollowers ?? '—'],
        ['Líneas de chat', status.counts.activity],
        ['Combates', status.counts.battles],
        ['Pokémon en el catálogo', status.counts.pokemonPool],
      ]
    : [];

  return (
    <div className="admin">
      <div className="admin__head">
        <h1>Administración</h1>
        <div className="admin__head-actions">
          <button type="button" className="button button--small" onClick={() => void loadStatus(key)}>
            Actualizar estado
          </button>
          <button type="button" className="button button--small" onClick={logout}>
            Cerrar sesión
          </button>
        </div>
      </div>

      {status?.warnings.length ? (
        <ul className="admin__warnings" aria-label="Avisos">
          {status.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}

      {status ? (
        <>
          <dl className="stat-cards">
            {cards.map(([label, value]) => (
              <div key={label} className="stat-card">
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>

          <section className="section" aria-labelledby="twitch-title">
            <h2 id="twitch-title">Twitch</h2>
            <ul className="admin__list">
              <li>
                Streamer:{' '}
                {status.twitch.broadcaster.connected ? `conectado (${status.twitch.broadcaster.login})` : 'sin conectar'}
              </li>
              <li>Bot: {status.twitch.bot.connected ? `conectado (${status.twitch.bot.login})` : 'sin conectar (se escribe con la cuenta del streamer)'}</li>
              <li>Afiliado: {status.config.affiliate ? 'sí' : 'no'}</li>
            </ul>
            <h3>Suscripciones EventSub</h3>
            {status.eventsub.length > 0 ? (
              <ul className="admin__list">
                {status.eventsub.map((s) => (
                  <li key={s.type}>
                    <code>{s.type}</code> <span className="pill pill--outline">{s.status}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="status">No hay suscripciones activas.</p>
            )}
          </section>
        </>
      ) : (
        <p className="status">Cargando el estado…</p>
      )}

      <section className="section" aria-labelledby="actions-title">
        <h2 id="actions-title">Acciones</h2>
        <div className="admin__actions">
          <button type="button" className="button" disabled={busy !== null} onClick={() => void runSetup()}>
            Crear suscripciones EventSub
          </button>
          <button type="button" className="button" disabled={busy !== null} onClick={() => void runBackfill()}>
            Dar recompensas a followers antiguos
          </button>
        </div>
        <p className="status">Ambas son seguras de repetir: no duplican suscripciones ni recompensas.</p>
      </section>

      <section className="section" aria-labelledby="log-title">
        <h2 id="log-title">Registro</h2>
        <ol className="admin__log" role="log" aria-live="polite">
          {log.length === 0 && <li className="status">Aún no has lanzado nada.</li>}
          {log.map((l, i) => (
            <li key={i} className={l.error ? 'admin__log-error' : undefined}>
              <time>{l.at}</time> {l.text}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
