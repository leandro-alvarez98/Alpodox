import type { FilaDashboard } from "../client/src/api.ts";
import { filtrarFilasDashboard, hayFiltrosDashboardActivos } from "../client/src/filtrarDashboard.ts";

function fila(partial: Partial<FilaDashboard> & Pick<FilaDashboard, "productoId" | "nombre">): FilaDashboard {
  return {
    detalle: "",
    proveedor: "Sin asignar",
    imagen: null,
    numerosPublicacion: "—",
    titulo: "—",
    costoPorUnidad: 0,
    costoPaqueteVenta: 0,
    ganancia: 0,
    relacion: 0,
    ...partial,
  };
}

const muestras: FilaDashboard[] = [
  fila({
    productoId: "1",
    nombre: "DEDALES DE SILICONA",
    detalle: "Pack x10",
    proveedor: "Mercado Libre, Otro",
    numerosPublicacion: "1871743749, 2318587377",
  }),
  fila({
    productoId: "2",
    nombre: "DISCO 120",
    detalle: "Grano 120",
    proveedor: "Fabricación",
    numerosPublicacion: "999",
  }),
  fila({
    productoId: "3",
    nombre: "SIN NUMERO",
    detalle: "Test",
    proveedor: "Solo",
    numerosPublicacion: "—",
  }),
];

function ok(condicion: boolean, mensaje: string): void {
  if (!condicion) {
    console.error("FALLO:", mensaje);
    process.exit(1);
  }
}

const todas = filtrarFilasDashboard(muestras, { nombre: "", numero: "", proveedor: "" });
ok(todas.length === 3, "sin filtros devuelve todas las filas");

const porNombre = filtrarFilasDashboard(muestras, { nombre: "disco", numero: "", proveedor: "" });
ok(porNombre.length === 1 && porNombre[0].productoId === "2", "nombre parcial en nombre");

const porDetalle = filtrarFilasDashboard(muestras, { nombre: "grano", numero: "", proveedor: "" });
ok(porDetalle.length === 1 && porDetalle[0].productoId === "2", "nombre parcial en detalle");

const porNumero = filtrarFilasDashboard(muestras, { nombre: "", numero: "2318587377", proveedor: "" });
ok(porNumero.length === 1 && porNumero[0].productoId === "1", "número parcial en numerosPublicacion");

const porProveedor = filtrarFilasDashboard(muestras, { nombre: "", numero: "", proveedor: "Otro" });
ok(porProveedor.length === 1 && porProveedor[0].productoId === "1", "proveedor en lista separada por comas");

const combinado = filtrarFilasDashboard(muestras, { nombre: "dedales", numero: "1871", proveedor: "Mercado Libre" });
ok(combinado.length === 1 && combinado[0].productoId === "1", "combinación AND de filtros");

const ninguna = filtrarFilasDashboard(muestras, { nombre: "inexistente", numero: "", proveedor: "" });
ok(ninguna.length === 0, "ninguna coincidencia devuelve array vacío");

const soloPrefijo = filtrarFilasDashboard(muestras, { nombre: "", numero: "MLA", proveedor: "" });
ok(soloPrefijo.length === 3, "buscar solo MLA no filtra por número");

const conPrefijo = filtrarFilasDashboard(muestras, { nombre: "", numero: "MLA999", proveedor: "" });
ok(conPrefijo.length === 1 && conPrefijo[0].productoId === "2", "filtro MLA999 encuentra 999");

ok(!hayFiltrosDashboardActivos({ nombre: "", numero: "", proveedor: "" }), "hayFiltros inactivo");
ok(hayFiltrosDashboardActivos({ nombre: "x", numero: "", proveedor: "" }), "hayFiltros activo por nombre");

console.log("OK: todas las pruebas de filtrarFilasDashboard pasaron.");