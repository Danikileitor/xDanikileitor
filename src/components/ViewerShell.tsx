import { useCallback, type ReactNode } from "react";
import { getMeta } from "../lib/api";
import { usePolling } from "../lib/usePolling";
import { EconomyGuide } from "./EconomyGuide";

/** Rincón del viewer: el contenido a la izquierda y, a la derecha, la guía de puntos y reglas. */
export function ViewerShell({ children }: { children: ReactNode }) {
  const fetchMeta = useCallback(getMeta, []);
  const { data: meta } = usePolling(fetchMeta, 60_000);
  return (
    <div className="viewer">
      <div className="panel viewer__main">{children}</div>
      <aside className="panel viewer__guide" aria-labelledby="guide-title">
        <h2 id="guide-title">Cómo se ganan puntos</h2>
        <EconomyGuide affiliate={meta?.affiliate ?? false} />
      </aside>
    </div>
  );
}
