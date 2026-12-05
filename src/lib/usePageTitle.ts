import { useEffect } from "react";

export const SITE_TITLE = "xDanikileitor · Randomlocke";

/** Pone el título de la pestaña: «Sección · xDanikileitor», o el del sitio si no hay sección. */
export function usePageTitle(section?: string) {
  useEffect(() => {
    document.title = section ? `${section} · xDanikileitor` : SITE_TITLE;
  }, [section]);
}
