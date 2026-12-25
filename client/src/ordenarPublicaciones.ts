import type { FilaPublicacionDetalle } from "./api";
import { estadoDeAviso, tituloDeAviso } from "./stockPublicaciones";

export const CAMPOS_PUBLICACION = [
  { id: "numero", etiqueta: "Número" },
  { id: "titulo", etiqueta: "Título" },
  { id: "estado", etiqueta: "Estado" },
  { id: "pack", etiqueta: "Pack venta" },
  { id: "precio", etiqueta: "Precio publicado" },
  { id: "stock", etiqueta: "Stock" },
  { id: "vendido", etiqueta: "Vendido" },
  { id: "recibido", etiqueta: "Total recibido" },
  { id: "ganancia", etiqueta: "Ganancia" },
  { id: "relacion", etiqueta: "Ganancia / costo" },
];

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
