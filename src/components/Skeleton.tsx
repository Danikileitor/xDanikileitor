/** Filas de relleno mientras carga; el texto va solo para lectores de pantalla. */
export function Skeleton({
  rows = 5,
  label,
}: {
  rows?: number;
  label: string;
}) {
  return (
    <div className="skeleton" role="status">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton__row" aria-hidden="true" />
      ))}
    </div>
  );
}
