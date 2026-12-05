import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export const TWITCH_CHANNEL = "xdanikileitor";

interface StreamContextValue {
  slot: HTMLElement | null;
  setSlot: (el: HTMLElement | null) => void;
}

const StreamContext = createContext<StreamContextValue>({
  slot: null,
  setSlot: () => {},
});

export function StreamProvider({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const value = useMemo(() => ({ slot, setSlot }), [slot]);
  return (
    <StreamContext.Provider value={value}>{children}</StreamContext.Provider>
  );
}

/** Hueco de la página donde debe verse el directo en grande. Úsalo como `ref` de un elemento. */
export function useStreamSlot() {
  return useContext(StreamContext).setSlot;
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** Posición del hueco en coordenadas de página. Se recalcula si cambia su tamaño o el de la página. */
function useSlotBox(slot: HTMLElement | null): Box | null {
  const [box, setBox] = useState<Box | null>(null);

  useLayoutEffect(() => {
    if (!slot) {
      setBox(null);
      return;
    }
    const update = () => {
      const r = slot.getBoundingClientRect();
      setBox({
        top: r.top + window.scrollY,
        left: r.left + window.scrollX,
        width: r.width,
        height: r.height,
      });
    };
    update();
    window.addEventListener("resize", update);
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(slot);
    observer?.observe(document.body);
    return () => {
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [slot]);

  return box;
}

/**
 * Un único reproductor de Twitch para toda la web. Vive en el Layout (no se desmonta al cambiar de página, así que
 * el directo no se corta): en el inicio se coloca encima del hueco `useStreamSlot` y en el resto de páginas pasa
 * a una miniatura fija en la esquina inferior derecha.
 */
export function StreamPlayer() {
  const { slot } = useContext(StreamContext);
  const box = useSlotBox(slot);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (slot) setClosed(false);
  }, [slot]);

  const big = slot !== null;
  if (!big && closed) return null;

  const src = `https://player.twitch.tv/?channel=${TWITCH_CHANNEL}&parent=${encodeURIComponent(window.location.hostname)}&muted=true&autoplay=true`;
  // Mientras se mide el hueco se oculta con visibility (display:none podría reiniciar el iframe).
  const style = big
    ? box
      ? { top: box.top, left: box.left, width: box.width, height: box.height }
      : { visibility: "hidden" as const }
    : undefined;

  return (
    <div className="stream" data-mode={big ? "home" : "mini"} style={style}>
      <iframe
        className="stream__frame"
        title="Directo de xDanikileitor"
        src={src}
        allow="autoplay; fullscreen"
        allowFullScreen
      />
      {!big && (
        <button
          type="button"
          className="stream__close"
          onClick={() => setClosed(true)}
          aria-label="Cerrar el directo"
        >
          ×
        </button>
      )}
    </div>
  );
}
