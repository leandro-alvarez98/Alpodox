import type { FilaPublicacionDetalle, PublicacionTiendaDetalle } from "./api";
import { cantidad } from "./api";

export type PestanaPublicacion = "Alpodox" | "ALP" | "Tienda Nube";

export function stockDeAviso(fila: FilaPublicacionDetalle): string {
  if (!fila.numeroPublicacion) return "—";
  if (fila.stockAviso == null) return "Falta conectar";
  return cantidad(fila.stockAviso);
}

export function stockTotalUnificado(
  publicaciones: FilaPublicacionDetalle[],
  tienda: PublicacionTiendaDetalle | null,
  tiendaLista: boolean,
): string {
  if (!tiendaLista) return "Leyendo…";
  const faltaMercadoLibre = publicaciones.some((fila) => fila.numeroPublicacion && fila.stockAviso == null);
  if (faltaMercadoLibre) return "Falta leer Mercado Libre";
  let suma = 0;
  let hay = false;
  for (const fila of publicaciones) {
    if (fila.stockAviso == null) continue;
    suma += fila.stockAviso;
    hay = true;
  }
  if (tienda?.stock != null) {
    suma += tienda.stock;
    hay = true;
  }
  return hay ? cantidad(suma) : "—";
}
