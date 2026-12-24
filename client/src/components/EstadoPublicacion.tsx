import type { FilaPublicacionDetalle } from "../api";
import { claseEstadoAviso, estadoDeAviso } from "../stockPublicaciones";

export function EstadoPublicacion({ fila }: { fila: FilaPublicacionDetalle }) {
  const texto = estadoDeAviso(fila);
  const clase = claseEstadoAviso(fila);
  if (!clase) return texto;
  return <span className={clase}>{texto}</span>;
}
