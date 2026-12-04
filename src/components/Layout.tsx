import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { StreamPlayer, StreamProvider } from '../lib/stream';
import { applyTheme, currentTheme, type Theme } from '../lib/theme';

const NAV = [
  { to: '/', label: 'Inicio', end: true },
  { to: '/combates', label: 'Combates', end: false },
  { to: '/rankings', label: 'Rankings', end: false },
  { to: '/buscar', label: 'Buscar', end: false },
] as const;

function ThemeButton() {
  const [theme, setTheme] = useState<Theme>(currentTheme);
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button"
      className="theme-button"
      onClick={() => {
        applyTheme(next);
        setTheme(next);
      }}
    >
      {next === 'light' ? 'Modo claro' : 'Modo noche'}
    </button>
  );
}

export function Layout() {
  return (
    <StreamProvider>
      <a className="skip" href="#contenido">
        Saltar al contenido
      </a>
      <header className="site-header">
        <NavLink to="/" className="brand">
          xDanikileitor
        </NavLink>
        <nav aria-label="Principal">
          <ul className="nav">
            {NAV.map((n) => (
              <li key={n.to}>
                <NavLink to={n.to} end={n.end} className="nav__link">
                  {n.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <ThemeButton />
      </header>

      <main id="contenido" className="page">
        <Outlet />
      </main>

      <StreamPlayer />

      <footer className="site-footer">
        <p>
          Proyecto de fans de xDanikileitor. Datos y sprites de PokéAPI. No está afiliado a Nintendo, Game Freak ni
          Twitch.
        </p>
      </footer>
    </StreamProvider>
  );
}
