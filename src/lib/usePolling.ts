import { useEffect, useRef, useState } from "react";

/**
 * Llama a `fetcher` al montar y luego cada `intervalMs`. Se salta los ciclos con la pestaña oculta.
 * El fetcher se lee de una ref: para cambiar de consulta, remonta el componente con `key`.
 */
export function usePolling<T>(
  fetcher: () => Promise<T>,
  intervalMs: number,
): { data: T | null; error: Error | null } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const latest = useRef(fetcher);
  latest.current = fetcher;

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const value = await latest.current();
        if (cancelled) return;
        setData(value);
        setError(null);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err : new Error(String(err)));
      }
    };

    run();
    const id = setInterval(run, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [intervalMs]);

  return { data, error };
}
