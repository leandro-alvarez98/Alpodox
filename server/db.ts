import path from "node:path";
import { costoTotal, costoUnitarioPromedio, ganancia, relacionGanancia, totalInvertido, unidadesDeCompra } from "./calculos.js";
import { BUCKET_IMAGENES, sql, storage } from "./conexion.js";
import type { BloqueProveedor, Compra, CompraInput, CostoFabricacion, CostoFabricacionInput, CuentaMl, DetalleFabricacion, DetalleProducto, FilaCompraProveedor, FilaDashboard, FilaPublicacionDetalle, Gasto, GastoInput, NuevoProducto, NuevoProductoFabricacion, OrigenProducto, Presentacion, Producto, Proveedor, ProveedorResumen, Publicacion, PublicacionInput, ResumenDashboard, VistaProveedor } from "./types.js";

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
  const [fila] = await sql<Proveedor[]>`SELECT id, nombre FROM proveedores WHERE lower(nombre) = lower(${nombre.trim()})`;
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

async function enviosPorProveedor(proveedorId: string): Promise<Map<string, number>> {
  const filas = await sql<{ fecha: string; costo: number }[]>`
    SELECT fecha, costo FROM envios_compra WHERE proveedor_id = ${proveedorId}`;
  return new Map(filas.map((fila) => [fila.fecha, fila.costo]));
}

function totalEnviosEnFechas(envios: Map<string, number>, fechas: Iterable<string>): number {
  let suma = 0;
  for (const fecha of fechas) suma += envios.get(fecha) ?? 0;
  return suma;
}

export async function guardarEnvioCompra(nombreProveedor: string, fecha: string, costo: number): Promise<void> {
  const registro = await proveedorPorNombre(nombreProveedor);
  if (!registro) throw new Error("No se encontró el proveedor.");
  if (!Number.isFinite(costo) || costo < 0) throw new Error("El envío tiene que ser un número mayor o igual a 0.");
  const [hayCompra] = await sql`
    SELECT 1 FROM compras WHERE proveedor_id = ${registro.id} AND fecha = ${fecha} LIMIT 1`;
  if (!hayCompra) throw new Error("Esa fecha no tiene compras de este proveedor.");
  if (costo === 0) {
    await sql`DELETE FROM envios_compra WHERE proveedor_id = ${registro.id} AND fecha = ${fecha}`;
    return;
  }
  await sql`
    INSERT INTO envios_compra (id, proveedor_id, fecha, costo)
    VALUES (${crypto.randomUUID()}, ${registro.id}, ${fecha}, ${costo})
    ON CONFLICT (proveedor_id, fecha) DO UPDATE SET costo = excluded.costo`;
}

export async function listarProveedoresResumen(): Promise<ProveedorResumen[]> {
  const [catalogo, todas, envios] = await Promise.all([
    sql<Proveedor[]>`
      SELECT id, nombre FROM proveedores
      WHERE lower(nombre) <> lower(${PROVEEDOR_SIN_ASIGNAR})
      ORDER BY lower(nombre) COLLATE "C"`,
    sql<{ proveedorId: string; fecha: string; cantidadPaquetes: number; costoPorPaquete: number }[]>`
      SELECT proveedor_id, fecha, cantidad_paquetes, costo_por_paquete FROM compras`,
    sql<{ proveedorId: string; fecha: string; costo: number }[]>`
      SELECT proveedor_id, fecha, costo FROM envios_compra`,
  ]);
  return catalogo.map((proveedor) => {
    const comprasProveedor = todas.filter((compra) => compra.proveedorId === proveedor.id);
    const fechas = new Set(comprasProveedor.map((compra) => compra.fecha));
    const enviosProveedor = new Map(
      envios.filter((envio) => envio.proveedorId === proveedor.id).map((envio) => [envio.fecha, envio.costo]),
    );
    return {
      id: proveedor.id,
      nombre: proveedor.nombre,
      cantidadCompras: comprasProveedor.length,
      totalInvertido: totalInvertido(comprasProveedor) + totalEnviosEnFechas(enviosProveedor, fechas),
    };
  });
}

export async function crearProveedor(nombre: string): Promise<Proveedor> {
  const texto = nombre.trim();
  if (!texto) throw new Error("Escribí el nombre del proveedor.");
  if (texto.toLowerCase() === PROVEEDOR_SIN_ASIGNAR.toLowerCase()) {
    throw new Error(`"${PROVEEDOR_SIN_ASIGNAR}" no se puede dar de alta.`);
  }
  if (await proveedorPorNombre(texto)) throw new Error(`Ya existe el proveedor "${texto}".`);
  const proveedor: Proveedor = { id: crypto.randomUUID(), nombre: texto };
  await sql`INSERT INTO proveedores (id, nombre) VALUES (${proveedor.id}, ${proveedor.nombre})`;
  return proveedor;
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
      titulo: principal?.titulo ?? "—",
      costoPorUnidad,
      costoPaqueteVenta: base,
      ganancia: gananciaPublicacion,
      relacion: principal ? relacionGanancia(gananciaPublicacion, base) : 0,
    });
  }

  filas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  const idsActivos = new Set(listaProductos.map((p) => p.id));

  return {
    cantidadProductos: listaProductos.length,
    cantidadPublicaciones: listaPublicaciones.filter((p) => idsActivos.has(p.productoId)).length,
    totalInvertido: totalInvertido(listaCompras.filter((c) => idsActivos.has(c.productoId))),
    filas,
    proveedores: proveedores.map((item) => item.nombre),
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
  return {
    ...producto,
    origen,
    compras: lista,
    publicaciones: filasPublicacion(publicaciones, costoPorUnidad),
    unidadesTotales: lista.reduce((suma, compra) => suma + compra.unidadesTotales, 0),
    totalInvertido: lista.reduce((suma, compra) => suma + compra.costoTotal, 0),
    precioPromedio: costoPorUnidad,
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

  const [lista, envios, listaPublicaciones, productos] = await Promise.all([
    listarCompras({ proveedorId: registro.id }),
    enviosPorProveedor(registro.id),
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
      const envio = envios.get(fecha) ?? 0;
      const mercaderia = filas.reduce((suma, fila) => suma + fila.costoTotal, 0);
      return { fecha, filas, envio, total: mercaderia + envio };
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha));

  return {
    proveedor: registro.nombre,
    bloques,
    cantidadCompras: lista.length,
    totalInvertido: totalInvertido(lista) + totalEnviosEnFechas(envios, porFecha.keys()),
  };
}

async function productoDeCompra(id: string): Promise<string> {
  const [actual] = await sql<{ productoId: string }[]>`SELECT producto_id FROM compras WHERE id = ${id}`;
  if (!actual) throw new Error("No se encontró la compra.");
  return actual.productoId;
}

export async function actualizarCompra(id: string, compra: CompraInput): Promise<string> {
  const productoId = await productoDeCompra(id);
  const proveedorId = await resolverProveedorIdParaCompra(compra.proveedor);
  await sql`
    UPDATE compras SET fecha = ${compra.fecha}, proveedor_id = ${proveedorId}, unidades_por_paquete = ${compra.unidadesPorPaquete},
      cantidad_paquetes = ${compra.cantidadPaquetes}, costo_por_paquete = ${compra.costoPorPaquete}
    WHERE id = ${id}`;
  return productoId;
}

export async function eliminarCompra(id: string): Promise<string> {
  const productoId = await productoDeCompra(id);
  const [{ n }] = await sql<{ n: number }[]>`
    SELECT COUNT(*)::int AS n FROM compras WHERE producto_id = ${productoId} AND id <> ${id}`;
  if (n === 0) throw new Error("El producto tiene que conservar al menos una compra.");
  await sql`DELETE FROM compras WHERE id = ${id}`;
  return productoId;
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
}

export async function agregarPublicacion(productoId: string, publicacion: PublicacionInput): Promise<void> {
  if (!(await productoActivo(productoId))) throw new Error("No se encontró el producto.");
  await validarNumerosPublicacion([publicacion]);
  if (!normalizarNumeroPublicacion(publicacion.numeroPublicacion)) throw new Error("Escribí el número de publicación.");
  await sql`INSERT INTO publicaciones ${sql(filasNuevasPublicacion(productoId, [publicacion]))}`;
}

export async function listarGastos(): Promise<Gasto[]> {
  return [...(await sql<Gasto[]>`
    SELECT id, fecha, categoria, descripcion, cantidad, precio, pagado_por, total FROM gastos ORDER BY fecha DESC, orden DESC`)];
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
  const total = datos.cantidad * datos.precio;
  const resultado = await sql`
    UPDATE gastos SET fecha = ${datos.fecha}, categoria = ${datos.categoria}, descripcion = ${datos.descripcion},
      cantidad = ${datos.cantidad}, precio = ${datos.precio}, pagado_por = ${datos.pagadoPor}, total = ${total}
    WHERE id = ${id}`;
  if (resultado.count === 0) throw new Error("No se encontró el gasto.");
}

export async function eliminarGasto(id: string): Promise<void> {
  const resultado = await sql`DELETE FROM gastos WHERE id = ${id}`;
  if (resultado.count === 0) throw new Error("No se encontró el gasto.");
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

