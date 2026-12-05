import { useEffect, useState } from "react";

export type Theme = "dark" | "light";

const STORAGE_KEY = "theme";
export const THEME_COLORS: Record<Theme, string> = {
  dark: "#08142e",
  light: "#e7f0ff",
};

function isTheme(value: unknown): value is Theme {
  return value === "dark" || value === "light";
}

/** Tema guardado en este navegador. La web es de noche por defecto, también si el almacenamiento falla. */
export function getStoredTheme(): Theme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isTheme(stored) ? stored : "dark";
  } catch {
    return "dark";
  }
}

/** Tema que se está mostrando ahora mismo. */
export function currentTheme(): Theme {
  const applied = document.documentElement.dataset.theme;
  return isTheme(applied) ? applied : getStoredTheme();
}

/** Aplica el tema a la página y lo recuerda. Si el navegador bloquea el almacenamiento, el cambio vale solo para esta visita. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", THEME_COLORS[theme]);
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // sin almacenamiento: el tema no se recuerda
  }
}

/** Tema actual como estado de React: se actualiza cuando cambia `data-theme` en la página. */
export function useTheme(): Theme {
  const [theme, setTheme] = useState<Theme>(currentTheme);
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(currentTheme()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);
  return theme;
}
