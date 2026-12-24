import type { FilaPublicacionDetalle } from "../api";
import { tituloDeAviso } from "../stockPublicaciones";

export function TituloPublicacion({ fila }: { fila: FilaPublicacionDetalle }) {
  const titulo = tituloDeAviso(fila);
  const href = fila.permalinkLeido?.trim();
  if (!href) return titulo;
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {titulo}
    </a>
  );
}
