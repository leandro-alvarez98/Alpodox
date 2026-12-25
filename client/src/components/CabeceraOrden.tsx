import type { ReactNode } from "react";
import type { EstadoOrden } from "../ordenar";

export function CabeceraOrden({
  campo,
  orden,
  onOrden,
  className,
  children,
}: {
  campo: string;
  orden: EstadoOrden;
  onOrden: (campo: string) => void;
  className?: string;
  children: ReactNode;
}) {
  const activo = orden?.campo === campo;
  const ariaSort = !activo ? "none" : orden.dir === "asc" ? "ascending" : "descending";

  return (
    <th className={className} aria-sort={ariaSort}>
      <button type="button" className="th-orden" onClick={() => onOrden(campo)}>
        <span>{children}</span>
        <span className="th-orden-marca" aria-hidden="true">
          {activo ? (orden.dir === "asc" ? "▲" : "▼") : ""}
        </span>
      </button>
    </th>
  );
}
