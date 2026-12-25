import { ordenarFilas, type EstadoOrden } from "./ordenar.js";

type FilaOrdenDashboard = {
  nombre: string;
  proveedor: string;
  titulo: string;
  costoPorUnidad: number;
  costoPaqueteVenta: number;
  ganancia: number;
  relacion: number;
  faltaLeerAviso?: boolean;
  faltaPack?: boolean;
};

export const CAMPOS_ORDEN_DASHBOARD = [
  "nombre",
  "proveedor",
  "titulo",
  "costoPorUnidad",
  "costoPaqueteVenta",
  "ganancia",
  "relacion",
] as const;

export type CampoOrdenDashboard = (typeof CAMPOS_ORDEN_DASHBOARD)[number];

export const CAMPOS_ORDEN_DASHBOARD_AVISO = new Set<string>(["titulo", "ganancia", "relacion"]);

export function esCampoOrdenDashboard(campo: string): campo is CampoOrdenDashboard {
  return (CAMPOS_ORDEN_DASHBOARD as readonly string[]).includes(campo);
}

export function valorOrdenDashboard(fila: FilaOrdenDashboard, campo: string): unknown {
  if (campo === "nombre") return fila.nombre;
  if (campo === "proveedor") return fila.proveedor || "Sin asignar";
  if (campo === "titulo") {
    if (!fila.titulo || fila.titulo === "—" || fila.faltaLeerAviso || fila.titulo === "Falta leer") return null;
    return fila.titulo;
  }
  if (campo === "costoPorUnidad") return fila.costoPorUnidad;
  if (campo === "costoPaqueteVenta") return fila.costoPaqueteVenta;
  if (campo === "ganancia") {
    if (fila.titulo === "—" || fila.faltaLeerAviso || fila.faltaPack) return null;
    return fila.ganancia;
  }
  if (campo === "relacion") {
    if (fila.titulo === "—" || fila.faltaLeerAviso || fila.faltaPack) return null;
    return fila.relacion;
  }
  return null;
}

export function ordenarFilasDashboard<T extends FilaOrdenDashboard>(filas: T[], orden: EstadoOrden): T[] {
  if (!orden || !esCampoOrdenDashboard(orden.campo)) return filas;
  return ordenarFilas(filas, orden, valorOrdenDashboard);
}
