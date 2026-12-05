import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Admin } from './pages/Admin';
import { Battles } from './pages/Battles';
import { Home } from './pages/Home';
import { Overlay } from './pages/Overlay';
import { Profile } from './pages/Profile';
import { Rankings } from './pages/Rankings';
import { Search } from './pages/Search';

export function App() {
  return (
    <Routes>
      <Route path="overlay" element={<Overlay />} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="combates" element={<Battles />} />
        <Route path="rankings" element={<Rankings />} />
        <Route path="buscar" element={<Search />} />
        <Route path="admin" element={<Admin />} />
        <Route path="usuario/:login" element={<Profile />} />
        <Route
          path="*"
          element={
            <>
              <h1>Página no encontrada</h1>
              <p className="empty">Esta dirección no existe. Vuelve al inicio desde el menú.</p>
            </>
          }
        />
      </Route>
    </Routes>
  );
}
