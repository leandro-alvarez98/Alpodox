import type { FilaPublicacionDetalle, PublicacionTiendaDetalle } from "./api";
import { cantidad, moneda } from "./api";

export type PestanaPublicacion = "Alpodox" | "ALP" | "Tienda Nube";

export function stockDeAviso(fila: FilaPublicacionDetalle): string {
  if (!fila.numeroPublicacion) return "—";
  if (fila.stockAviso == null) return "Falta leer";
  return cantidad(fila.stockAviso);
}

export function vendidoDeAviso(fila: FilaPublicacionDetalle): string {
  if (!fila.numeroPublicacion) return "—";
  if (fila.packsVendidos == null) return "Falta leer";
  return cantidad(fila.packsVendidos);
}

export function vendidoDeTienda(tienda: PublicacionTiendaDetalle): string {
  if (tienda.packsVendidos == null) return "Falta leer";
  return cantidad(tienda.packsVendidos);
}

export function packDeAviso(fila: FilaPublicacionDetalle): string {
  if (!(fila.unidadesPorPaqueteVenta > 0)) return "—";
  return cantidad(fila.unidadesPorPaqueteVenta);
}

export function tituloDeAviso(fila: FilaPublicacionDetalle): string {
  if (!fila.numeroPublicacion) return "—";
  return fila.titulo.trim() || "Falta leer";
}

const ESTADO_AVISO: Record<string, string> = {
  active: "Activa",
  paused: "Pausada",
  closed: "Inactiva",
  inactive: "Inactiva",
  under_review: "En revisión",
  payment_required: "Pago pendiente",
  not_yet_active: "Todavía no activa",
};

export function estadoDeAviso(fila: FilaPublicacionDetalle): string {
  if (!fila.numeroPublicacion) return "—";
  const estado = fila.estadoLeido?.trim();
  if (!estado) return "Falta leer";
  return ESTADO_AVISO[estado] ?? estado;
}

/** El stock unificado solo suma avisos con este estado leído. */
export const ESTADO_STOCK_UNIFICADO = "active";

export function nombreEstadoAviso(estado: string): string {
  return ESTADO_AVISO[estado] ?? estado;
}

export function claseEstadoAviso(fila: FilaPublicacionDetalle): string | undefined {
  const estado = fila.estadoLeido?.trim();
  if (!fila.numeroPublicacion || !estado) return undefined;
  if (estado === ESTADO_STOCK_UNIFICADO) return "pastilla-positiva";
  if (estado === "paused") return "pastilla-dorado";
  if (estado === "closed" || estado === "inactive") return "pastilla-negativa";
  return "pastilla-neutra";
}

export function precioDeAviso(fila: FilaPublicacionDetalle): string {
  if (!fila.numeroPublicacion) return "—";
  if (fila.precioLeido == null) return "Falta leer";
  return moneda(fila.precioLeido);
}

export function recibidoDeAviso(fila: FilaPublicacionDetalle): string {
  if (!fila.numeroPublicacion) return "—";
  if (fila.recibidoLeido == null) return "Falta leer";
  return moneda(fila.recibidoLeido);
}

export const MENSAJE_FALTAN_UNIDADES = "faltan las unidades de venta para calcular";

export function totalVendidoUnificado(
  publicaciones: FilaPublicacionDetalle[],
  tienda: PublicacionTiendaDetalle | null,
  tiendaLista: boolean,
): string {
  if (!tiendaLista) return "Leyendo…";
  const faltaMercadoLibre = publicaciones.some((fila) => fila.numeroPublicacion && fila.packsVendidos == null);
  if (faltaMercadoLibre) return "Falta leer Mercado Libre";
  let suma = 0;
  for (const fila of publicaciones) {
    if (!fila.numeroPublicacion || fila.packsVendidos == null) continue;
    suma += fila.packsVendidos;
  }
  if (tienda) {
    if (tienda.packsVendidos == null) return "Falta leer Tienda Nube";
    suma += tienda.packsVendidos;
  }
  return cantidad(suma);
}

export function gananciaDeAviso(fila: FilaPublicacionDetalle): string {
  if (!fila.numeroPublicacion) return "—";
  if (!(fila.unidadesPorPaqueteVenta > 0)) return MENSAJE_FALTAN_UNIDADES;
  if (fila.recibidoLeido == null) return "Falta leer";
  return moneda(fila.ganancia);
}

export function relacionDeAviso(fila: FilaPublicacionDetalle): string {
  if (!fila.numeroPublicacion || !(fila.unidadesPorPaqueteVenta > 0) || fila.recibidoLeido == null) return "—";
  return cantidad(fila.relacion);
}

export function stockTotalUnificado(
  publicaciones: FilaPublicacionDetalle[],
  tienda: PublicacionTiendaDetalle | null,
  tiendaLista: boolean,
): string {
  if (!tiendaLista) return "Leyendo…";
  const faltaMercadoLibre = publicaciones.some((fila) => fila.numeroPublicacion && (fila.stockAviso == null || !fila.estadoLeido));
  if (faltaMercadoLibre) return "Falta leer Mercado Libre";
  let suma = 0;
  let hay = false;
  for (const fila of publicaciones) {
    if (fila.stockAviso == null || fila.estadoLeido !== ESTADO_STOCK_UNIFICADO) continue;
    suma += fila.stockAviso;
    hay = true;
  }
  if (tienda?.publicada && tienda.stock != null) {
    suma += tienda.stock;
    hay = true;
  }
  return hay ? cantidad(suma) : "—";
}
