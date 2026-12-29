import path from "node:path";
import { costoBase, costoTotal, costoUnitarioPromedio, ganancia, relacionGanancia, totalInvertido, unidadesDeCompra } from "./calculos.js";
import { BUCKET_FACTURAS, BUCKET_IMAGENES, sql, storage } from "./conexion.js";
import type { BloqueProveedor, Compra, CompraInput, ConceptoFabricacion, ContactoProveedor, CostoFabricacion, CostoFabricacionInput, CuentaMl, DetalleFabricacion, DetalleProducto, Devolucion, DevolucionConsulta, Estadisticas, FacturaAdjunta, FilaCompraProveedor, FilaDashboard, FilaEstadistica, FilaPublicacionDetalle, Ganancia, GananciaInput, Gasto, GastoFabricacion, GastoInput, InsumoCompraInput, ModoConceptoFabricacion, NuevoProducto, NuevoProductoFabricacion, OrigenProducto, Presentacion, Producto, ProductoParaCompra, Proveedor, ProveedorResumen, Publicacion, PublicacionInput, ResumenDashboard, VistaProveedor } from "./types.js";

const PROVEEDOR_SIN_ASIGNAR = "Sin asignar";
const ETIQUETA_FABRICACION_PROPIA = "Fabricación propia";

type FilaProducto = Pick<Producto, "id" | "nombre" | "detalle" | "imagen" | "origen">;

function normalizarOrigen(valor: unknown): OrigenProducto {
  const texto = String(valor ?? "").trim();
  if (texto === "fabricacion") return texto;
  return "compra";
}

function normalizarNumeroPublicacion(valor: string): string {
  return valor.trim().replace(/^#/, "").replace(/^mla/i, "");
}

export function normalizarCuenta(valor: unknown): CuentaMl {
  const texto = String(valor ?? "").trim().toUpperCase();
  if (texto === "ALP") return "ALP";
  return "Alpodox";
}

function proveedorNormalizado(valor: unknown): string {
  const texto = String(valor ?? "").trim();
  return texto || PROVEEDOR_SIN_ASIGNAR;
}

async function presentacionPorId(id: string): Promise<Presentacion | undefined> {
  const [fila] = await sql<Presentacion[]>`SELECT id, nombre, cantidad_discos FROM presentaciones WHERE id = ${id}`;
  return fila;
}

export async function listarPresentaciones(): Promise<Presentacion[]> {
  return [...(await sql<Presentacion[]>`
    SELECT id, nombre, cantidad_discos FROM presentaciones ORDER BY cantidad_discos DESC, nombre COLLATE "C"`)];
}

async function costosDePresentacion(presentacionId: string): Promise<CostoFabricacion[]> {
  return [...(await sql<CostoFabricacion[]>`
    SELECT id, presentacion_id, concepto, costo FROM costos_fabricacion WHERE presentacion_id = ${presentacionId} ORDER BY orden`)];
}

type LineaInsumo = {
  productoId: string;
  nombre: string;
  presentacionId: string | null;
  reparto: "unidad" | "prorrateo";
  baseEnvase: boolean;
  unidades: number;
  total: number;
};

async function listarLineasInsumo(): Promise<LineaInsumo[]> {
  const filas = await sql<LineaInsumo[]>`
    SELECT g.concepto AS producto_id, g.concepto AS nombre, g.presentacion_id, g.reparto, g.base_envase,
           g.cantidad AS unidades, g.costo_total AS total
    FROM gastos_fabricacion g
    WHERE g.producto_id IS NULL`;
  return filas.map((fila) => ({
    productoId: fila.nombre,
    nombre: fila.nombre,
    presentacionId: fila.presentacionId,
    reparto: fila.reparto === "prorrateo" ? "prorrateo" : "unidad",
    baseEnvase: Boolean(fila.baseEnvase),
    unidades: Number(fila.unidades),
    total: Number(fila.total),
  }));
}

async function gastosFabricacionDe(presentacionId: string, lineas: LineaInsumo[]): Promise<GastoFabricacion[]> {
  const filas = await sql<(GastoFabricacion & { facturaPath: string | null })[]>`
    SELECT g.id, g.fecha, COALESCE(v.nombre, '') AS proveedor, g.concepto_id, g.concepto, g.cantidad, g.costo_total,
           g.presentacion_id, pr.nombre AS presentacion_nombre, g.reparto, g.base_envase, g.factura_path
    FROM gastos_fabricacion g
    LEFT JOIN proveedores v ON v.id = g.proveedor_id
    LEFT JOIN presentaciones pr ON pr.id = g.presentacion_id
    WHERE g.producto_id IS NULL
      AND (g.presentacion_id = ${presentacionId} OR g.presentacion_id IS NULL)
    ORDER BY g.fecha DESC, g.orden DESC`;
  const potesGlobales = lineas.filter((linea) => linea.baseEnvase).reduce((suma, linea) => suma + linea.unidades, 0);
  const potesAqui = lineas
    .filter((linea) => linea.baseEnvase && linea.presentacionId === presentacionId)
    .reduce((suma, linea) => suma + linea.unidades, 0);
  return filas.map((fila) => {
    const cantidad = Number(fila.cantidad);
    const costoTotal = Number(fila.costoTotal);
    const divisor = fila.reparto === "prorrateo" ? (fila.presentacionId ? potesAqui : potesGlobales) : cantidad;
    return {
      ...fila,
      cantidad,
      costoTotal,
      baseEnvase: Boolean(fila.baseEnvase),
      reparto: fila.reparto === "prorrateo" ? "prorrateo" : "unidad",
      costoPorUnidad: divisor > 0 ? costoTotal / divisor : 0,
      tieneFactura: Boolean(fila.facturaPath),
      nombreFactura: fila.facturaPath ? path.basename(fila.facturaPath).replace(/^[0-9a-f-]{36}-/i, "") : null,
    };
  });
}

/** Costo por pote que sale de los gastos de fabricación de esa presentación. */
export function costosInsumoDe(lineas: LineaInsumo[], presentacionId: string): CostoFabricacion[] {
  const resultado: CostoFabricacion[] = [];
  const porUnidad = new Map<string, { nombre: string; unidades: number; total: number }>();
  for (const linea of lineas) {
    if (linea.reparto !== "unidad" || linea.presentacionId !== presentacionId) continue;
    const grupo = porUnidad.get(linea.productoId) ?? { nombre: linea.nombre, unidades: 0, total: 0 };
    grupo.unidades += linea.unidades;
    grupo.total += linea.total;
    porUnidad.set(linea.productoId, grupo);
  }
  for (const [productoId, grupo] of porUnidad) {
    if (grupo.unidades <= 0) continue;
    resultado.push({
      id: `gasto-${productoId}`,
      presentacionId,
      concepto: grupo.nombre,
      costo: grupo.total / grupo.unidades,
      calculado: true,
    });
  }

  const potesGlobales = lineas.filter((linea) => linea.baseEnvase).reduce((suma, linea) => suma + linea.unidades, 0);
  const potesAqui = lineas
    .filter((linea) => linea.baseEnvase && linea.presentacionId === presentacionId)
    .reduce((suma, linea) => suma + linea.unidades, 0);
  const prorrateo = new Map<string, { nombre: string; total: number; global: boolean }>();
  for (const linea of lineas) {
    if (linea.reparto !== "prorrateo") continue;
    if (linea.presentacionId !== null && linea.presentacionId !== presentacionId) continue;
    const grupo = prorrateo.get(linea.productoId) ?? { nombre: linea.nombre, total: 0, global: false };
    grupo.total += linea.total;
    if (linea.presentacionId === null) grupo.global = true;
    prorrateo.set(linea.productoId, grupo);
  }
  for (const [productoId, grupo] of prorrateo) {
    const divisor = grupo.global ? potesGlobales : potesAqui;
    if (divisor <= 0) continue;
    if (grupo.global && potesAqui <= 0) continue;
    resultado.push({
      id: `gasto-${productoId}`,
      presentacionId,
      concepto: grupo.nombre,
      costo: grupo.total / divisor,
      calculado: true,
    });
  }
  return resultado;
}

function costosDeGastosProducto(gastos: { concepto: string; cantidad: number; costoTotal: number }[]): CostoFabricacion[] {
  const porConcepto = new Map<string, { nombre: string; unidades: number; total: number }>();
  for (const gasto of gastos) {
    const clave = gasto.concepto.trim().toLocaleLowerCase("es");
    const grupo = porConcepto.get(clave) ?? { nombre: gasto.concepto, unidades: 0, total: 0 };
    grupo.unidades += gasto.cantidad;
    grupo.total += gasto.costoTotal;
    porConcepto.set(clave, grupo);
  }
  const resultado: CostoFabricacion[] = [];
  for (const [clave, grupo] of porConcepto) {
    if (grupo.unidades <= 0) continue;
    resultado.push({
      id: `gasto-${clave}`,
      presentacionId: "",
      concepto: grupo.nombre,
      costo: grupo.total / grupo.unidades,
      calculado: true,
    });
  }
  return resultado;
}

async function gastosFabricacionDeProducto(productoId: string): Promise<GastoFabricacion[]> {
  const filas = await sql<(GastoFabricacion & { facturaPath: string | null })[]>`
    SELECT g.id, g.fecha, COALESCE(v.nombre, '') AS proveedor, COALESCE(g.concepto_id, '') AS concepto_id, g.concepto, g.cantidad, g.costo_total,
           g.presentacion_id, pr.nombre AS presentacion_nombre, g.reparto, g.base_envase, g.factura_path
    FROM gastos_fabricacion g
    LEFT JOIN proveedores v ON v.id = g.proveedor_id
    LEFT JOIN presentaciones pr ON pr.id = g.presentacion_id
    WHERE g.producto_id = ${productoId}
    ORDER BY g.fecha DESC, g.orden DESC`;
  return filas.map((fila) => {
    const cantidad = Number(fila.cantidad);
    const costoTotal = Number(fila.costoTotal);
    return {
      ...fila,
      cantidad,
      costoTotal,
      baseEnvase: Boolean(fila.baseEnvase),
      reparto: fila.reparto === "prorrateo" ? "prorrateo" : "unidad",
      costoPorUnidad: cantidad > 0 ? costoTotal / cantidad : 0,
      tieneFactura: Boolean(fila.facturaPath),
      nombreFactura: fila.facturaPath ? path.basename(fila.facturaPath).replace(/^[0-9a-f-]{36}-/i, "") : null,
    };
  });
}

/** Costo por disco de cada producto de fabricación: total del envase dividido por la cantidad de discos. */
async function costoPorUnidadFabricacion(): Promise<Map<string, number>> {
  const [filas, manuales, lineas, propios] = await Promise.all([
    sql<{ productoId: string; presentacionId: string; cantidadDiscos: number }[]>`
      SELECT d.producto_id, pr.id AS presentacion_id, pr.cantidad_discos
      FROM discos d JOIN presentaciones pr ON pr.id = d.presentacion_id`,
    sql<{ presentacionId: string; total: number }[]>`
      SELECT presentacion_id, COALESCE(SUM(costo), 0) AS total FROM costos_fabricacion GROUP BY presentacion_id`,
    listarLineasInsumo(),
    sql<{ productoId: string; concepto: string; cantidad: number; costoTotal: number }[]>`
      SELECT producto_id, concepto, cantidad, costo_total
      FROM gastos_fabricacion
      WHERE producto_id IS NOT NULL`,
  ]);
  const manualPorEnvase = new Map(manuales.map((fila) => [fila.presentacionId, Number(fila.total)]));
  const mapa = new Map(filas.map((fila) => {
    const insumos = costosInsumoDe(lineas, fila.presentacionId).reduce((suma, item) => suma + item.costo, 0);
    const total = (manualPorEnvase.get(fila.presentacionId) ?? 0) + insumos;
    return [fila.productoId, fila.cantidadDiscos > 0 ? total / fila.cantidadDiscos : 0] as const;
  }));
  const porProducto = new Map<string, { concepto: string; cantidad: number; costoTotal: number }[]>();
  for (const fila of propios) {
    const lista = porProducto.get(fila.productoId) ?? [];
    lista.push({ concepto: fila.concepto, cantidad: Number(fila.cantidad), costoTotal: Number(fila.costoTotal) });
    porProducto.set(fila.productoId, lista);
  }
  for (const [productoId, gastos] of porProducto) {
    mapa.set(productoId, costosDeGastosProducto(gastos).reduce((suma, item) => suma + item.costo, 0));
  }
  return mapa;
}

export async function costosUnitariosPorProducto(): Promise<Map<string, { nombre: string; origen: OrigenProducto; costoPorUnidad: number }>> {
  const [listaProductos, listaCompras, costoFabricacion] = await Promise.all([
    sql<FilaProducto[]>`SELECT id, nombre, detalle, imagen, origen FROM productos WHERE NOT eliminado`,
    listarCompras(),
    costoPorUnidadFabricacion(),
  ]);
  const mapa = new Map<string, { nombre: string; origen: OrigenProducto; costoPorUnidad: number }>();
  for (const producto of listaProductos) {
    const origen = normalizarOrigen(producto.origen);
    const comprasProducto = listaCompras.filter((compra) => compra.productoId === producto.id);
    const costoPorUnidad =
      origen === "fabricacion" ? (costoFabricacion.get(producto.id) ?? 0) : costoUnitarioPromedio(comprasProducto);
    mapa.set(producto.id, { nombre: producto.nombre, origen, costoPorUnidad });
  }
  return mapa;
}

export async function origenDeProducto(productoId: string): Promise<OrigenProducto> {
  const [fila] = await sql<{ origen: string }[]>`SELECT origen FROM productos WHERE id = ${productoId}`;
  if (!fila) return "compra";
  return normalizarOrigen(fila.origen);
}

async function proveedorPorNombre(nombre: string): Promise<Proveedor | undefined> {
  const [fila] = await sql<Proveedor[]>`
    SELECT id, nombre, eliminado FROM proveedores WHERE lower(nombre) = lower(${nombre.trim()})`;
  return fila;
}

export async function resolverProveedorIdParaCompra(nombre: string): Promise<string> {
  const texto = nombre.trim();
  if (!texto || texto.toLowerCase() === PROVEEDOR_SIN_ASIGNAR.toLowerCase()) {
    throw new Error("Elegí un proveedor.");
  }
  const registro = await proveedorPorNombre(texto);
  if (!registro) throw new Error(`El proveedor "${texto}" no está en el catálogo.`);
  return registro.id;
}

async function listarCompras(filtro: { productoId?: string; proveedorId?: string } = {}): Promise<Compra[]> {
  const where = filtro.productoId
    ? sql`WHERE c.producto_id = ${filtro.productoId}`
    : filtro.proveedorId
      ? sql`WHERE c.proveedor_id = ${filtro.proveedorId}`
      : sql``;
  return [...(await sql<Compra[]>`
    SELECT c.id, c.producto_id, c.fecha, p.nombre AS proveedor, c.unidades_por_paquete, c.cantidad_paquetes, c.costo_por_paquete
    FROM compras c
    JOIN proveedores p ON p.id = c.proveedor_id
    ${where}
    ORDER BY c.fecha DESC, c.orden DESC`)];
}

type AjusteDia = { costo: number; descuento: number; facturaPath: string | null; carritoPath: string | null };

async function ajustesPorProveedor(proveedorId: string): Promise<Map<string, AjusteDia>> {
  const filas = await sql<{ fecha: string; costo: number; descuento: number; facturaPath: string | null; carritoPath: string | null }[]>`
    SELECT fecha, costo, descuento, factura_path, carrito_path FROM envios_compra WHERE proveedor_id = ${proveedorId}`;
  return new Map(filas.map((fila) => [fila.fecha, { costo: Number(fila.costo), descuento: Number(fila.descuento), facturaPath: fila.facturaPath, carritoPath: fila.carritoPath }]));
}

function totalAjustesEnFechas(ajustes: Map<string, AjusteDia>, fechas: Iterable<string>): number {
  let suma = 0;
  for (const fecha of fechas) {
    const ajuste = ajustes.get(fecha);
    if (ajuste) suma += ajuste.costo - ajuste.descuento;
  }
  return suma;
}

export async function guardarEnvioCompra(
  nombreProveedor: string,
  fecha: string,
  costo: number,
  descuento: number,
): Promise<void> {
  const registro = await proveedorPorNombre(nombreProveedor);
  if (!registro) throw new Error("No se encontró el proveedor.");
  if (!Number.isFinite(costo) || costo < 0) throw new Error("El envío tiene que ser un número mayor o igual a 0.");
  if (!Number.isFinite(descuento) || descuento < 0) throw new Error("El descuento tiene que ser un número mayor o igual a 0.");
  if (!(await hayMovimientoDia(registro.id, fecha))) throw new Error("Esa fecha no tiene compras de este proveedor.");
  if (costo === 0 && descuento === 0) {
    const [fila] = await sql<{ facturaPath: string | null }[]>`
      SELECT factura_path FROM envios_compra WHERE proveedor_id = ${registro.id} AND fecha = ${fecha}`;
    if (!fila?.facturaPath) {
      await sql`DELETE FROM envios_compra WHERE proveedor_id = ${registro.id} AND fecha = ${fecha}`;
    } else {
      await sql`UPDATE envios_compra SET costo = 0, descuento = 0 WHERE proveedor_id = ${registro.id} AND fecha = ${fecha}`;
    }
    await reflejarGastoDelDia(registro.id, fecha);
    return;
  }
  await sql`
    INSERT INTO envios_compra (id, proveedor_id, fecha, costo, descuento)
    VALUES (${crypto.randomUUID()}, ${registro.id}, ${fecha}, ${costo}, ${descuento})
    ON CONFLICT (proveedor_id, fecha) DO UPDATE SET costo = excluded.costo, descuento = excluded.descuento`;
  await reflejarGastoDelDia(registro.id, fecha);
}

export async function listarProveedoresResumen(): Promise<ProveedorResumen[]> {
  const [catalogo, todas, ajustes] = await Promise.all([
    sql<Proveedor[]>`
      SELECT id, nombre, mail, telefono, whatsapp, monto_minimo, acepta_tarjeta, tiempo_envio, zona FROM proveedores
      WHERE NOT eliminado AND lower(nombre) <> lower(${PROVEEDOR_SIN_ASIGNAR})
      ORDER BY lower(nombre) COLLATE "C"`,
    sql<{ proveedorId: string; fecha: string; cantidadPaquetes: number; costoPorPaquete: number }[]>`
      SELECT proveedor_id, fecha, cantidad_paquetes, costo_por_paquete FROM compras
      UNION ALL
      SELECT proveedor_id, fecha, 1, costo_total FROM gastos_fabricacion`,
    sql<{ proveedorId: string; fecha: string; costo: number; descuento: number }[]>`
      SELECT proveedor_id, fecha, costo, descuento FROM envios_compra`,
  ]);
  return catalogo.map((proveedor) => {
    const comprasProveedor = todas.filter((compra) => compra.proveedorId === proveedor.id);
    const fechas = new Set(comprasProveedor.map((compra) => compra.fecha));
    const ajustesProveedor = new Map(
      ajustes
        .filter((ajuste) => ajuste.proveedorId === proveedor.id)
        .map((ajuste) => [ajuste.fecha, { costo: Number(ajuste.costo), descuento: Number(ajuste.descuento), facturaPath: null }]),
    );
    return {
      id: proveedor.id,
      nombre: proveedor.nombre,
      mail: proveedor.mail ?? null,
      telefono: proveedor.telefono ?? null,
      whatsapp: proveedor.whatsapp ?? null,
      montoMinimo: proveedor.montoMinimo ?? null,
      aceptaTarjeta: proveedor.aceptaTarjeta ?? null,
      tiempoEnvio: proveedor.tiempoEnvio ?? null,
      zona: proveedor.zona ?? null,
      cantidadCompras: fechas.size,
      totalInvertido: totalInvertido(comprasProveedor) + totalAjustesEnFechas(ajustesProveedor, fechas),
    };
  });
}

export async function crearProveedor(nombre: string): Promise<Proveedor> {
  const texto = nombre.trim();
  if (!texto) throw new Error("Escribí el nombre del proveedor.");
  if (texto.toLowerCase() === PROVEEDOR_SIN_ASIGNAR.toLowerCase()) {
    throw new Error(`"${PROVEEDOR_SIN_ASIGNAR}" no se puede dar de alta.`);
  }
  const existente = await proveedorPorNombre(texto);
  if (existente && !existente.eliminado) throw new Error(`Ya existe el proveedor "${texto}".`);
  if (existente) {
    await sql`UPDATE proveedores SET eliminado = false WHERE id = ${existente.id}`;
    return { id: existente.id, nombre: existente.nombre };
  }
  const proveedor: Proveedor = { id: crypto.randomUUID(), nombre: texto };
  await sql`INSERT INTO proveedores (id, nombre) VALUES (${proveedor.id}, ${proveedor.nombre})`;
  return proveedor;
}

export async function eliminarProveedor(id: string): Promise<void> {
  const [registro] = await sql<Proveedor[]>`SELECT id, nombre FROM proveedores WHERE id = ${id}`;
  if (!registro) throw new Error("No se encontró el proveedor.");
  if (registro.nombre.toLowerCase() === PROVEEDOR_SIN_ASIGNAR.toLowerCase()) {
    throw new Error(`"${PROVEEDOR_SIN_ASIGNAR}" no se puede eliminar.`);
  }
  const [compra] = await sql`SELECT 1 FROM compras WHERE proveedor_id = ${id} LIMIT 1`;
  if (!compra) {
    await sql`DELETE FROM gastos WHERE proveedor_id = ${id}`;
    await sql`DELETE FROM envios_compra WHERE proveedor_id = ${id}`;
  }
  await sql`UPDATE proveedores SET eliminado = true WHERE id = ${id}`;
}

function proveedoresDeProducto(comprasProducto: Compra[]): string {
  const set = new Set(
    comprasProducto.map((compra) => proveedorNormalizado(compra.proveedor)).filter((p) => p !== PROVEEDOR_SIN_ASIGNAR),
  );
  if (set.size === 0) return PROVEEDOR_SIN_ASIGNAR;
  return [...set].sort((a, b) => a.localeCompare(b, "es")).join(", ");
}

async function listarPublicaciones(): Promise<Publicacion[]> {
  return [...(await sql<Publicacion[]>`
    SELECT id, producto_id, cuenta, numero_publicacion, titulo, unidades_por_paquete_venta, precio_publicado, total_recibido
    FROM publicaciones ORDER BY orden`)];
}

async function nombresProveedoresDashboard(): Promise<string[]> {
  const filas = await sql<{ nombre: string }[]>`
    SELECT nombre FROM proveedores
    WHERE NOT eliminado AND lower(nombre) <> lower(${PROVEEDOR_SIN_ASIGNAR})
    ORDER BY lower(nombre) COLLATE "C"`;
  return filas.map((fila) => fila.nombre);
}

function agruparPorProducto<T extends { productoId: string }>(lista: T[]): Map<string, T[]> {
  const mapa = new Map<string, T[]>();
  for (const item of lista) {
    const grupo = mapa.get(item.productoId);
    if (grupo) grupo.push(item);
    else mapa.set(item.productoId, [item]);
  }
  return mapa;
}

export function publicacionPrincipal(lista: Publicacion[]): Publicacion | undefined {
  if (lista.length === 0) return undefined;
  const alpodox = lista.filter((item) => normalizarCuenta(item.cuenta) === "Alpodox");
  const pool = alpodox.length > 0 ? alpodox : lista;
  const conPack = pool.filter((item) => Number(item.unidadesPorPaqueteVenta) > 0);
  const base = conPack.length > 0 ? conPack : pool;
  return [...base].sort((a, b) => a.unidadesPorPaqueteVenta - b.unidadesPorPaqueteVenta)[0];
}

export async function resumen(): Promise<ResumenDashboard> {
  const [listaProductos, listaPublicaciones, listaCompras, costoFabricacion, proveedores] = await Promise.all([
    sql<FilaProducto[]>`SELECT id, nombre, detalle, imagen, origen FROM productos WHERE NOT eliminado`,
    listarPublicaciones(),
    listarCompras(),
    costoPorUnidadFabricacion(),
    nombresProveedoresDashboard(),
  ]);
  const pubsPorProducto = agruparPorProducto(listaPublicaciones);
  const comprasPorProducto = agruparPorProducto(listaCompras);
  const filas: FilaDashboard[] = [];

  for (const producto of listaProductos) {
    const origen = normalizarOrigen(producto.origen);
    const pubs = pubsPorProducto.get(producto.id) ?? [];
    const comprasProducto = comprasPorProducto.get(producto.id) ?? [];
    const costoPorUnidad =
      origen === "fabricacion" ? (costoFabricacion.get(producto.id) ?? 0) : costoUnitarioPromedio(comprasProducto);
    const principal = publicacionPrincipal(pubs);
    const base = principal ? costoPorUnidad * principal.unidadesPorPaqueteVenta : 0;
    const gananciaPublicacion = principal ? ganancia(principal.totalRecibido, base) : 0;
    const numeros = pubs.map((item) => item.numeroPublicacion).filter((n): n is string => Boolean(n));
    const proveedor = origen === "fabricacion" ? ETIQUETA_FABRICACION_PROPIA : proveedoresDeProducto(comprasProducto);
    filas.push({
      productoId: producto.id,
      nombre: producto.nombre,
      detalle: producto.detalle,
      proveedor,
      origen,
      imagen: producto.imagen,
      numerosPublicacion: numeros.join(", ") || "—",
      titulo: principal ? (principal.titulo.trim() || "—") : "—",
      costoPorUnidad,
      costoPaqueteVenta: base,
      ganancia: gananciaPublicacion,
      relacion: principal ? relacionGanancia(gananciaPublicacion, base) : 0,
      cuentaPrincipal: principal ? normalizarCuenta(principal.cuenta) : null,
      numeroPrincipal: principal?.numeroPublicacion ?? null,
      faltaPack: Boolean(principal) && !(Number(principal?.unidadesPorPaqueteVenta) > 0),
    });
  }

  filas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  const idsActivos = new Set(listaProductos.map((p) => p.id));
  const publicacionesActivas = listaPublicaciones.filter((p) => idsActivos.has(p.productoId));

  return {
    cantidadProductos: listaProductos.length,
    cantidadPublicaciones: publicacionesActivas.length,
    cantidadPublicacionesAlpodox: publicacionesActivas.filter((p) => normalizarCuenta(p.cuenta) === "Alpodox").length,
    cantidadPublicacionesAlp: publicacionesActivas.filter((p) => normalizarCuenta(p.cuenta) === "ALP").length,
    totalInvertido: totalInvertido(listaCompras.filter((c) => idsActivos.has(c.productoId))),
    filas,
    proveedores,
  };
}

export async function estadisticas(): Promise<Estadisticas> {
  const [listaProductos, listaPublicaciones, listaCompras, costoFabricacion, gastos] = await Promise.all([
    sql<FilaProducto[]>`SELECT id, nombre, detalle, imagen, origen FROM productos WHERE NOT eliminado`,
    listarPublicaciones(),
    listarCompras(),
    costoPorUnidadFabricacion(),
    listarGastos(),
  ]);
  const publicaciones: FilaEstadistica[] = [];
  const costoCero: Estadisticas["costoCero"] = [];
  const sinPublicacion: Estadisticas["sinPublicacion"] = [];
  const variosPacks: Estadisticas["variosPacks"] = [];

  for (const producto of listaProductos) {
    const origen = normalizarOrigen(producto.origen);
    const pubs = listaPublicaciones.filter((item) => item.productoId === producto.id);
    const costoPorUnidad =
      origen === "fabricacion" ? (costoFabricacion.get(producto.id) ?? 0) : costoUnitarioPromedio(listaCompras.filter((compra) => compra.productoId === producto.id));
    if (pubs.length === 0) {
      sinPublicacion.push({ productoId: producto.id, nombre: producto.nombre, origen });
      continue;
    }
    const filas = pubs.map((publicacion) => {
      const base = costoBase(costoPorUnidad, publicacion.unidadesPorPaqueteVenta);
      const gananciaPublicacion = ganancia(publicacion.totalRecibido, base);
      return {
        publicacionId: publicacion.id,
        productoId: producto.id,
        nombre: producto.nombre,
        origen,
        cuenta: normalizarCuenta(publicacion.cuenta),
        titulo: publicacion.titulo.trim() || "—",
        unidadesPorPaqueteVenta: publicacion.unidadesPorPaqueteVenta,
        costoPack: base,
        totalRecibido: publicacion.totalRecibido,
        ganancia: gananciaPublicacion,
        relacion: relacionGanancia(gananciaPublicacion, base),
      };
    });
    for (const fila of filas) {
      if (fila.costoPack === 0) {
        costoCero.push({ productoId: producto.id, nombre: producto.nombre, origen, publicacionId: fila.publicacionId, titulo: fila.titulo });
      }
    }
    if (filas.length > 1) {
      const ordenadas = [...filas].sort((a, b) => b.relacion - a.relacion);
      const mejor = ordenadas[0];
      const peor = ordenadas[ordenadas.length - 1];
      if (mejor.relacion !== peor.relacion) {
        variosPacks.push({
          productoId: producto.id,
          nombre: producto.nombre,
          origen,
          mejorTitulo: mejor.titulo,
          mejorRelacion: mejor.relacion,
          peorTitulo: peor.titulo,
          peorRelacion: peor.relacion,
        });
      }
    }
    publicaciones.push(...filas);
  }

  publicaciones.sort((a, b) => b.relacion - a.relacion || b.ganancia - a.ganancia || a.nombre.localeCompare(b.nombre, "es"));
  sinPublicacion.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  variosPacks.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  const idsActivos = new Set(listaProductos.map((p) => p.id));
  return {
    publicaciones,
    mercaderiaInvertida: totalInvertido(listaCompras.filter((c) => idsActivos.has(c.productoId))),
    gastosSinCompra: gastos.filter((gasto) => !gasto.proveedorId).reduce((suma, gasto) => suma + gasto.total, 0),
    gastosDeCompras: gastos.filter((gasto) => gasto.proveedorId).reduce((suma, gasto) => suma + gasto.total, 0),
    sinPublicacion,
    costoCero,
    variosPacks,
  };
}

async function validarNumerosPublicacion(publicaciones: PublicacionInput[]): Promise<void> {
  const conNumero = publicaciones.map((p) => normalizarNumeroPublicacion(p.numeroPublicacion)).filter(Boolean);
  if (new Set(conNumero).size !== conNumero.length) {
    throw new Error("Hay números de publicación repetidos en este producto.");
  }
  if (conNumero.length === 0) return;
  const [existente] = await sql<{ numeroPublicacion: string }[]>`
    SELECT numero_publicacion FROM publicaciones WHERE numero_publicacion IN ${sql(conNumero)} LIMIT 1`;
  if (existente) throw new Error(`El número ${existente.numeroPublicacion} ya está cargado en otro producto.`);
}

function filasNuevasPublicacion(productoId: string, publicaciones: PublicacionInput[]) {
  return publicaciones.map((publicacion) => ({
    id: crypto.randomUUID(),
    productoId,
    cuenta: publicacion.cuenta,
    numeroPublicacion: normalizarNumeroPublicacion(publicacion.numeroPublicacion) || null,
    titulo: publicacion.titulo.trim(),
    unidadesPorPaqueteVenta: publicacion.unidadesPorPaqueteVenta,
    precioPublicado: publicacion.precioPublicado,
    totalRecibido: publicacion.totalRecibido,
  }));
}

export async function crearProducto(input: NuevoProducto, imagen: string | null): Promise<string> {
  await validarNumerosPublicacion(input.publicaciones);
  const productoId = crypto.randomUUID();
  const compras = await Promise.all(
    input.compras.map(async (compra) => ({
      id: crypto.randomUUID(),
      productoId,
      fecha: compra.fecha,
      proveedorId: await resolverProveedorIdParaCompra(compra.proveedor),
      unidadesPorPaquete: compra.unidadesPorPaquete,
      cantidadPaquetes: compra.cantidadPaquetes,
      costoPorPaquete: compra.costoPorPaquete,
    })),
  );
  const publicaciones = filasNuevasPublicacion(productoId, input.publicaciones);

  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO productos (id, nombre, detalle, imagen, origen)
      VALUES (${productoId}, ${input.nombre.trim()}, ${input.detalle.trim()}, ${imagen}, 'compra')`;
    if (compras.length > 0) await tx`INSERT INTO compras ${tx(compras)}`;
    if (publicaciones.length > 0) await tx`INSERT INTO publicaciones ${tx(publicaciones)}`;
  });
  const dias = new Set(compras.map((compra) => `${compra.proveedorId}|${compra.fecha}`));
  for (const dia of dias) {
    const corte = dia.indexOf("|");
    await reflejarGastoDelDia(dia.slice(0, corte), dia.slice(corte + 1));
  }
  return productoId;
}

export async function crearProductoFabricacion(input: NuevoProductoFabricacion, imagen: string | null): Promise<string> {
  await validarNumerosPublicacion(input.publicaciones);
  const presentacion = input.disco ? await presentacionPorId(input.presentacionId) : null;
  if (input.disco && !presentacion) throw new Error("Elegí un envase válido.");
  const productoId = crypto.randomUUID();
  const publicaciones = filasNuevasPublicacion(productoId, input.publicaciones);

  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO productos (id, nombre, detalle, imagen, origen)
      VALUES (${productoId}, ${input.nombre.trim()}, ${input.detalle.trim()}, ${imagen}, 'fabricacion')`;
    if (presentacion) {
      await tx`
        INSERT INTO discos (producto_id, grano, diametro_mm, presentacion_id)
        VALUES (${productoId}, ${input.grano}, ${input.diametroMm}, ${presentacion.id})`;
    }
    if (publicaciones.length > 0) await tx`INSERT INTO publicaciones ${tx(publicaciones)}`;
  });
  return productoId;
}

function filaCompra(compra: Compra) {
  const costo = costoTotal(compra.cantidadPaquetes, compra.costoPorPaquete);
  const unidades = unidadesDeCompra(compra.unidadesPorPaquete, compra.cantidadPaquetes);
  return {
    ...compra,
    proveedor: proveedorNormalizado(compra.proveedor),
    costoTotal: costo,
    unidadesTotales: unidades,
    costoPorUnidad: unidades === 0 ? 0 : costo / unidades,
  };
}

async function publicacionesDeProducto(productoId: string): Promise<Publicacion[]> {
  return [...(await sql<Publicacion[]>`
    SELECT id, cuenta, numero_publicacion, titulo, unidades_por_paquete_venta, precio_publicado, total_recibido
    FROM publicaciones WHERE producto_id = ${productoId}
    ORDER BY cuenta COLLATE "C", titulo COLLATE "C", orden`)];
}

function filasPublicacion(lista: Publicacion[], costoPorUnidad: number): FilaPublicacionDetalle[] {
  return lista.map((publicacion) => {
    const base = costoPorUnidad * publicacion.unidadesPorPaqueteVenta;
    const gananciaPublicacion = ganancia(publicacion.totalRecibido, base);
    return {
      id: publicacion.id,
      cuenta: normalizarCuenta(publicacion.cuenta),
      numeroPublicacion: publicacion.numeroPublicacion,
      titulo: publicacion.titulo,
      unidadesPorPaqueteVenta: publicacion.unidadesPorPaqueteVenta,
      precioPublicado: publicacion.precioPublicado,
      totalRecibido: publicacion.totalRecibido,
      ganancia: gananciaPublicacion,
      relacion: relacionGanancia(gananciaPublicacion, base),
      precioLeido: null,
      stockAviso: null,
      packsVendidos: null,
      recibidoLeido: null,
      permalinkLeido: null,
      estadoLeido: null,
    };
  });
}

async function productoActivo(id: string): Promise<FilaProducto | undefined> {
  const [producto] = await sql<FilaProducto[]>`
    SELECT id, nombre, detalle, imagen, origen FROM productos WHERE id = ${id} AND NOT eliminado`;
  return producto;
}

export async function detalleProducto(id: string): Promise<DetalleProducto | null> {
  const producto = await productoActivo(id);
  if (!producto) return null;
  const origen = normalizarOrigen(producto.origen);
  if (origen === "fabricacion") return null;
  const [comprasProducto, publicaciones] = await Promise.all([listarCompras({ productoId: id }), publicacionesDeProducto(id)]);
  const lista = comprasProducto.map(filaCompra);
  const costoPorUnidad = costoUnitarioPromedio(comprasProducto);
  const principal = publicacionPrincipal(publicaciones);
  const unidadesTotales = lista.reduce((suma, compra) => suma + compra.unidadesTotales, 0);
  const pack = principal?.unidadesPorPaqueteVenta ?? 0;
  return {
    ...producto,
    origen,
    compras: lista,
    publicaciones: filasPublicacion(publicaciones, costoPorUnidad),
    unidadesTotales,
    totalInvertido: lista.reduce((suma, compra) => suma + compra.costoTotal, 0),
    costoPaqueteVenta: principal ? costoBase(costoPorUnidad, principal.unidadesPorPaqueteVenta) : 0,
    paquetesAVender: principal && pack > 0 ? unidadesTotales / pack : null,
  };
}

type FilaFabricacion = FilaProducto & {
  grano: number | null;
  diametroMm: number | null;
  presentacionId: string | null;
  presentacionNombre: string | null;
  cantidadDiscos: number | null;
};

export async function detalleFabricacion(id: string): Promise<DetalleFabricacion | null> {
  const [[fila], publicaciones] = await Promise.all([
    sql<FilaFabricacion[]>`
      SELECT p.id, p.nombre, p.detalle, p.imagen, p.origen, d.grano, d.diametro_mm, d.presentacion_id,
             pr.nombre AS presentacion_nombre, pr.cantidad_discos
      FROM productos p
      LEFT JOIN discos d ON d.producto_id = p.id
      LEFT JOIN presentaciones pr ON pr.id = d.presentacion_id
      WHERE p.id = ${id} AND NOT p.eliminado`,
    publicacionesDeProducto(id),
  ]);
  if (!fila || normalizarOrigen(fila.origen) !== "fabricacion") return null;
  if (fila.presentacionId && fila.presentacionNombre && fila.cantidadDiscos != null && fila.grano != null && fila.diametroMm != null) {
    const presentacion: Presentacion = { id: fila.presentacionId, nombre: fila.presentacionNombre, cantidadDiscos: fila.cantidadDiscos };
    const [manuales, lineas] = await Promise.all([costosDePresentacion(presentacion.id), listarLineasInsumo()]);
    const costos = [...costosInsumoDe(lineas, presentacion.id), ...manuales];
    const gastos = await gastosFabricacionDe(presentacion.id, lineas);
    const costoFabricacion = costos.reduce((suma, item) => suma + item.costo, 0);
    const costoPorUnidad = presentacion.cantidadDiscos > 0 ? costoFabricacion / presentacion.cantidadDiscos : 0;
    return {
      id: fila.id,
      nombre: fila.nombre,
      detalle: fila.detalle,
      imagen: fila.imagen,
      origen: "fabricacion",
      disco: true,
      grano: fila.grano,
      diametroMm: fila.diametroMm,
      presentacion,
      costoFabricacion,
      costoPorUnidad,
      costos,
      gastos,
      publicaciones: filasPublicacion(publicaciones, costoPorUnidad),
    };
  }
  const gastos = await gastosFabricacionDeProducto(id);
  const costos = costosDeGastosProducto(gastos);
  const costoPorUnidad = costos.reduce((suma, item) => suma + item.costo, 0);
  return {
    id: fila.id,
    nombre: fila.nombre,
    detalle: fila.detalle,
    imagen: fila.imagen,
    origen: "fabricacion",
    disco: false,
    grano: null,
    diametroMm: null,
    presentacion: null,
    costoFabricacion: costoPorUnidad,
    costoPorUnidad,
    costos,
    gastos,
    publicaciones: filasPublicacion(publicaciones, costoPorUnidad),
  };
}

function validarCosto(input: CostoFabricacionInput): { concepto: string; costo: number } {
  const concepto = input.concepto.trim();
  if (!concepto) throw new Error("El concepto es obligatorio.");
  const costo = Number(input.costo);
  if (!Number.isFinite(costo) || costo < 0) throw new Error("El costo tiene que ser un número mayor o igual a 0.");
  return { concepto, costo };
}

export async function crearCostoFabricacion(presentacionId: string, input: CostoFabricacionInput): Promise<void> {
  if (!(await presentacionPorId(presentacionId))) throw new Error("No se encontró el envase.");
  const { concepto, costo } = validarCosto(input);
  await sql`
    INSERT INTO costos_fabricacion (id, presentacion_id, concepto, costo)
    VALUES (${crypto.randomUUID()}, ${presentacionId}, ${concepto}, ${costo})`;
}

export async function actualizarCostoFabricacion(id: string, input: CostoFabricacionInput): Promise<void> {
  const [actual] = await sql`SELECT id FROM costos_fabricacion WHERE id = ${id}`;
  if (!actual) throw new Error("No se encontró el concepto.");
  const { concepto, costo } = validarCosto(input);
  await sql`UPDATE costos_fabricacion SET concepto = ${concepto}, costo = ${costo} WHERE id = ${id}`;
}

export async function eliminarCostoFabricacion(id: string): Promise<void> {
  const resultado = await sql`DELETE FROM costos_fabricacion WHERE id = ${id}`;
  if (resultado.count === 0) throw new Error("No se encontró el concepto.");
}

export async function actualizarProducto(
  id: string,
  datos: { nombre: string; detalle: string; imagen?: string | null },
): Promise<string | null> {
  const nombre = datos.nombre.trim();
  if (!nombre) throw new Error("El nombre del producto es obligatorio.");
  const detalle = String(datos.detalle ?? "");
  const [actual] = await sql<{ imagen: string | null }[]>`
    SELECT imagen FROM productos WHERE id = ${id} AND NOT eliminado`;
  if (!actual) throw new Error("No se encontró el producto.");
  if (datos.imagen) {
    await sql`
      UPDATE productos SET nombre = ${nombre}, detalle = ${detalle}, imagen = ${datos.imagen}
      WHERE id = ${id} AND NOT eliminado`;
    return actual.imagen;
  }
  await sql`UPDATE productos SET nombre = ${nombre}, detalle = ${detalle} WHERE id = ${id} AND NOT eliminado`;
  return null;
}

export async function eliminarProducto(id: string): Promise<string | null> {
  const [producto] = await sql<{ imagen: string | null }[]>`
    SELECT imagen FROM productos WHERE id = ${id} AND NOT eliminado`;
  if (!producto) throw new Error("No se encontró el producto.");

  const [compras] = await sql<{ n: number }[]>`
    SELECT COUNT(*)::int AS n FROM compras WHERE producto_id = ${id}`;
  if (compras.n > 0) {
    await sql`UPDATE productos SET eliminado = true WHERE id = ${id} AND NOT eliminado`;
    return null;
  }

  const gastosPropios = await sql<{ id: string; gastoId: string | null; facturaPath: string | null }[]>`
    SELECT id, gasto_id, factura_path FROM gastos_fabricacion WHERE producto_id = ${id}`;
  for (const gasto of gastosPropios) {
    await sql`UPDATE gastos_fabricacion SET gasto_id = NULL WHERE id = ${gasto.id}`;
    if (gasto.gastoId) await sql`DELETE FROM gastos WHERE id = ${gasto.gastoId}`;
    if (gasto.facturaPath) await borrarFacturaArchivo(gasto.facturaPath);
  }

  await sql.begin(async (tx) => {
    await tx`DELETE FROM gastos_fabricacion WHERE producto_id = ${id}`;
    await tx`DELETE FROM publicaciones WHERE producto_id = ${id}`;
    const resultado = await tx`DELETE FROM productos WHERE id = ${id} AND NOT eliminado`;
    if (resultado.count === 0) throw new Error("No se encontró el producto.");
  });
  return producto.imagen;
}

export async function vistaProveedor(nombre: string): Promise<VistaProveedor> {
  const registro = await proveedorPorNombre(nombre);
  if (!registro) {
    return { proveedor: nombre.trim(), bloques: [], cantidadCompras: 0, totalInvertido: 0 };
  }

  const [lista, ajustes, listaPublicaciones, productos] = await Promise.all([
    listarCompras({ proveedorId: registro.id }),
    ajustesPorProveedor(registro.id),
    listarPublicaciones(),
    sql<(Pick<Producto, "id" | "nombre" | "detalle" | "origen" | "imagen"> & { eliminado: boolean })[]>`
      SELECT id, nombre, detalle, origen, imagen, eliminado FROM productos`,
  ]);
  const productoPorId = new Map(productos.map((producto) => [producto.id, producto]));
  const porFecha = new Map<string, FilaCompraProveedor[]>();

  for (const compra of lista) {
    const producto = productoPorId.get(compra.productoId);
    const pubs = producto ? listaPublicaciones.filter((item) => item.productoId === producto.id) : [];
    const principal = publicacionPrincipal(pubs);
    const costo = costoTotal(compra.cantidadPaquetes, compra.costoPorPaquete);
    const unidades = unidadesDeCompra(compra.unidadesPorPaquete, compra.cantidadPaquetes);
    const costoUnidad = unidades === 0 ? 0 : costo / unidades;
    const pack = principal?.unidadesPorPaqueteVenta ?? 0;
    const conVenta = Boolean(principal && pack > 0);
    const costoBasePack = conVenta ? costoUnidad * pack : null;
    const fila: FilaCompraProveedor = {
      compraId: compra.id,
      productoId: compra.productoId,
      fecha: compra.fecha,
      nombre: producto ? (producto.eliminado ? `${producto.nombre} (eliminado)` : producto.nombre) : "Producto no encontrado",
      detalle: producto?.detalle ?? "",
      imagen: producto?.imagen ?? null,
      unidadesPorPaquete: compra.unidadesPorPaquete,
      cantidadPaquetes: compra.cantidadPaquetes,
      costoPorPaquete: compra.costoPorPaquete,
      costoTotal: costo,
      unidadesTotales: unidades,
      costoPorUnidad: costoUnidad,
      paquetesPosibles: conVenta ? unidades / pack : null,
      unidadesPorPaqueteVenta: conVenta ? pack : null,
      costoBase: costoBasePack,
      precioPublicado: conVenta ? principal!.precioPublicado : null,
      totalRecibido: conVenta ? principal!.totalRecibido : null,
      ganancia: conVenta && costoBasePack !== null ? ganancia(principal!.totalRecibido, costoBasePack) : null,
      origen: normalizarOrigen(producto?.origen),
    };
    const grupo = porFecha.get(compra.fecha) ?? [];
    grupo.push(fila);
    porFecha.set(compra.fecha, grupo);
  }

  const gastosFabricacion = await sql<{
    id: string;
    fecha: string;
    concepto: string;
    cantidad: number;
    costoTotal: number;
    presentacionId: string | null;
    baseEnvase: boolean;
    envase: string | null;
  }[]>`
    SELECT g.id, g.fecha, g.concepto, g.cantidad, g.costo_total, g.presentacion_id, g.base_envase, pr.nombre AS envase
    FROM gastos_fabricacion g
    LEFT JOIN presentaciones pr ON pr.id = g.presentacion_id
    WHERE g.proveedor_id = ${registro.id}`;
  for (const gasto of gastosFabricacion) {
    const cantidad = Number(gasto.cantidad);
    const costoTotal = Number(gasto.costoTotal);
    const fila: FilaCompraProveedor = {
      compraId: gasto.id,
      productoId: "",
      fecha: gasto.fecha,
      nombre: gasto.concepto,
      detalle: gasto.envase ?? "Todos los envases",
      imagen: null,
      unidadesPorPaquete: cantidad,
      cantidadPaquetes: 1,
      costoPorPaquete: costoTotal,
      costoTotal,
      unidadesTotales: cantidad,
      costoPorUnidad: cantidad > 0 ? costoTotal / cantidad : 0,
      paquetesPosibles: null,
      unidadesPorPaqueteVenta: null,
      costoBase: null,
      precioPublicado: null,
      totalRecibido: null,
      ganancia: null,
      origen: "compra",
      gastoFabricacion: true,
      presentacionId: gasto.presentacionId,
      baseEnvase: Boolean(gasto.baseEnvase),
    };
    const grupo = porFecha.get(gasto.fecha) ?? [];
    grupo.push(fila);
    porFecha.set(gasto.fecha, grupo);
  }

  const bloques: BloqueProveedor[] = [...porFecha.entries()]
    .map(([fecha, filas]) => {
      const ajuste = ajustes.get(fecha) ?? { costo: 0, descuento: 0, facturaPath: null, carritoPath: null };
      const mercaderia = filas.reduce((suma, fila) => suma + fila.costoTotal, 0);
      return {
        fecha,
        filas,
        envio: ajuste.costo,
        descuento: ajuste.descuento,
        total: mercaderia - ajuste.descuento + ajuste.costo,
        tieneFactura: Boolean(ajuste.facturaPath),
        nombreFactura: ajuste.facturaPath ? path.basename(ajuste.facturaPath) : null,
        tieneCarrito: Boolean(ajuste.carritoPath),
        nombreCarrito: ajuste.carritoPath ? nombreVisibleFactura(ajuste.carritoPath) : null,
      };
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha));

  return {
    proveedor: registro.nombre,
    bloques,
    cantidadCompras: bloques.length,
    totalInvertido: totalInvertido(lista) + gastosFabricacion.reduce((suma, gasto) => suma + Number(gasto.costoTotal), 0) + totalAjustesEnFechas(ajustes, porFecha.keys()),
  };
}

async function productoDeCompra(id: string): Promise<string> {
  const [actual] = await sql<{ productoId: string }[]>`SELECT producto_id FROM compras WHERE id = ${id}`;
  if (!actual) throw new Error("No se encontró la compra.");
  return actual.productoId;
}

export async function actualizarCompra(id: string, compra: CompraInput): Promise<string> {
  const [anterior] = await sql<{ productoId: string; proveedorId: string; fecha: string }[]>`
    SELECT producto_id, proveedor_id, fecha FROM compras WHERE id = ${id}`;
  if (!anterior) throw new Error("No se encontró la compra.");
  const proveedorId = await resolverProveedorIdParaCompra(compra.proveedor);
  await sql`
    UPDATE compras SET fecha = ${compra.fecha}, proveedor_id = ${proveedorId}, unidades_por_paquete = ${compra.unidadesPorPaquete},
      cantidad_paquetes = ${compra.cantidadPaquetes}, costo_por_paquete = ${compra.costoPorPaquete}
    WHERE id = ${id}`;
  if (anterior.proveedorId !== proveedorId || anterior.fecha !== compra.fecha) {
    await limpiarDiaSinLineas(anterior.proveedorId, anterior.fecha);
    await reflejarGastoDelDia(anterior.proveedorId, anterior.fecha);
  }
  await reflejarGastoDelDia(proveedorId, compra.fecha);
  return anterior.productoId;
}

export async function eliminarCompra(id: string): Promise<string> {
  const productoId = await productoDeCompra(id);
  const [dia] = await sql<{ proveedorId: string; fecha: string }[]>`SELECT proveedor_id, fecha FROM compras WHERE id = ${id}`;
  await sql`DELETE FROM compras WHERE id = ${id}`;
  if (dia) {
    await limpiarDiaSinLineas(dia.proveedorId, dia.fecha);
    await reflejarGastoDelDia(dia.proveedorId, dia.fecha);
  }
  return productoId;
}

export async function cambiarFechaCompraDia(nombre: string, fecha: string, fechaNueva: string): Promise<void> {
  if (fecha === fechaNueva) return;
  const registro = await proveedorPorNombre(nombre);
  if (!registro) throw new Error("No se encontró el proveedor.");
  if (!(await hayMovimientoDia(registro.id, fecha))) throw new Error("Esa fecha no tiene compras de este proveedor.");
  if (await hayMovimientoDia(registro.id, fechaNueva)) throw new Error("Esa fecha ya tiene una compra de este proveedor.");
  const [envioDestino] = await sql`
    SELECT 1 FROM envios_compra WHERE proveedor_id = ${registro.id} AND fecha = ${fechaNueva} LIMIT 1`;
  if (envioDestino) throw new Error("Esa fecha ya tiene una compra de este proveedor.");
  await sql`UPDATE compras SET fecha = ${fechaNueva} WHERE proveedor_id = ${registro.id} AND fecha = ${fecha}`;
  await sql`UPDATE gastos_fabricacion SET fecha = ${fechaNueva} WHERE proveedor_id = ${registro.id} AND fecha = ${fecha}`;
  await sql`
    UPDATE gastos g SET fecha = ${fechaNueva}
    FROM gastos_fabricacion gf
    WHERE gf.gasto_id = g.id AND gf.proveedor_id = ${registro.id} AND gf.fecha = ${fechaNueva}`;
  await sql`UPDATE envios_compra SET fecha = ${fechaNueva} WHERE proveedor_id = ${registro.id} AND fecha = ${fecha}`;
  await reflejarGastoDelDia(registro.id, fecha);
  await reflejarGastoDelDia(registro.id, fechaNueva);
}

export async function eliminarDiaCompra(nombre: string, fecha: string): Promise<void> {
  const registro = await proveedorPorNombre(nombre);
  if (!registro) throw new Error("No se encontró el proveedor.");
  if (!(await hayMovimientoDia(registro.id, fecha))) throw new Error("Esa fecha no tiene compras de este proveedor.");
  await sql`DELETE FROM compras WHERE proveedor_id = ${registro.id} AND fecha = ${fecha}`;
  const ligados = await sql<{ gastoId: string }[]>`
    UPDATE gastos_fabricacion SET gasto_id = NULL
    WHERE proveedor_id = ${registro.id} AND fecha = ${fecha} AND gasto_id IS NOT NULL
    RETURNING gasto_id`;
  if (ligados.length > 0) {
    await sql`DELETE FROM gastos WHERE id IN ${sql(ligados.map((fila) => fila.gastoId))}`;
  }
  await sql`DELETE FROM gastos_fabricacion WHERE proveedor_id = ${registro.id} AND fecha = ${fecha}`;
  await limpiarDiaSinLineas(registro.id, fecha);
  await reflejarGastoDelDia(registro.id, fecha);
}

export async function catalogoCompraProveedor(nombre: string): Promise<ProductoParaCompra[]> {
  const registro = await proveedorPorNombre(nombre);
  if (!registro) throw new Error("No se encontró el proveedor.");
  const filas = await sql<ProductoParaCompra[]>`
    SELECT p.id, p.nombre, p.detalle, p.imagen, p.origen,
      EXISTS (
        SELECT 1 FROM compras c WHERE c.producto_id = p.id AND c.proveedor_id = ${registro.id}
      ) AS comprado_aqui,
      (
        SELECT c.unidades_por_paquete FROM compras c
        WHERE c.producto_id = p.id
        ORDER BY c.fecha DESC, c.orden DESC
        LIMIT 1
      ) AS unidades_por_paquete
    FROM productos p
    WHERE NOT p.eliminado AND COALESCE(p.origen, 'compra') <> 'fabricacion'`;
  return filas
    .map((fila) => ({
      ...fila,
      origen: normalizarOrigen(fila.origen),
      compradoAqui: Boolean(fila.compradoAqui),
      unidadesPorPaquete: fila.unidadesPorPaquete == null ? null : Number(fila.unidadesPorPaquete),
    }))
    .sort((a, b) => {
      if (a.compradoAqui !== b.compradoAqui) return a.compradoAqui ? -1 : 1;
      return a.nombre.localeCompare(b.nombre, "es");
    });
}

export async function agregarCompra(productoId: string, compra: CompraInput): Promise<void> {
  const producto = await productoActivo(productoId);
  if (!producto) throw new Error("No se encontró el producto.");
  if (normalizarOrigen(producto.origen) === "fabricacion") {
    throw new Error("Este producto es de fabricación propia: el costo se carga en la pantalla de fabricación.");
  }
  const proveedorId = await resolverProveedorIdParaCompra(compra.proveedor);
  await sql`
    INSERT INTO compras (id, producto_id, fecha, proveedor_id, unidades_por_paquete, cantidad_paquetes, costo_por_paquete)
    VALUES (${crypto.randomUUID()}, ${productoId}, ${compra.fecha}, ${proveedorId}, ${compra.unidadesPorPaquete},
      ${compra.cantidadPaquetes}, ${compra.costoPorPaquete})`;
  await reflejarGastoDelDia(proveedorId, compra.fecha);
}

async function datosGastoFabricacion(input: InsumoCompraInput): Promise<{
  conceptoId: string | null;
  concepto: string;
  cantidad: number;
  costoTotal: number;
  presentacionId: string | null;
  productoId: string | null;
  reparto: "unidad" | "prorrateo";
  baseEnvase: boolean;
  proveedorId: string | null;
  fecha: string;
}> {
  if (!Number.isFinite(input.cantidad) || input.cantidad <= 0) throw new Error("La cantidad tiene que ser mayor a 0.");
  if (!Number.isFinite(input.costoTotal) || input.costoTotal < 0) throw new Error("El costo total tiene que ser un número mayor o igual a 0.");
  const productoId = String(input.productoId ?? "").trim() || null;
  if (productoId) {
    const [producto] = await sql<{ origen: string; disco: boolean }[]>`
      SELECT p.origen, (d.producto_id IS NOT NULL) AS disco
      FROM productos p
      LEFT JOIN discos d ON d.producto_id = p.id
      WHERE p.id = ${productoId} AND NOT p.eliminado`;
    if (!producto || normalizarOrigen(producto.origen) !== "fabricacion" || producto.disco) {
      throw new Error("Este gasto es de un producto de fabricación que no es disco.");
    }
    const concepto = input.nombre.trim();
    if (!concepto) throw new Error("Escribí el concepto.");
    return {
      conceptoId: null,
      concepto,
      cantidad: input.cantidad,
      costoTotal: input.costoTotal,
      presentacionId: null,
      productoId,
      reparto: "unidad",
      baseEnvase: false,
      proveedorId: input.proveedor.trim() ? await resolverProveedorIdParaCompra(input.proveedor) : null,
      fecha: input.fecha,
    };
  }
  const conceptoId = String(input.conceptoId ?? "").trim();
  const nombre = input.nombre.trim();
  const [concepto] = conceptoId
    ? await sql<{ id: string; nombre: string; modo: string }[]>`SELECT id, nombre, modo FROM conceptos_fabricacion WHERE id = ${conceptoId}`
    : await sql<{ id: string; nombre: string; modo: string }[]>`SELECT id, nombre, modo FROM conceptos_fabricacion WHERE lower(nombre) = lower(${nombre})`;
  if (!concepto) throw new Error("Elegí el concepto.");
  const pideEnvase = concepto.modo !== "prorrateo";
  let presentacionId: string | null = null;
  if (pideEnvase) {
    const presentacion = await presentacionPorId(String(input.presentacionId ?? ""));
    if (!presentacion) throw new Error("Elegí el envase.");
    presentacionId = presentacion.id;
  }
  return {
    conceptoId: concepto.id,
    concepto: concepto.nombre,
    cantidad: input.cantidad,
    costoTotal: input.costoTotal,
    presentacionId,
    productoId: null,
    reparto: pideEnvase ? "unidad" as const : "prorrateo" as const,
    baseEnvase: concepto.modo === "pote",
    proveedorId: input.proveedor.trim() ? await resolverProveedorIdParaCompra(input.proveedor) : null,
    fecha: input.fecha,
  };
}

function textoGastoFabricacion(nombre: string, modo: string, cantidadDiscos: number | null): string {
  if (modo === "prorrateo" || !cantidadDiscos) return nombre;
  return `${nombre} ${cantidadDiscos} unidades`;
}

async function reflejarGastoInsumo(fabricacionId: string): Promise<void> {
  const [fila] = await sql<{ gastoId: string | null; fecha: string; concepto: string; modo: string; cantidadDiscos: number | null; cantidad: number; costoTotal: number }[]>`
    SELECT gf.gasto_id, gf.fecha, COALESCE(c.nombre, gf.concepto) AS concepto, COALESCE(c.modo, gf.reparto) AS modo,
           pr.cantidad_discos, gf.cantidad, gf.costo_total
    FROM gastos_fabricacion gf
    LEFT JOIN conceptos_fabricacion c ON c.id = gf.concepto_id
    LEFT JOIN presentaciones pr ON pr.id = gf.presentacion_id
    WHERE gf.id = ${fabricacionId}`;
  if (!fila) return;
  const descripcion = textoGastoFabricacion(fila.concepto, fila.modo, fila.cantidadDiscos === null ? null : Number(fila.cantidadDiscos));
  const precio = Number(fila.cantidad) > 0 ? Number(fila.costoTotal) / Number(fila.cantidad) : 0;
  if (fila.gastoId) {
    await exigirTotalCubreDevoluciones(fila.gastoId, Number(fila.costoTotal));
    await sql`
      UPDATE gastos
      SET fecha = ${fila.fecha}, descripcion = ${descripcion}, cantidad = ${fila.cantidad}, precio = ${precio}, total = ${fila.costoTotal}
      WHERE id = ${fila.gastoId}`;
    return;
  }
  const categoria = await nombreDeCatalogo("categorias_gasto", "Insumos", "La categoría");
  const pagadoPor = await nombreDeCatalogo("pagadores", "Alpodox", "Pagado por");
  const gastoId = crypto.randomUUID();
  await sql`
    INSERT INTO gastos (id, fecha, categoria, descripcion, cantidad, precio, pagado_por, total)
    VALUES (${gastoId}, ${fila.fecha}, ${categoria}, ${descripcion}, ${fila.cantidad}, ${precio}, ${pagadoPor}, ${fila.costoTotal})`;
  await sql`UPDATE gastos_fabricacion SET gasto_id = ${gastoId} WHERE id = ${fabricacionId}`;
}

export async function crearGastoFabricacion(input: InsumoCompraInput): Promise<void> {
  const datos = await datosGastoFabricacion(input);
  const id = crypto.randomUUID();
  await sql`
    INSERT INTO gastos_fabricacion (id, proveedor_id, fecha, concepto_id, concepto, cantidad, costo_total, presentacion_id, producto_id, reparto, base_envase)
    VALUES (${id}, ${datos.proveedorId}, ${datos.fecha}, ${datos.conceptoId}, ${datos.concepto}, ${datos.cantidad}, ${datos.costoTotal},
      ${datos.presentacionId}, ${datos.productoId}, ${datos.reparto}, ${datos.baseEnvase})`;
  await reflejarGastoInsumo(id);
  if (datos.proveedorId) await reflejarGastoDelDia(datos.proveedorId, datos.fecha);
}

export async function actualizarGastoFabricacion(id: string, input: InsumoCompraInput): Promise<void> {
  const [anterior] = await sql<{ proveedorId: string | null; fecha: string; productoId: string | null }[]>`
    SELECT proveedor_id, fecha, producto_id FROM gastos_fabricacion WHERE id = ${id}`;
  if (!anterior) throw new Error("No se encontró el gasto.");
  const datos = await datosGastoFabricacion({ ...input, productoId: anterior.productoId });
  const proveedorId = datos.proveedorId ?? anterior.proveedorId;
  await sql`
    UPDATE gastos_fabricacion
    SET proveedor_id = ${proveedorId}, fecha = ${datos.fecha}, concepto_id = ${datos.conceptoId}, concepto = ${datos.concepto}, cantidad = ${datos.cantidad},
        costo_total = ${datos.costoTotal}, presentacion_id = ${datos.presentacionId}, producto_id = ${datos.productoId},
        reparto = ${datos.reparto}, base_envase = ${datos.baseEnvase}
    WHERE id = ${id}`;
  await reflejarGastoInsumo(id);
  if (anterior.proveedorId && (anterior.proveedorId !== proveedorId || anterior.fecha !== datos.fecha)) {
    await limpiarDiaSinLineas(anterior.proveedorId, anterior.fecha);
    await reflejarGastoDelDia(anterior.proveedorId, anterior.fecha);
  }
  if (proveedorId) await reflejarGastoDelDia(proveedorId, datos.fecha);
}

export async function eliminarGastoFabricacion(id: string): Promise<void> {
  const [anterior] = await sql<{ proveedorId: string | null; fecha: string; gastoId: string | null; facturaPath: string | null }[]>`
    SELECT proveedor_id, fecha, gasto_id, factura_path FROM gastos_fabricacion WHERE id = ${id}`;
  if (!anterior) throw new Error("No se encontró el gasto.");
  await sql`UPDATE gastos_fabricacion SET gasto_id = NULL WHERE id = ${id}`;
  if (anterior.gastoId) await sql`DELETE FROM gastos WHERE id = ${anterior.gastoId}`;
  await sql`DELETE FROM gastos_fabricacion WHERE id = ${id}`;
  if (anterior.facturaPath) await borrarFacturaArchivo(anterior.facturaPath);
  if (anterior.proveedorId) {
    await limpiarDiaSinLineas(anterior.proveedorId, anterior.fecha);
    await reflejarGastoDelDia(anterior.proveedorId, anterior.fecha);
  }
}

export async function agregarPublicacion(productoId: string, publicacion: PublicacionInput): Promise<void> {
  if (!(await productoActivo(productoId))) throw new Error("No se encontró el producto.");
  await validarNumerosPublicacion([publicacion]);
  if (!normalizarNumeroPublicacion(publicacion.numeroPublicacion)) throw new Error("Escribí el número de publicación.");
  await sql`INSERT INTO publicaciones ${sql(filasNuevasPublicacion(productoId, [publicacion]))}`;
}

async function numerarComprasDelProveedor(proveedorId: string, nombre: string): Promise<void> {
  const filas = await sql<{ id: string; descripcion: string }[]>`
    SELECT id, descripcion FROM gastos WHERE proveedor_id = ${proveedorId} ORDER BY fecha, id`;
  let puesto = 0;
  for (const fila of filas) {
    puesto += 1;
    const descripcion = `${puesto} compra en ${nombre}`;
    if (fila.descripcion === descripcion) continue;
    await sql`UPDATE gastos SET descripcion = ${descripcion} WHERE id = ${fila.id}`;
  }
}

async function reflejarGastoDelDia(proveedorId: string, fecha: string): Promise<void> {
  const [proveedor] = await sql<{ nombre: string }[]>`SELECT nombre FROM proveedores WHERE id = ${proveedorId}`;
  if (!proveedor) return;
  const [hayCompra] = await sql`SELECT 1 FROM compras WHERE proveedor_id = ${proveedorId} AND fecha = ${fecha} LIMIT 1`;
  if (!hayCompra) {
    const [gastoDia] = await sql<{ id: string }[]>`
      SELECT id FROM gastos WHERE proveedor_id = ${proveedorId} AND fecha = ${fecha}`;
    if (gastoDia) await exigirSinDevoluciones(gastoDia.id);
    await sql`DELETE FROM gastos WHERE proveedor_id = ${proveedorId} AND fecha = ${fecha}`;
    await numerarComprasDelProveedor(proveedorId, proveedor.nombre);
    return;
  }
  const [mercaderiaFila] = await sql<{ mercaderia: number }[]>`
    SELECT COALESCE(SUM(cantidad_paquetes * costo_por_paquete), 0) AS mercaderia
    FROM compras WHERE proveedor_id = ${proveedorId} AND fecha = ${fecha}`;
  const [ajuste] = await sql<{ costo: number; descuento: number }[]>`
    SELECT costo, descuento FROM envios_compra WHERE proveedor_id = ${proveedorId} AND fecha = ${fecha}`;
  const total = Number(mercaderiaFila.mercaderia) - Number(ajuste?.descuento ?? 0) + Number(ajuste?.costo ?? 0);
  const [existente] = await sql<{ id: string }[]>`
    SELECT id FROM gastos WHERE proveedor_id = ${proveedorId} AND fecha = ${fecha}`;
  if (existente) {
    await exigirTotalCubreDevoluciones(existente.id, total);
    await sql`
      UPDATE gastos SET cantidad = 1, precio = ${total}, total = ${total}
      WHERE id = ${existente.id}`;
    await numerarComprasDelProveedor(proveedorId, proveedor.nombre);
    return;
  }
  const [{ anteriores }] = await sql<{ anteriores: number }[]>`
    SELECT COUNT(*)::int AS anteriores FROM gastos WHERE proveedor_id = ${proveedorId} AND fecha < ${fecha}`;
  const categoria = await nombreDeCatalogo("categorias_gasto", "Productos", "La categoría");
  const pagadoPor = await nombreDeCatalogo("pagadores", "Alpodox", "Pagado por");
  const descripcion = `${anteriores + 1} compra en ${proveedor.nombre}`;
  await sql`
    INSERT INTO gastos (id, fecha, categoria, descripcion, cantidad, precio, pagado_por, total, proveedor_id)
    VALUES (${crypto.randomUUID()}, ${fecha}, ${categoria}, ${descripcion}, 1, ${total}, ${pagadoPor}, ${total}, ${proveedorId})`;
  await numerarComprasDelProveedor(proveedorId, proveedor.nombre);
}

export async function listarGastos(): Promise<Gasto[]> {
  return [...(await sql<Gasto[]>`
    SELECT g.id, g.fecha, g.categoria, g.descripcion, g.cantidad, g.precio, g.pagado_por, g.total, g.proveedor_id, p.nombre AS proveedor,
      (gf.id IS NOT NULL) AS de_insumo,
      COALESCE((SELECT SUM(monto) FROM devoluciones d WHERE d.gasto_id = g.id), 0)::float8 AS devuelto
    FROM gastos g
    LEFT JOIN proveedores p ON p.id = g.proveedor_id
    LEFT JOIN gastos_fabricacion gf ON gf.gasto_id = g.id
    ORDER BY g.fecha DESC, g.orden DESC`)];
}

export async function recuperadoEnVentas(): Promise<number> {
  const [fila] = await sql<{ total: number }[]>`
    SELECT COALESCE(SUM(pub.total_recibido), 0) AS total
    FROM publicaciones pub
    JOIN productos prod ON prod.id = pub.producto_id
    WHERE NOT prod.eliminado`;
  return fila.total;
}

type ItemCatalogo = { id: string; nombre: string };

export async function listarCategoriasGasto(): Promise<ItemCatalogo[]> {
  return [...(await sql<ItemCatalogo[]>`SELECT id, nombre FROM categorias_gasto ORDER BY nombre COLLATE "C"`)];
}

export async function listarPagadores(): Promise<ItemCatalogo[]> {
  return [...(await sql<ItemCatalogo[]>`SELECT id, nombre FROM pagadores ORDER BY nombre COLLATE "C"`)];
}

async function crearItemCatalogo(tabla: "categorias_gasto" | "pagadores", nombre: string, etiqueta: string): Promise<ItemCatalogo> {
  const texto = nombre.trim();
  if (!texto) throw new Error(`Escribí el nombre de ${etiqueta}.`);
  const existente = tabla === "categorias_gasto"
    ? await sql<ItemCatalogo[]>`SELECT id, nombre FROM categorias_gasto WHERE lower(nombre) = lower(${texto})`
    : await sql<ItemCatalogo[]>`SELECT id, nombre FROM pagadores WHERE lower(nombre) = lower(${texto})`;
  if (existente[0]) throw new Error(`Ya existe ${etiqueta} "${existente[0].nombre}".`);
  const item = { id: crypto.randomUUID(), nombre: texto };
  if (tabla === "categorias_gasto") {
    await sql`INSERT INTO categorias_gasto (id, nombre) VALUES (${item.id}, ${item.nombre})`;
  } else {
    await sql`INSERT INTO pagadores (id, nombre) VALUES (${item.id}, ${item.nombre})`;
  }
  return item;
}

export function crearCategoriaGasto(nombre: string): Promise<ItemCatalogo> {
  return crearItemCatalogo("categorias_gasto", nombre, "la categoría");
}

export function crearPagador(nombre: string): Promise<ItemCatalogo> {
  return crearItemCatalogo("pagadores", nombre, "el pagador");
}

const CAJAS_PAGADORAS = ["Alpodox", "ALP", "Tienda Nube"] as const;

function esPagadorFijo(nombre: string): boolean {
  return CAJAS_PAGADORAS.some((caja) => caja === nombre);
}

async function itemCatalogoPorId(tabla: "categorias_gasto" | "pagadores", id: string): Promise<ItemCatalogo | undefined> {
  const filas = tabla === "categorias_gasto"
    ? await sql<ItemCatalogo[]>`SELECT id, nombre FROM categorias_gasto WHERE id = ${id}`
    : await sql<ItemCatalogo[]>`SELECT id, nombre FROM pagadores WHERE id = ${id}`;
  return filas[0];
}

export async function actualizarCategoriaGasto(id: string, nombre: string): Promise<ItemCatalogo> {
  return renombrarItemCatalogo("categorias_gasto", id, nombre, "la categoría");
}

export async function actualizarPagador(id: string, nombre: string): Promise<ItemCatalogo> {
  const actual = await itemCatalogoPorId("pagadores", id);
  if (actual && esPagadorFijo(actual.nombre)) throw new Error(`${actual.nombre} no se puede renombrar.`);
  return renombrarItemCatalogo("pagadores", id, nombre, "el pagador");
}

async function renombrarItemCatalogo(
  tabla: "categorias_gasto" | "pagadores",
  id: string,
  nombre: string,
  etiqueta: string,
): Promise<ItemCatalogo> {
  const actual = await itemCatalogoPorId(tabla, id);
  if (!actual) throw new Error(`No se encontró ${etiqueta}.`);
  const texto = nombre.trim();
  if (!texto) throw new Error(`Escribí el nombre de ${etiqueta}.`);
  const duplicado = tabla === "categorias_gasto"
    ? await sql<ItemCatalogo[]>`SELECT id, nombre FROM categorias_gasto WHERE lower(nombre) = lower(${texto}) AND id <> ${id}`
    : await sql<ItemCatalogo[]>`SELECT id, nombre FROM pagadores WHERE lower(nombre) = lower(${texto}) AND id <> ${id}`;
  if (duplicado[0]) throw new Error(`Ya existe ${etiqueta} "${duplicado[0].nombre}".`);
  if (tabla === "categorias_gasto") {
    await sql`UPDATE categorias_gasto SET nombre = ${texto} WHERE id = ${id}`;
    await sql`UPDATE gastos SET categoria = ${texto} WHERE categoria = ${actual.nombre}`;
  } else {
    await sql`UPDATE pagadores SET nombre = ${texto} WHERE id = ${id}`;
    await sql`UPDATE gastos SET pagado_por = ${texto} WHERE pagado_por = ${actual.nombre}`;
  }
  return { id, nombre: texto };
}

export async function eliminarCategoriaGasto(id: string): Promise<void> {
  const actual = await itemCatalogoPorId("categorias_gasto", id);
  if (!actual) throw new Error("No se encontró la categoría.");
  const [{ n }] = await sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM gastos WHERE categoria = ${actual.nombre}`;
  if (n > 0) throw new Error(`"${actual.nombre}" está en ${n} gasto${n === 1 ? "" : "s"}. No se puede borrar.`);
  await sql`DELETE FROM categorias_gasto WHERE id = ${id}`;
}

export async function eliminarPagador(id: string): Promise<void> {
  const actual = await itemCatalogoPorId("pagadores", id);
  if (!actual) throw new Error("No se encontró el pagador.");
  if (esPagadorFijo(actual.nombre)) throw new Error(`${actual.nombre} no se puede borrar.`);
  const [{ n }] = await sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM gastos WHERE pagado_por = ${actual.nombre}`;
  if (n > 0) throw new Error(`"${actual.nombre}" está en ${n} gasto${n === 1 ? "" : "s"}. No se puede borrar.`);
  const [{ usadas }] = await sql<{ usadas: number }[]>`SELECT COUNT(*)::int AS usadas FROM devoluciones WHERE cuenta = ${actual.nombre}`;
  if (usadas > 0) throw new Error(`"${actual.nombre}" está en ${usadas} devolución${usadas === 1 ? "" : "es"}. No se puede borrar.`);
  await sql`DELETE FROM pagadores WHERE id = ${id}`;
}

export async function renombrarProveedor(id: string, nombre: string): Promise<Proveedor> {
  const [registro] = await sql<Proveedor[]>`SELECT id, nombre FROM proveedores WHERE id = ${id} AND NOT eliminado`;
  if (!registro) throw new Error("No se encontró el proveedor.");
  const texto = nombre.trim();
  if (!texto) throw new Error("Escribí el nombre del proveedor.");
  if (texto.toLowerCase() === PROVEEDOR_SIN_ASIGNAR.toLowerCase()) {
    throw new Error(`"${PROVEEDOR_SIN_ASIGNAR}" no se puede usar.`);
  }
  const existente = await proveedorPorNombre(texto);
  if (existente && existente.id !== id && !existente.eliminado) throw new Error(`Ya existe el proveedor "${existente.nombre}".`);
  if (existente && existente.id !== id) {
    throw new Error(`"${existente.nombre}" está oculto. Volvé a crearlo con ese nombre para recuperarlo.`);
  }
  await sql`UPDATE proveedores SET nombre = ${texto} WHERE id = ${id}`;
  return { id, nombre: texto };
}

function textoContacto(valor: unknown): string | null {
  const texto = String(valor ?? "").trim();
  return texto || null;
}

function tarjetaContacto(valor: unknown): boolean | null {
  if (valor === true || valor === "si") return true;
  if (valor === false || valor === "no") return false;
  return null;
}

export async function guardarContactoProveedor(id: string, entrada: ContactoProveedor): Promise<Proveedor> {
  const [registro] = await sql<Proveedor[]>`SELECT id, nombre FROM proveedores WHERE id = ${id} AND NOT eliminado`;
  if (!registro) throw new Error("No se encontró el proveedor.");
  const contacto: ContactoProveedor = {
    mail: textoContacto(entrada.mail),
    telefono: textoContacto(entrada.telefono),
    whatsapp: textoContacto(entrada.whatsapp),
    montoMinimo: textoContacto(entrada.montoMinimo),
    aceptaTarjeta: tarjetaContacto(entrada.aceptaTarjeta),
    tiempoEnvio: textoContacto(entrada.tiempoEnvio),
    zona: textoContacto(entrada.zona),
  };
  const [guardado] = await sql<Proveedor[]>`
    UPDATE proveedores SET
      mail = ${contacto.mail},
      telefono = ${contacto.telefono},
      whatsapp = ${contacto.whatsapp},
      monto_minimo = ${contacto.montoMinimo},
      acepta_tarjeta = ${contacto.aceptaTarjeta},
      tiempo_envio = ${contacto.tiempoEnvio},
      zona = ${contacto.zona}
    WHERE id = ${id}
    RETURNING id, nombre, mail, telefono, whatsapp, monto_minimo, acepta_tarjeta, tiempo_envio, zona`;
  return guardado;
}

function modoConcepto(valor: string): ModoConceptoFabricacion {
  if (valor === "prorrateo" || valor === "pote") return valor;
  if (valor === "envase") return "envase";
  throw new Error("Elegí cómo se aplica el concepto.");
}

function etiquetaModo(modo: ModoConceptoFabricacion): string {
  if (modo === "prorrateo") return "se reparte entre todos los potes";
  if (modo === "pote") return "es el envase";
  return "aplica a un envase";
}

export async function listarConceptosFabricacion(): Promise<ConceptoFabricacion[]> {
  const filas = await sql<ConceptoFabricacion[]>`SELECT id, nombre, modo FROM conceptos_fabricacion ORDER BY nombre COLLATE "C"`;
  return filas.map((fila) => ({ ...fila, modo: modoConcepto(fila.modo) }));
}

async function reescribirDescripcionesFabricacion(conceptoId: string | null, presentacionId: string | null): Promise<void> {
  const filas = await sql<{ gastoId: string; nombre: string; modo: string; cantidadDiscos: number | null }[]>`
    SELECT gf.gasto_id, c.nombre, c.modo, pr.cantidad_discos
    FROM gastos_fabricacion gf
    JOIN conceptos_fabricacion c ON c.id = gf.concepto_id
    LEFT JOIN presentaciones pr ON pr.id = gf.presentacion_id
    WHERE gf.gasto_id IS NOT NULL
      AND (${conceptoId}::text IS NULL OR gf.concepto_id = ${conceptoId})
      AND (${presentacionId}::text IS NULL OR gf.presentacion_id = ${presentacionId})`;
  for (const fila of filas) {
    const descripcion = textoGastoFabricacion(fila.nombre, fila.modo, fila.cantidadDiscos === null ? null : Number(fila.cantidadDiscos));
    await sql`UPDATE gastos SET descripcion = ${descripcion} WHERE id = ${fila.gastoId}`;
  }
}

export async function crearConceptoFabricacion(nombre: string, modo: string): Promise<ConceptoFabricacion> {
  const texto = nombre.trim();
  if (!texto) throw new Error("Escribí el nombre del concepto.");
  const aplicado = modoConcepto(modo);
  const [duplicado] = await sql<{ nombre: string }[]>`SELECT nombre FROM conceptos_fabricacion WHERE lower(nombre) = lower(${texto})`;
  if (duplicado) throw new Error(`Ya existe el concepto "${duplicado.nombre}".`);
  const item: ConceptoFabricacion = { id: crypto.randomUUID(), nombre: texto, modo: aplicado };
  await sql`INSERT INTO conceptos_fabricacion (id, nombre, modo) VALUES (${item.id}, ${item.nombre}, ${item.modo})`;
  return item;
}

export async function actualizarConceptoFabricacion(id: string, nombre: string, modo: string): Promise<ConceptoFabricacion> {
  const [actual] = await sql<ConceptoFabricacion[]>`SELECT id, nombre, modo FROM conceptos_fabricacion WHERE id = ${id}`;
  if (!actual) throw new Error("No se encontró el concepto.");
  const texto = nombre.trim();
  if (!texto) throw new Error("Escribí el nombre del concepto.");
  const aplicado = modoConcepto(modo);
  const [duplicado] = await sql<{ nombre: string }[]>`
    SELECT nombre FROM conceptos_fabricacion WHERE lower(nombre) = lower(${texto}) AND id <> ${id}`;
  if (duplicado) throw new Error(`Ya existe el concepto "${duplicado.nombre}".`);
  if (aplicado !== actual.modo) {
    const [sinEnvase] = await sql`SELECT 1 FROM gastos_fabricacion WHERE concepto_id = ${id} AND presentacion_id IS NULL LIMIT 1`;
    if (aplicado !== "prorrateo" && sinEnvase) {
      throw new Error(`"${actual.nombre}" tiene gastos sin envase. No se puede pasar a «${etiquetaModo(aplicado)}».`);
    }
    if (aplicado === "prorrateo") {
      await sql`UPDATE gastos_fabricacion SET presentacion_id = NULL, reparto = 'prorrateo', base_envase = false WHERE concepto_id = ${id}`;
    } else {
      await sql`
        UPDATE gastos_fabricacion
        SET reparto = 'unidad', base_envase = ${aplicado === "pote"}
        WHERE concepto_id = ${id}`;
    }
  }
  await sql`UPDATE conceptos_fabricacion SET nombre = ${texto}, modo = ${aplicado} WHERE id = ${id}`;
  await sql`UPDATE gastos_fabricacion SET concepto = ${texto} WHERE concepto_id = ${id}`;
  await reescribirDescripcionesFabricacion(id, null);
  return { id, nombre: texto, modo: aplicado };
}

export async function eliminarConceptoFabricacion(id: string): Promise<void> {
  const [actual] = await sql<ConceptoFabricacion[]>`SELECT id, nombre, modo FROM conceptos_fabricacion WHERE id = ${id}`;
  if (!actual) throw new Error("No se encontró el concepto.");
  const [uso] = await sql`SELECT 1 FROM gastos_fabricacion WHERE concepto_id = ${id} LIMIT 1`;
  if (uso) throw new Error(`"${actual.nombre}" se usa en gastos de fabricación. No se puede borrar.`);
  await sql`DELETE FROM conceptos_fabricacion WHERE id = ${id}`;
}

export async function crearPresentacion(nombre: string, cantidadDiscos: number): Promise<Presentacion> {
  const texto = nombre.trim();
  if (!texto) throw new Error("Escribí el nombre de la presentación.");
  if (!Number.isInteger(cantidadDiscos) || cantidadDiscos < 1) throw new Error("La cantidad de discos tiene que ser un entero mayor a 0.");
  const [duplicado] = await sql<{ nombre: string }[]>`SELECT nombre FROM presentaciones WHERE lower(nombre) = lower(${texto})`;
  if (duplicado) throw new Error(`Ya existe la presentación "${duplicado.nombre}".`);
  const item: Presentacion = { id: crypto.randomUUID(), nombre: texto, cantidadDiscos };
  await sql`INSERT INTO presentaciones (id, nombre, cantidad_discos) VALUES (${item.id}, ${item.nombre}, ${item.cantidadDiscos})`;
  return item;
}

export async function actualizarPresentacion(id: string, nombre: string, cantidadDiscos: number): Promise<Presentacion> {
  const [actual] = await sql<Presentacion[]>`SELECT id, nombre, cantidad_discos FROM presentaciones WHERE id = ${id}`;
  if (!actual) throw new Error("No se encontró la presentación.");
  const texto = nombre.trim();
  if (!texto) throw new Error("Escribí el nombre de la presentación.");
  if (!Number.isInteger(cantidadDiscos) || cantidadDiscos < 1) throw new Error("La cantidad de discos tiene que ser un entero mayor a 0.");
  const [duplicado] = await sql<{ nombre: string }[]>`
    SELECT nombre FROM presentaciones WHERE lower(nombre) = lower(${texto}) AND id <> ${id}`;
  if (duplicado) throw new Error(`Ya existe la presentación "${duplicado.nombre}".`);
  await sql`UPDATE presentaciones SET nombre = ${texto}, cantidad_discos = ${cantidadDiscos} WHERE id = ${id}`;
  await reescribirDescripcionesFabricacion(null, id);
  return { id, nombre: texto, cantidadDiscos };
}

export async function eliminarPresentacion(id: string): Promise<void> {
  const [actual] = await sql<Presentacion[]>`SELECT id, nombre, cantidad_discos FROM presentaciones WHERE id = ${id}`;
  if (!actual) throw new Error("No se encontró la presentación.");
  const [uso] = await sql`
    SELECT 1 FROM discos WHERE presentacion_id = ${id}
    UNION ALL
    SELECT 1 FROM costos_fabricacion WHERE presentacion_id = ${id}
    UNION ALL
    SELECT 1 FROM gastos_fabricacion WHERE presentacion_id = ${id}
    LIMIT 1`;
  if (uso) throw new Error(`"${actual.nombre}" se usa en fabricación. No se puede borrar.`);
  await sql`DELETE FROM presentaciones WHERE id = ${id}`;
}

async function nombreDeCatalogo(tabla: "categorias_gasto" | "pagadores", nombre: string, etiqueta: string): Promise<string> {
  const texto = nombre.trim();
  if (!texto) throw new Error(`${etiqueta} es obligatorio.`);
  const filas = tabla === "categorias_gasto"
    ? await sql<ItemCatalogo[]>`SELECT id, nombre FROM categorias_gasto WHERE lower(nombre) = lower(${texto})`
    : await sql<ItemCatalogo[]>`SELECT id, nombre FROM pagadores WHERE lower(nombre) = lower(${texto})`;
  if (!filas[0]) throw new Error(`${etiqueta} "${texto}" no está en el catálogo.`);
  return filas[0].nombre;
}

async function gastoDeCatalogo(gasto: GastoInput): Promise<GastoInput> {
  return {
    ...gasto,
    categoria: await nombreDeCatalogo("categorias_gasto", gasto.categoria, "La categoría"),
    descripcion: gasto.descripcion.trim(),
    pagadoPor: await nombreDeCatalogo("pagadores", gasto.pagadoPor, "Pagado por"),
  };
}

export async function crearGasto(gasto: GastoInput): Promise<void> {
  const datos = await gastoDeCatalogo(gasto);
  const total = datos.cantidad * datos.precio;
  await sql`
    INSERT INTO gastos (id, fecha, categoria, descripcion, cantidad, precio, pagado_por, total)
    VALUES (${crypto.randomUUID()}, ${datos.fecha}, ${datos.categoria}, ${datos.descripcion},
      ${datos.cantidad}, ${datos.precio}, ${datos.pagadoPor}, ${total})`;
}

const DESDE_DEVOLUCION = "2026-12-10";

function esCajaPagadora(nombre: string): boolean {
  return CAJAS_PAGADORAS.some((caja) => caja === nombre);
}

function cuentaDeCaja(valor: string): string {
  const cuenta = valor.trim();
  if (!esCajaPagadora(cuenta)) throw new Error("La cuenta tiene que ser Alpodox, ALP o Tienda Nube.");
  return cuenta;
}

function generaDeuda(fecha: string, pagadoPor: string): boolean {
  return fecha >= DESDE_DEVOLUCION && !esCajaPagadora(pagadoPor);
}

async function devueltoDe(gastoId: string): Promise<number> {
  const [fila] = await sql<{ devuelto: number }[]>`
    SELECT COALESCE(SUM(monto), 0)::float8 AS devuelto FROM devoluciones WHERE gasto_id = ${gastoId}`;
  return Number(fila?.devuelto ?? 0);
}

async function exigirTotalCubreDevoluciones(gastoId: string, total: number): Promise<void> {
  const devuelto = await devueltoDe(gastoId);
  if (devuelto - total > 0.009) throw new Error("El total quedaría por debajo de lo ya devuelto.");
}

async function exigirSinDevoluciones(gastoId: string): Promise<void> {
  const devuelto = await devueltoDe(gastoId);
  if (devuelto > 0.009) throw new Error("Este gasto tiene devoluciones anotadas. No se puede quitar mientras haya plata devuelta.");
}

async function exigirPersonaSiHayDevoluciones(gastoId: string, pagadoPor: string): Promise<void> {
  if (!esCajaPagadora(pagadoPor)) return;
  const devuelto = await devueltoDe(gastoId);
  if (devuelto > 0.009) throw new Error("Hay devoluciones anotadas. Quien pagó tiene que seguir siendo una persona.");
}

export async function listarDevoluciones(gastoId: string): Promise<Devolucion[]> {
  const [gasto] = await sql`SELECT id FROM gastos WHERE id = ${gastoId}`;
  if (!gasto) throw new Error("No se encontró el gasto.");
  return [...(await sql<Devolucion[]>`
    SELECT id, fecha, monto::float8 AS monto, nota, cuenta
    FROM devoluciones WHERE gasto_id = ${gastoId}
    ORDER BY fecha, orden`)];
}

export async function listarTodasDevoluciones(): Promise<DevolucionConsulta[]> {
  return [...(await sql<DevolucionConsulta[]>`
    SELECT d.id, d.gasto_id, d.fecha, d.monto::float8 AS monto, d.nota, d.cuenta,
      g.fecha AS fecha_gasto, g.descripcion, g.pagado_por, g.total::float8 AS total
    FROM devoluciones d
    JOIN gastos g ON g.id = d.gasto_id
    ORDER BY d.fecha DESC, d.orden DESC`)];
}

export async function crearDevolucion(gastoId: string, fecha: string, monto: number, nota: string, cuenta: string): Promise<void> {
  const [gasto] = await sql<{ pagadoPor: string; total: number; fecha: string }[]>`
    SELECT pagado_por, total::float8 AS total, fecha FROM gastos WHERE id = ${gastoId}`;
  if (!gasto) throw new Error("No se encontró el gasto.");
  if (!generaDeuda(gasto.fecha, gasto.pagadoPor)) throw new Error("Este gasto no tiene plata para devolver.");
  if (monto < 0) throw new Error("El monto tiene que ser un número mayor o igual a 0.");
  const caja = cuentaDeCaja(cuenta);
  const devuelto = await devueltoDe(gastoId);
  if (devuelto + monto - Number(gasto.total) > 0.009) throw new Error("La suma de las devoluciones no puede pasar el total del gasto.");
  await sql`
    INSERT INTO devoluciones (id, gasto_id, fecha, monto, nota, cuenta)
    VALUES (${crypto.randomUUID()}, ${gastoId}, ${fecha}, ${monto}, ${nota.trim()}, ${caja})`;
}

export async function actualizarDevolucion(gastoId: string, devolucionId: string, fecha: string, monto: number, nota: string, cuenta: string): Promise<void> {
  const [actual] = await sql<{ monto: number }[]>`
    SELECT monto::float8 AS monto FROM devoluciones WHERE id = ${devolucionId} AND gasto_id = ${gastoId}`;
  if (!actual) throw new Error("No se encontró la devolución.");
  const [gasto] = await sql<{ total: number }[]>`SELECT total::float8 AS total FROM gastos WHERE id = ${gastoId}`;
  if (!gasto) throw new Error("No se encontró el gasto.");
  if (monto < 0) throw new Error("El monto tiene que ser un número mayor o igual a 0.");
  const caja = cuentaDeCaja(cuenta);
  const devuelto = await devueltoDe(gastoId);
  const suma = devuelto - Number(actual.monto) + monto;
  if (suma - Number(gasto.total) > 0.009) throw new Error("La suma de las devoluciones no puede pasar el total del gasto.");
  await sql`
    UPDATE devoluciones SET fecha = ${fecha}, monto = ${monto}, nota = ${nota.trim()}, cuenta = ${caja}
    WHERE id = ${devolucionId}`;
}

const SOCIOS_GANANCIA = ["Cecilia", "Ricardo", "Leandro"] as const;

function personaDeSocio(valor: string): string {
  const persona = valor.trim();
  if (!SOCIOS_GANANCIA.some((socio) => socio === persona)) {
    throw new Error("La persona tiene que ser Cecilia, Ricardo o Leandro.");
  }
  return persona;
}

function montoDeGanancia(monto: number): number {
  if (!Number.isFinite(monto) || monto <= 0) throw new Error("El monto tiene que ser un número mayor a 0.");
  return monto;
}

export async function listarGanancias(): Promise<Ganancia[]> {
  return [...(await sql<Ganancia[]>`
    SELECT id, fecha, persona, monto::float8 AS monto, cuenta, nota
    FROM ganancias
    ORDER BY fecha DESC, orden DESC`)];
}

export async function crearGanancia(datos: GananciaInput): Promise<void> {
  const persona = personaDeSocio(datos.persona);
  const caja = cuentaDeCaja(datos.cuenta);
  const monto = montoDeGanancia(datos.monto);
  await sql`
    INSERT INTO ganancias (id, fecha, persona, monto, cuenta, nota)
    VALUES (${crypto.randomUUID()}, ${datos.fecha}, ${persona}, ${monto}, ${caja}, ${datos.nota.trim()})`;
}

export async function actualizarGanancia(id: string, datos: GananciaInput): Promise<void> {
  const [actual] = await sql<{ id: string }[]>`SELECT id FROM ganancias WHERE id = ${id}`;
  if (!actual) throw new Error("No se encontró la ganancia.");
  const persona = personaDeSocio(datos.persona);
  const caja = cuentaDeCaja(datos.cuenta);
  const monto = montoDeGanancia(datos.monto);
  await sql`
    UPDATE ganancias SET fecha = ${datos.fecha}, persona = ${persona}, monto = ${monto}, cuenta = ${caja}, nota = ${datos.nota.trim()}
    WHERE id = ${id}`;
}

export async function actualizarGasto(id: string, gasto: GastoInput): Promise<void> {
  const datos = await gastoDeCatalogo(gasto);
  const [actual] = await sql<{ proveedorId: string | null; fecha: string }[]>`
    SELECT proveedor_id, fecha FROM gastos WHERE id = ${id}`;
  if (!actual) throw new Error("No se encontró el gasto.");
  await exigirPersonaSiHayDevoluciones(id, datos.pagadoPor);
  if (actual.proveedorId) {
    await sql`
      UPDATE gastos SET categoria = ${datos.categoria}, descripcion = ${datos.descripcion}, pagado_por = ${datos.pagadoPor}
      WHERE id = ${id}`;
    await reflejarGastoDelDia(actual.proveedorId, actual.fecha);
    return;
  }
  const total = datos.cantidad * datos.precio;
  await exigirTotalCubreDevoluciones(id, total);
  await sql`
    UPDATE gastos SET fecha = ${datos.fecha}, categoria = ${datos.categoria}, descripcion = ${datos.descripcion},
      cantidad = ${datos.cantidad}, precio = ${datos.precio}, pagado_por = ${datos.pagadoPor}, total = ${total}
    WHERE id = ${id}`;
}

export async function eliminarGasto(id: string): Promise<void> {
  const [actual] = await sql<{ proveedorId: string | null }[]>`SELECT proveedor_id FROM gastos WHERE id = ${id}`;
  if (!actual) throw new Error("No se encontró el gasto.");
  if (actual.proveedorId) throw new Error("Este gasto sale de una compra. Se borra al quitar esa compra.");
  const [insumo] = await sql`SELECT 1 FROM gastos_fabricacion WHERE gasto_id = ${id} LIMIT 1`;
  if (insumo) throw new Error("Este gasto sale de un insumo. Se borra al quitarlo en el detalle de fabricación.");
  await sql`DELETE FROM gastos WHERE id = ${id}`;
}

async function productoDePublicacion(id: string): Promise<string> {
  const [actual] = await sql<{ productoId: string }[]>`SELECT producto_id FROM publicaciones WHERE id = ${id}`;
  if (!actual) throw new Error("No se encontró la publicación.");
  return actual.productoId;
}

export async function actualizarPublicacion(id: string, publicacion: PublicacionInput): Promise<string> {
  const productoId = await productoDePublicacion(id);
  const numero = normalizarNumeroPublicacion(publicacion.numeroPublicacion);
  if (!numero) throw new Error("Escribí el número de publicación.");
  const [otro] = await sql`SELECT id FROM publicaciones WHERE numero_publicacion = ${numero} AND id <> ${id}`;
  if (otro) throw new Error(`El número ${numero} ya está cargado.`);
  await sql`
    UPDATE publicaciones SET cuenta = ${publicacion.cuenta}, numero_publicacion = ${numero}, titulo = ${publicacion.titulo.trim()},
      unidades_por_paquete_venta = ${publicacion.unidadesPorPaqueteVenta}, precio_publicado = ${publicacion.precioPublicado},
      total_recibido = ${publicacion.totalRecibido}
    WHERE id = ${id}`;
  return productoId;
}

export async function eliminarPublicacion(id: string): Promise<string> {
  const productoId = await productoDePublicacion(id);
  await sql`DELETE FROM publicaciones WHERE id = ${id}`;
  return productoId;
}

export async function subirImagen(archivo: Express.Multer.File): Promise<string> {
  const ext = path.extname(archivo.originalname).toLowerCase() || ".jpg";
  const nombre = `${crypto.randomUUID()}${ext}`;
  const { error } = await storage.from(BUCKET_IMAGENES).upload(nombre, archivo.buffer, { contentType: archivo.mimetype });
  if (error) throw new Error(`No se pudo guardar la foto: ${error.message}`);
  return nombre;
}

export async function borrarImagen(nombre: string): Promise<void> {
  await storage.from(BUCKET_IMAGENES).remove([nombre]);
}

export function urlImagen(nombre: string): string {
  return storage.from(BUCKET_IMAGENES).getPublicUrl(nombre).data.publicUrl;
}

const TIPOS_FACTURA = new Map([
  ["application/pdf", ".pdf"],
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

export function extensionFactura(archivo: Express.Multer.File): string | null {
  return TIPOS_FACTURA.get(archivo.mimetype) ?? null;
}

function nombreFacturaSeguro(original: string, extension: string): string {
  const base = path.basename(original, path.extname(original)).replace(/[^\w.\-áéíóúüñÁÉÍÓÚÜÑ ]+/g, "").trim().slice(0, 60);
  return `${base || "factura"}${extension}`;
}

async function borrarFacturaArchivo(ruta: string): Promise<void> {
  await storage.from(BUCKET_FACTURAS).remove([ruta]);
}

async function diaDeCompra(nombreProveedor: string, fecha: string): Promise<{ proveedorId: string; facturaPath: string | null; carritoPath: string | null }> {
  const registro = await proveedorPorNombre(nombreProveedor);
  if (!registro) throw new Error("No se encontró el proveedor.");
  if (!(await hayMovimientoDia(registro.id, fecha))) throw new Error("Esa fecha no tiene compras de este proveedor.");
  const [fila] = await sql<{ facturaPath: string | null; carritoPath: string | null }[]>`
    SELECT factura_path, carrito_path FROM envios_compra WHERE proveedor_id = ${registro.id} AND fecha = ${fecha}`;
  return { proveedorId: registro.id, facturaPath: fila?.facturaPath ?? null, carritoPath: fila?.carritoPath ?? null };
}

async function hayMovimientoDia(proveedorId: string, fecha: string): Promise<boolean> {
  const [hay] = await sql`
    SELECT 1 FROM compras WHERE proveedor_id = ${proveedorId} AND fecha = ${fecha}
    UNION ALL
    SELECT 1 FROM gastos_fabricacion WHERE proveedor_id = ${proveedorId} AND fecha = ${fecha}
    LIMIT 1`;
  return Boolean(hay);
}

async function limpiarDiaSinLineas(proveedorId: string, fecha: string): Promise<void> {
  if (await hayMovimientoDia(proveedorId, fecha)) return;
  const [fila] = await sql<{ facturaPath: string | null; carritoPath: string | null }[]>`
    SELECT factura_path, carrito_path FROM envios_compra WHERE proveedor_id = ${proveedorId} AND fecha = ${fecha}`;
  await sql`DELETE FROM envios_compra WHERE proveedor_id = ${proveedorId} AND fecha = ${fecha}`;
  if (fila?.facturaPath) await borrarFacturaArchivo(fila.facturaPath);
  if (fila?.carritoPath) await borrarFacturaArchivo(fila.carritoPath);
}

export async function guardarFacturaDia(nombreProveedor: string, fecha: string, archivo: Express.Multer.File): Promise<void> {
  const extension = extensionFactura(archivo);
  if (!extension) throw new Error("La factura tiene que ser PDF, JPEG, PNG o WebP.");
  const dia = await diaDeCompra(nombreProveedor, fecha);
  const ruta = `${dia.proveedorId}/${fecha}/${crypto.randomUUID()}-${nombreFacturaSeguro(archivo.originalname, extension)}`;
  const { error } = await storage.from(BUCKET_FACTURAS).upload(ruta, archivo.buffer, { contentType: archivo.mimetype });
  if (error) throw new Error(`No se pudo guardar la factura: ${error.message}`);
  await sql`
    INSERT INTO envios_compra (id, proveedor_id, fecha, costo, descuento, factura_path)
    VALUES (${crypto.randomUUID()}, ${dia.proveedorId}, ${fecha}, 0, 0, ${ruta})
    ON CONFLICT (proveedor_id, fecha) DO UPDATE SET factura_path = excluded.factura_path`;
  if (dia.facturaPath && dia.facturaPath !== ruta) await borrarFacturaArchivo(dia.facturaPath);
}

export async function quitarFacturaDia(nombreProveedor: string, fecha: string): Promise<void> {
  const dia = await diaDeCompra(nombreProveedor, fecha);
  if (!dia.facturaPath) return;
  await sql`
    UPDATE envios_compra SET factura_path = NULL
    WHERE proveedor_id = ${dia.proveedorId} AND fecha = ${fecha}`;
  await borrarFacturaArchivo(dia.facturaPath);
  await sql`
    DELETE FROM envios_compra
    WHERE proveedor_id = ${dia.proveedorId} AND fecha = ${fecha}
      AND costo = 0 AND descuento = 0 AND factura_path IS NULL AND carrito_path IS NULL AND a_nombre_de IS NULL`;
}

const TIPOS_IMAGEN = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

export async function guardarCarritoDia(nombreProveedor: string, fecha: string, archivo: Express.Multer.File): Promise<void> {
  const extension = TIPOS_IMAGEN.get(archivo.mimetype);
  if (!extension) throw new Error("El carrito tiene que ser una imagen JPEG, PNG o WebP.");
  const dia = await diaDeCompra(nombreProveedor, fecha);
  const ruta = `${dia.proveedorId}/${fecha}/carrito-${crypto.randomUUID()}-${nombreFacturaSeguro(archivo.originalname, extension)}`;
  const { error } = await storage.from(BUCKET_FACTURAS).upload(ruta, archivo.buffer, { contentType: archivo.mimetype });
  if (error) throw new Error(`No se pudo guardar la foto del carrito: ${error.message}`);
  await sql`
    INSERT INTO envios_compra (id, proveedor_id, fecha, costo, descuento, carrito_path)
    VALUES (${crypto.randomUUID()}, ${dia.proveedorId}, ${fecha}, 0, 0, ${ruta})
    ON CONFLICT (proveedor_id, fecha) DO UPDATE SET carrito_path = excluded.carrito_path`;
  if (dia.carritoPath && dia.carritoPath !== ruta) await borrarFacturaArchivo(dia.carritoPath);
}

export async function quitarCarritoDia(nombreProveedor: string, fecha: string): Promise<void> {
  const dia = await diaDeCompra(nombreProveedor, fecha);
  if (!dia.carritoPath) return;
  await sql`
    UPDATE envios_compra SET carrito_path = NULL
    WHERE proveedor_id = ${dia.proveedorId} AND fecha = ${fecha}`;
  await borrarFacturaArchivo(dia.carritoPath);
  await sql`
    DELETE FROM envios_compra
    WHERE proveedor_id = ${dia.proveedorId} AND fecha = ${fecha}
      AND costo = 0 AND descuento = 0 AND factura_path IS NULL AND carrito_path IS NULL AND a_nombre_de IS NULL`;
}

export async function leerCarritoDia(nombreProveedor: string, fecha: string): Promise<{ datos: Buffer; tipo: string; nombre: string }> {
  const dia = await diaDeCompra(nombreProveedor, fecha);
  if (!dia.carritoPath) throw new Error("Esta compra no tiene foto del carrito.");
  return leerArchivoFactura(dia.carritoPath);
}

function nombreVisibleFactura(ruta: string): string {
  return path.basename(ruta).replace(/^[0-9a-f-]{36}-/i, "") || "factura";
}

async function leerArchivoFactura(ruta: string): Promise<{ datos: Buffer; tipo: string; nombre: string }> {
  const { data, error } = await storage.from(BUCKET_FACTURAS).download(ruta);
  if (error || !data) throw new Error("No se pudo abrir la factura.");
  const nombre = nombreVisibleFactura(ruta);
  const extension = path.extname(nombre).toLowerCase();
  const tipo = [...TIPOS_FACTURA.entries()].find(([, ext]) => ext === extension)?.[0] ?? "application/octet-stream";
  return { datos: Buffer.from(await data.arrayBuffer()), tipo, nombre };
}

export async function leerFacturaDia(nombreProveedor: string, fecha: string): Promise<{ datos: Buffer; tipo: string; nombre: string }> {
  const dia = await diaDeCompra(nombreProveedor, fecha);
  if (!dia.facturaPath) throw new Error("Esta compra no tiene factura.");
  return leerArchivoFactura(dia.facturaPath);
}

export async function guardarFacturaGastoFabricacion(id: string, archivo: Express.Multer.File): Promise<void> {
  const extension = extensionFactura(archivo);
  if (!extension) throw new Error("La factura tiene que ser PDF, JPEG, PNG o WebP.");
  const [fila] = await sql<{ facturaPath: string | null }[]>`
    SELECT factura_path FROM gastos_fabricacion WHERE id = ${id}`;
  if (!fila) throw new Error("No se encontró el gasto.");
  const ruta = `fabricacion/${id}/${crypto.randomUUID()}-${nombreFacturaSeguro(archivo.originalname, extension)}`;
  const { error } = await storage.from(BUCKET_FACTURAS).upload(ruta, archivo.buffer, { contentType: archivo.mimetype });
  if (error) throw new Error(`No se pudo guardar la factura: ${error.message}`);
  await sql`UPDATE gastos_fabricacion SET factura_path = ${ruta} WHERE id = ${id}`;
  if (fila.facturaPath && fila.facturaPath !== ruta) await borrarFacturaArchivo(fila.facturaPath);
}

export async function quitarFacturaGastoFabricacion(id: string): Promise<void> {
  const [fila] = await sql<{ facturaPath: string | null }[]>`
    SELECT factura_path FROM gastos_fabricacion WHERE id = ${id}`;
  if (!fila) throw new Error("No se encontró el gasto.");
  if (!fila.facturaPath) return;
  await sql`UPDATE gastos_fabricacion SET factura_path = NULL WHERE id = ${id}`;
  await borrarFacturaArchivo(fila.facturaPath);
}

export async function leerFacturaGastoFabricacion(id: string): Promise<{ datos: Buffer; tipo: string; nombre: string }> {
  const [fila] = await sql<{ facturaPath: string | null }[]>`
    SELECT factura_path FROM gastos_fabricacion WHERE id = ${id}`;
  if (!fila?.facturaPath) throw new Error("Este gasto no tiene factura.");
  return leerArchivoFactura(fila.facturaPath);
}

const pesosFactura = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 });
const cantidadFactura = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

const SIN_NOMBRE_FACTURA = new Set(["alpodox", "alp", "entre los 3"]);

async function personaDeFactura(valor: unknown): Promise<string | null> {
  const texto = String(valor ?? "").trim();
  if (!texto) return null;
  if (SIN_NOMBRE_FACTURA.has(texto.toLowerCase())) throw new Error("Esa opción no va a nombre de la factura.");
  const [pagador] = await sql<{ nombre: string }[]>`SELECT nombre FROM pagadores WHERE lower(nombre) = lower(${texto})`;
  if (!pagador) throw new Error("Elegí una persona del catálogo.");
  return pagador.nombre;
}

export async function guardarNombreFacturaCompra(nombreProveedor: string, fecha: string, valor: unknown): Promise<void> {
  const dia = await diaDeCompra(nombreProveedor, fecha);
  const nombre = await personaDeFactura(valor);
  await sql`
    INSERT INTO envios_compra (id, proveedor_id, fecha, costo, descuento, a_nombre_de)
    VALUES (${crypto.randomUUID()}, ${dia.proveedorId}, ${fecha}, 0, 0, ${nombre})
    ON CONFLICT (proveedor_id, fecha) DO UPDATE SET a_nombre_de = excluded.a_nombre_de`;
}

export async function guardarNombreFacturaFabricacion(id: string, valor: unknown): Promise<void> {
  const nombre = await personaDeFactura(valor);
  const resultado = await sql`UPDATE gastos_fabricacion SET a_nombre_de = ${nombre} WHERE id = ${id}`;
  if (resultado.count === 0) throw new Error("No se encontró el gasto de fabricación.");
}

export async function listarFacturas(): Promise<FacturaAdjunta[]> {
  const compras = await sql<{ id: string; fecha: string; proveedor: string; detalle: string; facturaPath: string | null; carritoPath: string | null; aNombreDe: string | null; mercaderia: number; envio: number; descuento: number }[]>`
    SELECT p.nombre || '|' || d.fecha AS id, d.fecha, p.nombre AS proveedor,
           COALESCE(g.descripcion, 'Compra') AS detalle, e.factura_path, e.carrito_path, e.a_nombre_de,
           (
             COALESCE((SELECT SUM(c.cantidad_paquetes * c.costo_por_paquete) FROM compras c WHERE c.proveedor_id = d.proveedor_id AND c.fecha = d.fecha), 0)
             + COALESCE((SELECT SUM(gf.costo_total) FROM gastos_fabricacion gf WHERE gf.proveedor_id = d.proveedor_id AND gf.fecha = d.fecha), 0)
           ) AS mercaderia,
           COALESCE(e.costo, 0) AS envio, COALESCE(e.descuento, 0) AS descuento
    FROM (SELECT DISTINCT proveedor_id, fecha FROM compras) d
    JOIN proveedores p ON p.id = d.proveedor_id
    LEFT JOIN envios_compra e ON e.proveedor_id = d.proveedor_id AND e.fecha = d.fecha
    LEFT JOIN LATERAL (
      SELECT descripcion FROM gastos
      WHERE proveedor_id = d.proveedor_id AND fecha = d.fecha
      ORDER BY id
      LIMIT 1
    ) g ON true`;
  const fabricacion = await sql<{ id: string; fecha: string; proveedor: string; concepto: string; modo: string; cantidadDiscos: number | null; cantidad: number; costoTotal: number; facturaPath: string | null; aNombreDe: string | null }[]>`
    SELECT g.id, g.fecha, COALESCE(p.nombre, '') AS proveedor, COALESCE(c.nombre, g.concepto) AS concepto,
           COALESCE(c.modo, g.reparto) AS modo, pr.cantidad_discos, g.cantidad, g.costo_total, g.factura_path, g.a_nombre_de
    FROM gastos_fabricacion g
    LEFT JOIN proveedores p ON p.id = g.proveedor_id
    LEFT JOIN conceptos_fabricacion c ON c.id = g.concepto_id
    LEFT JOIN presentaciones pr ON pr.id = g.presentacion_id`;
  const filas: FacturaAdjunta[] = [
    ...compras.map((fila) => ({
      id: fila.id,
      clase: "compra" as const,
      fecha: fila.fecha,
      proveedor: fila.proveedor,
      detalle: fila.detalle,
      total: Number(fila.mercaderia) - Number(fila.descuento) + Number(fila.envio),
      aNombreDe: fila.aNombreDe,
      tieneFactura: Boolean(fila.facturaPath),
      nombreFactura: fila.facturaPath ? nombreVisibleFactura(fila.facturaPath) : null,
      tieneCarrito: Boolean(fila.carritoPath),
      nombreCarrito: fila.carritoPath ? nombreVisibleFactura(fila.carritoPath) : null,
    })),
    ...fabricacion.map((fila) => {
      const nombre = textoGastoFabricacion(fila.concepto, fila.modo, fila.cantidadDiscos === null ? null : Number(fila.cantidadDiscos));
      const cantidad = Number(fila.cantidad);
      const costo = Number(fila.costoTotal);
      return {
        id: fila.id,
        clase: "fabricacion" as const,
        fecha: fila.fecha,
        proveedor: fila.proveedor,
        detalle: `${nombre}: ${cantidadFactura.format(cantidad)}, por ${pesosFactura.format(costo)}`,
        total: costo,
        aNombreDe: fila.aNombreDe,
        tieneFactura: Boolean(fila.facturaPath),
        nombreFactura: fila.facturaPath ? nombreVisibleFactura(fila.facturaPath) : null,
        tieneCarrito: false,
        nombreCarrito: null,
      };
    }),
  ];
  filas.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.detalle.localeCompare(b.detalle, "es"));
  return filas;
}

