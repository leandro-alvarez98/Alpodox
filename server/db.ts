import path from "node:path";
import { costoBase, costoTotal, costoUnitarioPromedio, ganancia, relacionGanancia, totalInvertido, unidadesDeCompra } from "./calculos.js";
import { BUCKET_FACTURAS, BUCKET_IMAGENES, sql, storage } from "./conexion.js";
import type { BloqueProveedor, Compra, CompraInput, CostoFabricacion, CostoFabricacionInput, CuentaMl, DetalleFabricacion, DetalleProducto, Estadisticas, FilaCompraProveedor, FilaDashboard, FilaEstadistica, FilaPublicacionDetalle, Gasto, GastoInput, FilaCatalogo, NuevoProducto, NuevoProductoFabricacion, OrigenProducto, Presentacion, Producto, ProductoParaCompra, Proveedor, ProveedorResumen, Publicacion, PublicacionInput, ResumenDashboard, VistaProveedor } from "./types.js";

const PROVEEDOR_SIN_ASIGNAR = "Sin asignar";
const ETIQUETA_FABRICACION_PROPIA = "Fabricación propia";

type FilaProducto = Pick<Producto, "id" | "nombre" | "detalle" | "imagen" | "origen">;

function normalizarOrigen(valor: unknown): OrigenProducto {
  return String(valor ?? "").trim() === "fabricacion" ? "fabricacion" : "compra";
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

/** Costo por disco de cada producto de fabricación: total del envase dividido por la cantidad de discos. */
async function costoPorUnidadFabricacion(): Promise<Map<string, number>> {
  const filas = await sql<{ productoId: string; cantidadDiscos: number; total: number }[]>`
    SELECT d.producto_id, pr.cantidad_discos,
           COALESCE((SELECT SUM(cf.costo) FROM costos_fabricacion cf WHERE cf.presentacion_id = pr.id), 0) AS total
    FROM discos d JOIN presentaciones pr ON pr.id = d.presentacion_id`;
  return new Map(filas.map((fila) => [fila.productoId, fila.cantidadDiscos > 0 ? fila.total / fila.cantidadDiscos : 0]));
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

type AjusteDia = { costo: number; descuento: number; facturaPath: string | null };

async function ajustesPorProveedor(proveedorId: string): Promise<Map<string, AjusteDia>> {
  const filas = await sql<{ fecha: string; costo: number; descuento: number; facturaPath: string | null }[]>`
    SELECT fecha, costo, descuento, factura_path FROM envios_compra WHERE proveedor_id = ${proveedorId}`;
  return new Map(filas.map((fila) => [fila.fecha, { costo: Number(fila.costo), descuento: Number(fila.descuento), facturaPath: fila.facturaPath }]));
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
  const [hayCompra] = await sql`
    SELECT 1 FROM compras WHERE proveedor_id = ${registro.id} AND fecha = ${fecha} LIMIT 1`;
  if (!hayCompra) throw new Error("Esa fecha no tiene compras de este proveedor.");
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
      SELECT id, nombre FROM proveedores
      WHERE NOT eliminado AND lower(nombre) <> lower(${PROVEEDOR_SIN_ASIGNAR})
      ORDER BY lower(nombre) COLLATE "C"`,
    sql<{ proveedorId: string; fecha: string; cantidadPaquetes: number; costoPorPaquete: number }[]>`
      SELECT proveedor_id, fecha, cantidad_paquetes, costo_por_paquete FROM compras`,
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

function publicacionPrincipal(lista: Publicacion[]): Publicacion | undefined {
  if (lista.length === 0) return undefined;
  const alpodox = lista.filter((item) => normalizarCuenta(item.cuenta) === "Alpodox");
  const pool = alpodox.length > 0 ? alpodox : lista;
  return [...pool].sort((a, b) => a.unidadesPorPaqueteVenta - b.unidadesPorPaqueteVenta)[0];
}

export async function catalogoPublico(): Promise<FilaCatalogo[]> {
  const [listaProductos, listaPublicaciones] = await Promise.all([
    sql<FilaProducto[]>`SELECT id, nombre, detalle, imagen, origen FROM productos WHERE NOT eliminado`,
    sql<Pick<Publicacion, "productoId" | "cuenta" | "unidadesPorPaqueteVenta" | "precioPublicado">[]>`
      SELECT producto_id, cuenta, unidades_por_paquete_venta, precio_publicado FROM publicaciones`,
  ]);
  const filas: FilaCatalogo[] = listaProductos.map((producto) => {
    const pubs = listaPublicaciones.filter((item) => item.productoId === producto.id);
    const principal = publicacionPrincipal(pubs as Publicacion[]);
    return {
      id: producto.id,
      nombre: producto.nombre,
      detalle: producto.detalle,
      origen: normalizarOrigen(producto.origen),
      imagen: producto.imagen,
      precioPublicado: principal ? principal.precioPublicado : null,
      unidades: principal ? principal.unidadesPorPaqueteVenta : null,
    };
  });
  filas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return filas;
}

/** Solo el archivo de foto de un producto activo. No abre facturas ni otros buckets. */
export async function urlFotoCatalogo(archivo: string): Promise<string | null> {
  if (!/^[\w.-]+$/.test(archivo)) return null;
  const [fila] = await sql<{ imagen: string }[]>`
    SELECT imagen FROM productos WHERE imagen = ${archivo} AND NOT eliminado LIMIT 1`;
  if (!fila) return null;
  return urlImagen(archivo);
}

export async function resumen(): Promise<ResumenDashboard> {
  const [listaProductos, listaPublicaciones, listaCompras, costoFabricacion, proveedores] = await Promise.all([
    sql<FilaProducto[]>`SELECT id, nombre, detalle, imagen, origen FROM productos WHERE NOT eliminado`,
    listarPublicaciones(),
    listarCompras(),
    costoPorUnidadFabricacion(),
    listarProveedoresResumen(),
  ]);
  const filas: FilaDashboard[] = [];

  for (const producto of listaProductos) {
    const origen = normalizarOrigen(producto.origen);
    const pubs = listaPublicaciones.filter((item) => item.productoId === producto.id);
    const comprasProducto = listaCompras.filter((compra) => compra.productoId === producto.id);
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
      titulo: principal?.titulo.trim() || "—",
      costoPorUnidad,
      costoPaqueteVenta: base,
      ganancia: gananciaPublicacion,
      relacion: principal ? relacionGanancia(gananciaPublicacion, base) : 0,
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
    proveedores: proveedores.map((item) => item.nombre),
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

export async function crearProducto(input: NuevoProducto, imagen: string | null): Promise<void> {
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
    await tx`INSERT INTO compras ${tx(compras)}`;
    await tx`INSERT INTO publicaciones ${tx(publicaciones)}`;
  });
  const dias = new Set(compras.map((compra) => `${compra.proveedorId}|${compra.fecha}`));
  for (const dia of dias) {
    const corte = dia.indexOf("|");
    await reflejarGastoDelDia(dia.slice(0, corte), dia.slice(corte + 1));
  }
}

export async function crearProductoFabricacion(input: NuevoProductoFabricacion, imagen: string | null): Promise<void> {
  await validarNumerosPublicacion(input.publicaciones);
  const presentacion = await presentacionPorId(input.presentacionId);
  if (!presentacion) throw new Error("Elegí un envase válido.");
  const productoId = crypto.randomUUID();
  const publicaciones = filasNuevasPublicacion(productoId, input.publicaciones);

  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO productos (id, nombre, detalle, imagen, origen)
      VALUES (${productoId}, ${input.nombre.trim()}, ${input.detalle.trim()}, ${imagen}, 'fabricacion')`;
    await tx`
      INSERT INTO discos (producto_id, grano, diametro_mm, presentacion_id)
      VALUES (${productoId}, ${input.grano}, ${input.diametroMm}, ${presentacion.id})`;
    await tx`INSERT INTO publicaciones ${tx(publicaciones)}`;
  });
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
  return {
    ...producto,
    origen,
    compras: lista,
    publicaciones: filasPublicacion(publicaciones, costoPorUnidad),
    unidadesTotales: lista.reduce((suma, compra) => suma + compra.unidadesTotales, 0),
    totalInvertido: lista.reduce((suma, compra) => suma + compra.costoTotal, 0),
    costoPaqueteVenta: principal ? costoBase(costoPorUnidad, principal.unidadesPorPaqueteVenta) : 0,
  };
}

type FilaFabricacion = FilaProducto & { grano: number; diametroMm: number; presentacionId: string; presentacionNombre: string; cantidadDiscos: number };

export async function detalleFabricacion(id: string): Promise<DetalleFabricacion | null> {
  const [[fila], publicaciones] = await Promise.all([
    sql<FilaFabricacion[]>`
      SELECT p.id, p.nombre, p.detalle, p.imagen, p.origen, d.grano, d.diametro_mm, d.presentacion_id,
             pr.nombre AS presentacion_nombre, pr.cantidad_discos
      FROM productos p
      JOIN discos d ON d.producto_id = p.id
      JOIN presentaciones pr ON pr.id = d.presentacion_id
      WHERE p.id = ${id} AND NOT p.eliminado`,
    publicacionesDeProducto(id),
  ]);
  if (!fila || normalizarOrigen(fila.origen) !== "fabricacion") return null;
  const presentacion: Presentacion = { id: fila.presentacionId, nombre: fila.presentacionNombre, cantidadDiscos: fila.cantidadDiscos };
  const costos = await costosDePresentacion(presentacion.id);
  const costoFabricacion = costos.reduce((suma, item) => suma + item.costo, 0);
  const costoPorUnidad = presentacion.cantidadDiscos > 0 ? costoFabricacion / presentacion.cantidadDiscos : 0;
  return {
    id: fila.id,
    nombre: fila.nombre,
    detalle: fila.detalle,
    imagen: fila.imagen,
    origen: "fabricacion",
    grano: fila.grano,
    diametroMm: fila.diametroMm,
    presentacion,
    costoFabricacion,
    costoPorUnidad,
    costos,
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

export async function eliminarProducto(id: string): Promise<void> {
  const resultado = await sql`UPDATE productos SET eliminado = true WHERE id = ${id} AND NOT eliminado`;
  if (resultado.count === 0) throw new Error("No se encontró el producto.");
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
    sql<(Pick<Producto, "id" | "nombre" | "detalle"> & { eliminado: boolean })[]>`
      SELECT id, nombre, detalle, eliminado FROM productos`,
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
    };
    const grupo = porFecha.get(compra.fecha) ?? [];
    grupo.push(fila);
    porFecha.set(compra.fecha, grupo);
  }

  const bloques: BloqueProveedor[] = [...porFecha.entries()]
    .map(([fecha, filas]) => {
      const ajuste = ajustes.get(fecha) ?? { costo: 0, descuento: 0, facturaPath: null };
      const mercaderia = filas.reduce((suma, fila) => suma + fila.costoTotal, 0);
      return {
        fecha,
        filas,
        envio: ajuste.costo,
        descuento: ajuste.descuento,
        total: mercaderia - ajuste.descuento + ajuste.costo,
        tieneFactura: Boolean(ajuste.facturaPath),
        nombreFactura: ajuste.facturaPath ? path.basename(ajuste.facturaPath) : null,
      };
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha));

  return {
    proveedor: registro.nombre,
    bloques,
    cantidadCompras: bloques.length,
    totalInvertido: totalInvertido(lista) + totalAjustesEnFechas(ajustes, porFecha.keys()),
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
  const [{ n }] = await sql<{ n: number }[]>`
    SELECT COUNT(*)::int AS n FROM compras WHERE producto_id = ${productoId} AND id <> ${id}`;
  if (n === 0) throw new Error("El producto tiene que conservar al menos una compra.");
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
  const [hay] = await sql`SELECT 1 FROM compras WHERE proveedor_id = ${registro.id} AND fecha = ${fecha} LIMIT 1`;
  if (!hay) throw new Error("Esa fecha no tiene compras de este proveedor.");
  const [destino] = await sql`
    SELECT 1 FROM compras WHERE proveedor_id = ${registro.id} AND fecha = ${fechaNueva} LIMIT 1`;
  if (destino) throw new Error("Esa fecha ya tiene una compra de este proveedor.");
  const [envioDestino] = await sql`
    SELECT 1 FROM envios_compra WHERE proveedor_id = ${registro.id} AND fecha = ${fechaNueva} LIMIT 1`;
  if (envioDestino) throw new Error("Esa fecha ya tiene una compra de este proveedor.");
  await sql`UPDATE compras SET fecha = ${fechaNueva} WHERE proveedor_id = ${registro.id} AND fecha = ${fecha}`;
  await sql`UPDATE envios_compra SET fecha = ${fechaNueva} WHERE proveedor_id = ${registro.id} AND fecha = ${fecha}`;
  await reflejarGastoDelDia(registro.id, fecha);
  await reflejarGastoDelDia(registro.id, fechaNueva);
}

export async function eliminarDiaCompra(nombre: string, fecha: string): Promise<void> {
  const registro = await proveedorPorNombre(nombre);
  if (!registro) throw new Error("No se encontró el proveedor.");
  const [hay] = await sql`SELECT 1 FROM compras WHERE proveedor_id = ${registro.id} AND fecha = ${fecha} LIMIT 1`;
  if (!hay) throw new Error("Esa fecha no tiene compras de este proveedor.");
  const huerfanos = await sql<{ nombre: string }[]>`
    SELECT p.nombre FROM productos p
    WHERE p.id IN (SELECT producto_id FROM compras WHERE proveedor_id = ${registro.id} AND fecha = ${fecha})
      AND NOT EXISTS (
        SELECT 1 FROM compras c
        WHERE c.producto_id = p.id AND NOT (c.proveedor_id = ${registro.id} AND c.fecha = ${fecha})
      )
    ORDER BY p.nombre`;
  if (huerfanos.length > 0) {
    throw new Error(`No se puede eliminar: ${huerfanos.map((fila) => fila.nombre).join(", ")} se quedaría sin compras.`);
  }
  await sql`DELETE FROM compras WHERE proveedor_id = ${registro.id} AND fecha = ${fecha}`;
  await limpiarDiaSinLineas(registro.id, fecha);
  await reflejarGastoDelDia(registro.id, fecha);
}

export async function catalogoCompraProveedor(nombre: string): Promise<ProductoParaCompra[]> {
  const registro = await proveedorPorNombre(nombre);
  if (!registro) throw new Error("No se encontró el proveedor.");
  const filas = await sql<ProductoParaCompra[]>`
    SELECT p.id, p.nombre, p.detalle, p.imagen,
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
  const [hayLineas] = await sql`SELECT 1 FROM compras WHERE proveedor_id = ${proveedorId} AND fecha = ${fecha} LIMIT 1`;
  if (!hayLineas) {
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
    SELECT g.id, g.fecha, g.categoria, g.descripcion, g.cantidad, g.precio, g.pagado_por, g.total, g.proveedor_id, p.nombre AS proveedor
    FROM gastos g
    LEFT JOIN proveedores p ON p.id = g.proveedor_id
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

const PAGADOR_FIJO = "Alpodox";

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
  if (actual?.nombre === PAGADOR_FIJO) throw new Error(`${PAGADOR_FIJO} no se puede renombrar.`);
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
  if (actual.nombre === PAGADOR_FIJO) throw new Error(`${PAGADOR_FIJO} no se puede borrar.`);
  const [{ n }] = await sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM gastos WHERE pagado_por = ${actual.nombre}`;
  if (n > 0) throw new Error(`"${actual.nombre}" está en ${n} gasto${n === 1 ? "" : "s"}. No se puede borrar.`);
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
  return { id, nombre: texto, cantidadDiscos };
}

export async function eliminarPresentacion(id: string): Promise<void> {
  const [actual] = await sql<Presentacion[]>`SELECT id, nombre, cantidad_discos FROM presentaciones WHERE id = ${id}`;
  if (!actual) throw new Error("No se encontró la presentación.");
  const [uso] = await sql`
    SELECT 1 FROM discos WHERE presentacion_id = ${id}
    UNION ALL
    SELECT 1 FROM costos_fabricacion WHERE presentacion_id = ${id}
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

export async function actualizarGasto(id: string, gasto: GastoInput): Promise<void> {
  const datos = await gastoDeCatalogo(gasto);
  const [actual] = await sql<{ proveedorId: string | null; fecha: string }[]>`
    SELECT proveedor_id, fecha FROM gastos WHERE id = ${id}`;
  if (!actual) throw new Error("No se encontró el gasto.");
  if (actual.proveedorId) {
    await sql`
      UPDATE gastos SET categoria = ${datos.categoria}, descripcion = ${datos.descripcion}, pagado_por = ${datos.pagadoPor}
      WHERE id = ${id}`;
    await reflejarGastoDelDia(actual.proveedorId, actual.fecha);
    return;
  }
  const total = datos.cantidad * datos.precio;
  await sql`
    UPDATE gastos SET fecha = ${datos.fecha}, categoria = ${datos.categoria}, descripcion = ${datos.descripcion},
      cantidad = ${datos.cantidad}, precio = ${datos.precio}, pagado_por = ${datos.pagadoPor}, total = ${total}
    WHERE id = ${id}`;
}

export async function eliminarGasto(id: string): Promise<void> {
  const [actual] = await sql<{ proveedorId: string | null }[]>`SELECT proveedor_id FROM gastos WHERE id = ${id}`;
  if (!actual) throw new Error("No se encontró el gasto.");
  if (actual.proveedorId) throw new Error("Este gasto sale de una compra. Se borra al quitar esa compra.");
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

async function diaDeCompra(nombreProveedor: string, fecha: string): Promise<{ proveedorId: string; facturaPath: string | null }> {
  const registro = await proveedorPorNombre(nombreProveedor);
  if (!registro) throw new Error("No se encontró el proveedor.");
  const [hayCompra] = await sql`
    SELECT 1 FROM compras WHERE proveedor_id = ${registro.id} AND fecha = ${fecha} LIMIT 1`;
  if (!hayCompra) throw new Error("Esa fecha no tiene compras de este proveedor.");
  const [fila] = await sql<{ facturaPath: string | null }[]>`
    SELECT factura_path FROM envios_compra WHERE proveedor_id = ${registro.id} AND fecha = ${fecha}`;
  return { proveedorId: registro.id, facturaPath: fila?.facturaPath ?? null };
}

async function limpiarDiaSinLineas(proveedorId: string, fecha: string): Promise<void> {
  const [hay] = await sql`SELECT 1 FROM compras WHERE proveedor_id = ${proveedorId} AND fecha = ${fecha} LIMIT 1`;
  if (hay) return;
  const [fila] = await sql<{ facturaPath: string | null }[]>`
    SELECT factura_path FROM envios_compra WHERE proveedor_id = ${proveedorId} AND fecha = ${fecha}`;
  await sql`DELETE FROM envios_compra WHERE proveedor_id = ${proveedorId} AND fecha = ${fecha}`;
  if (fila?.facturaPath) await borrarFacturaArchivo(fila.facturaPath);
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
    WHERE proveedor_id = ${dia.proveedorId} AND fecha = ${fecha} AND costo = 0 AND descuento = 0 AND factura_path IS NULL`;
}

export async function leerFacturaDia(nombreProveedor: string, fecha: string): Promise<{ datos: Buffer; tipo: string; nombre: string }> {
  const dia = await diaDeCompra(nombreProveedor, fecha);
  if (!dia.facturaPath) throw new Error("Esta compra no tiene factura.");
  const { data, error } = await storage.from(BUCKET_FACTURAS).download(dia.facturaPath);
  if (error || !data) throw new Error("No se pudo abrir la factura.");
  const nombre = path.basename(dia.facturaPath).replace(/^[0-9a-f-]{36}-/i, "") || "factura";
  const extension = path.extname(nombre).toLowerCase();
  const tipo = [...TIPOS_FACTURA.entries()].find(([, ext]) => ext === extension)?.[0] ?? "application/octet-stream";
  return { datos: Buffer.from(await data.arrayBuffer()), tipo, nombre };
}

