import type { CuentaMl, FilaPublicacionDetalle, PublicacionTiendaDetalle } from "./api";
import { estadoDeAviso, tituloDeAviso, vendidoDeTienda } from "./stockPublicaciones";

export type FilaPublicacionAgrupada = {
  id: string;
  cuenta: CuentaMl | "Tienda Nube";
  ml: FilaPublicacionDetalle | null;
  tienda: PublicacionTiendaDetalle | null;
};

const ORDEN_CANAL: Record<FilaPublicacionAgrupada["cuenta"], number> = {
  Alpodox: 0,
  ALP: 1,
  "Tienda Nube": 2,
};

function cuentaDe(fila: FilaPublicacionDetalle): CuentaMl {
  return fila.cuenta === "ALP" ? "ALP" : "Alpodox";
}

function rangoEstado(fila: FilaPublicacionAgrupada): number {
  if (fila.tienda) return fila.tienda.publicada ? 0 : 2;
  const estado = fila.ml?.estadoLeido?.trim();
  if (estado === "active") return 0;
  if (estado === "paused") return 1;
  return 2;
}

function tituloAgrupado(fila: FilaPublicacionAgrupada): string {
  if (fila.tienda) return fila.tienda.titulo.trim() || "—";
  return fila.ml ? tituloDeAviso(fila.ml) : "—";
}

export function juntarPublicacionesDetalle(
  publicaciones: FilaPublicacionDetalle[],
  tienda: PublicacionTiendaDetalle | null,
  tiendaLista: boolean,
): FilaPublicacionAgrupada[] {
  const filas: FilaPublicacionAgrupada[] = publicaciones.map((fila) => ({
    id: fila.id,
    cuenta: cuentaDe(fila),
    ml: fila,
    tienda: null,
  }));
  if (tiendaLista && tienda?.publicada) {
    filas.push({
      id: `tienda-${tienda.productId}`,
      cuenta: "Tienda Nube",
      ml: null,
      tienda,
    });
  }
  return filas;
}

export function ordenarPublicacionesComoStock(filas: FilaPublicacionAgrupada[]): FilaPublicacionAgrupada[] {
  return [...filas].sort((a, b) => {
    const porEstado = rangoEstado(a) - rangoEstado(b);
    if (porEstado !== 0) return porEstado;
    const porCanal = ORDEN_CANAL[a.cuenta] - ORDEN_CANAL[b.cuenta];
    if (porCanal !== 0) return porCanal;
    return tituloAgrupado(a).localeCompare(tituloAgrupado(b), "es");
  });
}

export function valorOrdenPublicacionAgrupada(fila: FilaPublicacionAgrupada, campo: string): unknown {
  if (campo === "cuenta") return fila.cuenta;
  if (fila.tienda) {
    if (campo === "numero") return null;
    if (campo === "titulo") return fila.tienda.titulo.trim() || null;
    if (campo === "estado") return fila.tienda.publicada ? "Publicada" : "No publicada";
    if (campo === "pack") return fila.tienda.pack > 0 ? fila.tienda.pack : null;
    if (campo === "precio") return fila.tienda.precio;
    if (campo === "stock") return fila.tienda.stock;
    if (campo === "vendido") return fila.tienda.packsVendidos;
    return null;
  }
  const ml = fila.ml;
  if (!ml) return null;
  if (campo === "numero") return ml.numeroPublicacion;
  if (campo === "titulo") return tituloDeAviso(ml);
  if (campo === "estado") return estadoDeAviso(ml);
  if (campo === "pack") return ml.unidadesPorPaqueteVenta > 0 ? ml.unidadesPorPaqueteVenta : null;
  if (campo === "precio") return ml.numeroPublicacion ? ml.precioLeido : null;
  if (campo === "stock") return ml.numeroPublicacion ? ml.stockAviso : null;
  if (campo === "vendido") return ml.numeroPublicacion ? ml.packsVendidos : null;
  if (campo === "recibido") return ml.numeroPublicacion ? ml.recibidoLeido : null;
  if (campo === "ganancia") {
    if (!ml.numeroPublicacion || !(ml.unidadesPorPaqueteVenta > 0) || ml.recibidoLeido == null) return null;
    return ml.ganancia;
  }
  if (campo === "relacion") {
    if (!ml.numeroPublicacion || !(ml.unidadesPorPaqueteVenta > 0) || ml.recibidoLeido == null) return null;
    return ml.relacion;
  }
  return null;
}

export function estadoTiendaAgrupada(tienda: PublicacionTiendaDetalle): string {
  return tienda.publicada ? "Publicada" : "No publicada";
}

export function vendidoTiendaAgrupada(tienda: PublicacionTiendaDetalle): string {
  return vendidoDeTienda(tienda);
}
