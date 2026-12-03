import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Battles } from './pages/Battles';
import { Home } from './pages/Home';
import { Profile } from './pages/Profile';
import { Rankings } from './pages/Rankings';
import { Search } from './pages/Search';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="combates" element={<Battles />} />
        <Route path="rankings" element={<Rankings />} />
        <Route path="buscar" element={<Search />} />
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
