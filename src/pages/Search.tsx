import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ViewerShell } from "../components/ViewerShell";
import { searchUsers } from "../lib/api";
import { usePageTitle } from "../lib/usePageTitle";

type Result = { login: string; displayName: string };

export function Search() {
  usePageTitle("Buscar");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [failed, setFailed] = useState(false);
  const clean = query.trim().replace(/^@/, "");

  useEffect(() => {
    if (clean.length < 2) {
      setResults(null);
      setFailed(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const items = await searchUsers(clean);
        if (!cancelled) {
          setResults(items);
          setFailed(false);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [clean]);

  return (
    <ViewerShell>
      <h1>Buscar viewers</h1>
      <p className="lead">
        Escribe el nombre de un viewer para ver su equipo de 6 Pokémon y sus
        puntos.
      </p>

      <label className="field" htmlFor="buscar">
        Nombre de usuario
      </label>
      <input
        id="buscar"
        className="input"
        type="search"
        autoComplete="off"
        placeholder="Por ejemplo, xdanikileitor"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div aria-live="polite">
        {clean.length > 0 && clean.length < 2 && (
          <p className="status">Escribe al menos 2 letras.</p>
        )}
        {failed && (
          <p className="status status--error">
            No se pudo buscar. Prueba otra vez en unos segundos.
          </p>
        )}
        {results && results.length === 0 && (
          <p className="empty">
            Nadie empieza por «{clean}». Solo aparecen quienes ya han escrito en
            el chat.
          </p>
        )}
        {results && results.length > 0 && (
          <ul className="list">
            {results.map((r) => (
              <li key={r.login} className="list__row">
                <Link to={`/usuario/${r.login}`}>{r.displayName}</Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </ViewerShell>
  );
}
