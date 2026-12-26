import type { FilaPublicacionDetalle } from "./api";
import { estadoDeAviso, tituloDeAviso } from "./stockPublicaciones";

export function valorOrdenPublicacion(fila: FilaPublicacionDetalle, campo: string): unknown {
  if (campo === "numero") return fila.numeroPublicacion;
  if (campo === "titulo") return tituloDeAviso(fila);
  if (campo === "estado") return estadoDeAviso(fila);
  if (campo === "pack") return fila.unidadesPorPaqueteVenta > 0 ? fila.unidadesPorPaqueteVenta : null;
  if (campo === "precio") return fila.numeroPublicacion ? fila.precioLeido : null;
  if (campo === "stock") return fila.numeroPublicacion ? fila.stockAviso : null;
  if (campo === "vendido") return fila.numeroPublicacion ? fila.packsVendidos : null;
  if (campo === "recibido") return fila.numeroPublicacion ? fila.recibidoLeido : null;
  if (campo === "ganancia") {
    if (!fila.numeroPublicacion || !(fila.unidadesPorPaqueteVenta > 0) || fila.recibidoLeido == null) return null;
    return fila.ganancia;
  }
  if (campo === "relacion") {
    if (!fila.numeroPublicacion || !(fila.unidadesPorPaqueteVenta > 0) || fila.recibidoLeido == null) return null;
    return fila.relacion;
  }
  return null;
}
