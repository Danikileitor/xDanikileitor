import { Link } from "react-router-dom";
import { usePageTitle } from "../lib/usePageTitle";

export function NotFound() {
  usePageTitle("Página no encontrada");
  return (
    <div className="notfound">
      <p className="notfound__code" aria-hidden="false">
        404
      </p>
      <h1>Página no encontrada</h1>
      <p className="empty">
        Esta dirección no existe. Puede que el enlace esté mal escrito o que la
        página ya no esté.
      </p>
      <Link className="button button--primary" to="/">
        Volver al inicio
      </Link>
    </div>
  );
}
