import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { costoTotal, costoUnitarioPromedio, ganancia, relacionGanancia, totalInvertido, unidadesDeCompra } from "./calculos.js";
import { proveedorDedales } from "./proveedor-dedales.js";
import type { BloqueProveedor, Compra, CompraInput, CostoFabricacion, CostoFabricacionInput, CuentaMl, DetalleFabricacion, DetalleProducto, FilaCompraProveedor, FilaDashboard, FilaPublicacionDetalle, Gasto, GastoInput, NuevoProducto, NuevoProductoFabricacion, OrigenProducto, Presentacion, Producto, Proveedor, ProveedorResumen, Publicacion, PublicacionInput, ResumenDashboard, VistaProveedor } from "./types.js";

const root = path.resolve(import.meta.dirname, "..");
export const dataDir = path.join(root, "data");
export const imagenesDir = path.join(dataDir, "imagenes");
export const etiquetasDir = path.join(dataDir, "etiquetas");
const dbPath = path.join(dataDir, "alpodox.db");

const SEED_PROVEEDORES = [
  "Temu",
  "AliExpress",
  "Shein",
  "Halfsock",
  "Mega Cuper",
  "Mega Super",
  "Mercado Libre",
  "Fabricación propia",
];

const PROVEEDOR_SIN_ASIGNAR = "Sin asignar";
const ETIQUETA_FABRICACION_PROPIA = "Fabricación propia";

const SQL_COMPRAS_JOIN =
  `SELECT c.id, c.productoId, c.fecha, p.nombre AS proveedor, c.unidadesPorPaquete, c.cantidadPaquetes, c.costoPorPaquete
   FROM compras c
   INNER JOIN proveedores p ON p.id = c.proveedorId`;

let db: DatabaseSync;

export function initDb(): void {
  fs.mkdirSync(imagenesDir, { recursive: true });
  fs.mkdirSync(etiquetasDir, { recursive: true });
  db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS productos (
      id TEXT PRIMARY KEY,
      proveedor TEXT NOT NULL,
      nombre TEXT NOT NULL,
      detalle TEXT NOT NULL DEFAULT '',
      imagen TEXT
    );
    CREATE TABLE IF NOT EXISTS publicaciones (
      id TEXT PRIMARY KEY,
      productoId TEXT NOT NULL REFERENCES productos(id),
      numeroPublicacion TEXT UNIQUE,
      titulo TEXT NOT NULL,
      unidadesPorPaqueteVenta REAL NOT NULL,
      precioPublicado REAL NOT NULL,
      totalRecibido REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS compras (
      id TEXT PRIMARY KEY,
      productoId TEXT NOT NULL REFERENCES productos(id),
      fecha TEXT NOT NULL,
      unidadesPorPaquete REAL NOT NULL,
      cantidadPaquetes REAL NOT NULL,
      costoPorPaquete REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS gastos (
      id TEXT PRIMARY KEY,
      fecha TEXT NOT NULL,
      categoria TEXT NOT NULL,
      descripcion TEXT NOT NULL,
      cantidad REAL,
      precio REAL,
      pagadoPor TEXT,
      total REAL
    );
  `);
  asegurarColumna("compras", "proveedor", "TEXT NOT NULL DEFAULT 'Sin asignar'");
  asegurarColumna("publicaciones", "cuenta", "TEXT NOT NULL DEFAULT 'Alpodox'");
  permitirNumeroVacio();
  asegurarColumna("productos", "eliminado", "INTEGER NOT NULL DEFAULT 0");
  repararDatos();
  migrarProveedores();
  asegurarEnviosCompra();
  migrarNumerosPublicacionSinPrefijo();
  migrarFabricacion();
  sembrarDiscos();
  sincronizarDedales();
}

function migrarFabricacion(): void {
  asegurarColumna("productos", "origen", "TEXT NOT NULL DEFAULT 'compra'");
  db.exec(`UPDATE productos SET origen = 'compra' WHERE origen IS NULL OR TRIM(origen) = ''`);
  db.exec(`
    CREATE TABLE IF NOT EXISTS presentaciones (
      id TEXT PRIMARY KEY,
      nombre TEXT NOT NULL COLLATE NOCASE UNIQUE,
      cantidadDiscos INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS costos_fabricacion (
      id TEXT PRIMARY KEY,
      presentacionId TEXT NOT NULL REFERENCES presentaciones(id) ON DELETE CASCADE,
      concepto TEXT NOT NULL,
      costo REAL NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS discos (
      productoId TEXT PRIMARY KEY REFERENCES productos(id) ON DELETE CASCADE,
      grano INTEGER NOT NULL,
      diametroMm REAL NOT NULL,
      presentacionId TEXT NOT NULL REFERENCES presentaciones(id)
    );
  `);
  db.exec(`UPDATE productos SET origen = 'fabricacion' WHERE id IN (SELECT productoId FROM discos)`);
}

function normalizarOrigen(valor: unknown): OrigenProducto {
  return String(valor ?? "").trim() === "fabricacion" ? "fabricacion" : "compra";
}

function presentacionPorId(id: string): Presentacion | undefined {
  const fila = db
    .prepare(`SELECT id, nombre, cantidadDiscos FROM presentaciones WHERE id = ?`)
    .get(id) as { id: string; nombre: string; cantidadDiscos: number } | undefined;
  if (!fila) return undefined;
  return { id: fila.id, nombre: fila.nombre, cantidadDiscos: Number(fila.cantidadDiscos) };
}

function presentacionPorNombre(nombre: string): Presentacion | undefined {
  const fila = db
    .prepare(`SELECT id, nombre, cantidadDiscos FROM presentaciones WHERE nombre = ? COLLATE NOCASE`)
    .get(nombre.trim()) as { id: string; nombre: string; cantidadDiscos: number } | undefined;
  if (!fila) return undefined;
  return { id: fila.id, nombre: fila.nombre, cantidadDiscos: Number(fila.cantidadDiscos) };
}

export function listarPresentaciones(): Presentacion[] {
  const filas = db
    .prepare(`SELECT id, nombre, cantidadDiscos FROM presentaciones ORDER BY cantidadDiscos DESC, nombre`)
    .all() as { id: string; nombre: string; cantidadDiscos: number }[];
  return filas.map((fila) => ({ id: fila.id, nombre: fila.nombre, cantidadDiscos: Number(fila.cantidadDiscos) }));
}

function costosDePresentacion(presentacionId: string): CostoFabricacion[] {
  return db
    .prepare(
      `SELECT id, presentacionId, concepto, costo FROM costos_fabricacion WHERE presentacionId = ? ORDER BY rowid`,
    )
    .all(presentacionId)
    .map((fila) => {
      const item = fila as { id: string; presentacionId: string; concepto: string; costo: number };
      return { ...item, costo: Number(item.costo) };
    });
}

function totalRecetaPresentacion(presentacionId: string): number {
  const fila = db
    .prepare(`SELECT COALESCE(SUM(costo), 0) AS total FROM costos_fabricacion WHERE presentacionId = ?`)
    .get(presentacionId) as { total: number };
  return Number(fila.total);
}

type FilaDisco = { productoId: string; grano: number; diametroMm: number; presentacionId: string };

function filaDisco(productoId: string): FilaDisco | undefined {
  return db
    .prepare(`SELECT productoId, grano, diametroMm, presentacionId FROM discos WHERE productoId = ?`)
    .get(productoId) as FilaDisco | undefined;
}

export function origenDeProducto(productoId: string): OrigenProducto {
  const fila = db.prepare(`SELECT origen FROM productos WHERE id = ?`).get(productoId) as { origen: string } | undefined;
  if (!fila) return "compra";
  return normalizarOrigen(fila.origen);
}

function costoPorUnidadFabricacion(productoId: string): number {
  const disco = filaDisco(productoId);
  if (!disco) return 0;
  const presentacion = presentacionPorId(disco.presentacionId);
  if (!presentacion || presentacion.cantidadDiscos <= 0) return 0;
  return totalRecetaPresentacion(disco.presentacionId) / presentacion.cantidadDiscos;
}

function costoPorUnidadDeProducto(productoId: string, origen: OrigenProducto, comprasProducto: Compra[]): number {
  if (origen === "fabricacion") return costoPorUnidadFabricacion(productoId);
  return costoUnitarioPromedio(comprasProducto);
}

function asegurarPresentacionSeed(nombre: string, cantidadDiscos: number): string {
  const existente = presentacionPorNombre(nombre);
  if (existente) return existente.id;
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO presentaciones (id, nombre, cantidadDiscos) VALUES (?, ?, ?)`).run(id, nombre, cantidadDiscos);
  return id;
}

function asegurarCostosPresentacion(presentacionId: string, conceptos: { concepto: string; costo: number }[]): void {
  const cuenta = db
    .prepare(`SELECT COUNT(*) AS n FROM costos_fabricacion WHERE presentacionId = ?`)
    .get(presentacionId) as { n: number };
  if (Number(cuenta.n) > 0) return;
  const insertar = db.prepare(
    `INSERT INTO costos_fabricacion (id, presentacionId, concepto, costo) VALUES (?, ?, ?, ?)`,
  );
  for (const item of conceptos) {
    insertar.run(crypto.randomUUID(), presentacionId, item.concepto, item.costo);
  }
}

function sembrarDiscos(): void {
  const id100 = asegurarPresentacionSeed("Envase 100 unidades", 100);
  const id30 = asegurarPresentacionSeed("Envase 30 unidades", 30);
  asegurarCostosPresentacion(id100, [
    { concepto: "Rollos de Lija reforzado", costo: 0 },
    { concepto: "Bolsas para envios", costo: 46 },
    { concepto: "Etiqueta", costo: 46 },
    { concepto: "Potes de plastico", costo: 313 },
  ]);
  asegurarCostosPresentacion(id30, [
    { concepto: "Rollos de Lija reforzado", costo: 0 },
    { concepto: "Bolsas para envios", costo: 46 },
    { concepto: "Etiqueta", costo: 18.5 },
    { concepto: "Potes de plastico", costo: 455 },
  ]);

  const cuentaDiscos = db.prepare(`SELECT COUNT(*) AS n FROM discos`).get() as { n: number };
  if (Number(cuentaDiscos.n) > 0) return;

  const variantes: { nombre: string; detalle: string; grano: number; diametroMm: number; presentacionId: string }[] = [
    { nombre: "Disco Grano 80", detalle: "22 mm · envase 100", grano: 80, diametroMm: 22, presentacionId: id100 },
    { nombre: "Disco Grano 60", detalle: "22 mm · envase 100", grano: 60, diametroMm: 22, presentacionId: id100 },
    { nombre: "Disco Grano 100", detalle: "20 mm · envase 100", grano: 100, diametroMm: 20, presentacionId: id100 },
    { nombre: "Disco Grano 100", detalle: "22 mm · envase 100", grano: 100, diametroMm: 22, presentacionId: id100 },
    { nombre: "Disco Grano 120", detalle: "20 mm · envase 100", grano: 120, diametroMm: 20, presentacionId: id100 },
    { nombre: "Disco Grano 120", detalle: "22 mm · envase 100", grano: 120, diametroMm: 22, presentacionId: id100 },
    { nombre: "Disco Grano 150", detalle: "20 mm · envase 100", grano: 150, diametroMm: 20, presentacionId: id100 },
    { nombre: "Disco Grano 150", detalle: "22 mm · envase 100", grano: 150, diametroMm: 22, presentacionId: id100 },
    { nombre: "Disco Grano 240", detalle: "20 mm · envase 100", grano: 240, diametroMm: 20, presentacionId: id100 },
    { nombre: "Disco Grano 120", detalle: "22 mm · envase 30", grano: 120, diametroMm: 22, presentacionId: id30 },
  ];

  const insertProducto = db.prepare(
    `INSERT INTO productos (id, proveedor, nombre, detalle, imagen, origen) VALUES (?, 'Sin asignar', ?, ?, NULL, 'fabricacion')`,
  );
  const insertDisco = db.prepare(
    `INSERT INTO discos (productoId, grano, diametroMm, presentacionId) VALUES (?, ?, ?, ?)`,
  );
  for (const variante of variantes) {
    const existe = db
      .prepare(`SELECT id FROM productos WHERE nombre = ? AND detalle = ? AND origen = 'fabricacion' AND eliminado = 0`)
      .get(variante.nombre, variante.detalle) as { id: string } | undefined;
    if (existe) continue;
    const productoId = crypto.randomUUID();
    insertProducto.run(productoId, variante.nombre, variante.detalle);
    insertDisco.run(productoId, variante.grano, variante.diametroMm, variante.presentacionId);
  }
}

function asegurarColumna(tabla: string, columna: string, definicion: string): void {
  const columnas = db.prepare(`PRAGMA table_info(${tabla})`).all() as { name: string }[];
  if (columnas.some((item) => item.name === columna)) return;
  db.exec(`ALTER TABLE ${tabla} ADD COLUMN ${columna} ${definicion}`);
}

function normalizarNumeroPublicacion(valor: string): string {
  const limpio = valor.trim().replace(/^#/, "").replace(/^mla/i, "");
  return limpio;
}

function migrarNumerosPublicacionSinPrefijo(): void {
  const filas = db
    .prepare(`SELECT id, numeroPublicacion FROM publicaciones WHERE TRIM(COALESCE(numeroPublicacion, '')) != ''`)
    .all() as { id: string; numeroPublicacion: string }[];
  const ocupado = db.prepare(`SELECT id FROM publicaciones WHERE numeroPublicacion = ? AND id != ?`);
  const actualizar = db.prepare(`UPDATE publicaciones SET numeroPublicacion = ? WHERE id = ?`);
  for (const fila of filas) {
    const nuevo = normalizarNumeroPublicacion(fila.numeroPublicacion);
    if (!nuevo || nuevo === fila.numeroPublicacion) continue;
    // Si otro registro ya tiene el número sin prefijo, no pisar UNIQUE.
    const conflicto = ocupado.get(nuevo, fila.id) as { id: string } | undefined;
    if (conflicto) continue;
    actualizar.run(nuevo, fila.id);
  }
}

export function normalizarCuenta(valor: unknown): CuentaMl {
  const texto = String(valor ?? "").trim().toUpperCase();
  if (texto === "ALP") return "ALP";
  return "Alpodox";
}

function proveedorNormalizado(valor: unknown): string {
  const texto = String(valor ?? "").trim();
  return texto || "Sin asignar";
}

function repararDatos(): void {
  const columnas = db.prepare("PRAGMA table_info(compras)").all() as { name: string }[];
  if (columnas.some((columna) => columna.name === "proveedor")) {
    db.exec(`UPDATE compras SET proveedor = '${PROVEEDOR_SIN_ASIGNAR}' WHERE proveedor IS NULL OR TRIM(proveedor) = ''`);
  }
  db.exec(`UPDATE publicaciones SET cuenta = 'Alpodox' WHERE cuenta IS NULL OR TRIM(cuenta) = ''`);
  db.exec(`UPDATE gastos SET pagadoPor = 'Alpodox' WHERE LOWER(TRIM(pagadoPor)) = 'ganancias ventas'`);
}

function migrarProveedores(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS proveedores (
      id TEXT PRIMARY KEY,
      nombre TEXT NOT NULL COLLATE NOCASE UNIQUE
    );
  `);

  const insertar = db.prepare(`INSERT OR IGNORE INTO proveedores (id, nombre) VALUES (?, ?)`);
  for (const nombre of [...SEED_PROVEEDORES, PROVEEDOR_SIN_ASIGNAR]) {
    insertar.run(crypto.randomUUID(), nombre);
  }

  const columnasCompras = db.prepare("PRAGMA table_info(compras)").all() as { name: string }[];
  const tieneProveedorTexto = columnasCompras.some((columna) => columna.name === "proveedor");
  if (tieneProveedorTexto) {
    const distintos = db
      .prepare(`SELECT DISTINCT TRIM(proveedor) AS nombre FROM compras WHERE TRIM(proveedor) != ''`)
      .all() as { nombre: string }[];
    for (const { nombre } of distintos) {
      if (!nombre) continue;
      const existe = db.prepare(`SELECT id FROM proveedores WHERE nombre = ? COLLATE NOCASE`).get(nombre);
      if (!existe) insertar.run(crypto.randomUUID(), nombre);
    }
  }

  asegurarColumna("compras", "proveedorId", "TEXT REFERENCES proveedores(id)");

  if (tieneProveedorTexto) {
    db.exec(`
      UPDATE compras SET proveedorId = (
        SELECT p.id FROM proveedores p WHERE p.nombre = TRIM(compras.proveedor) COLLATE NOCASE LIMIT 1
      )
      WHERE proveedorId IS NULL AND proveedor IS NOT NULL AND TRIM(proveedor) != '';
    `);
  }

  const sinAsignar = db
    .prepare(`SELECT id FROM proveedores WHERE nombre = ? COLLATE NOCASE`)
    .get(PROVEEDOR_SIN_ASIGNAR) as { id: string };
  db.prepare(`UPDATE compras SET proveedorId = ? WHERE proveedorId IS NULL`).run(sinAsignar.id);
}

function idProveedorPorNombre(nombre: string): string {
  const texto = proveedorNormalizado(nombre);
  const fila = db.prepare(`SELECT id FROM proveedores WHERE nombre = ? COLLATE NOCASE`).get(texto) as { id: string } | undefined;
  if (!fila) throw new Error(`El proveedor "${texto}" no está en el catálogo.`);
  return fila.id;
}

export function resolverProveedorIdParaCompra(nombre: string): string {
  const texto = nombre.trim();
  if (!texto || texto.toLowerCase() === PROVEEDOR_SIN_ASIGNAR.toLowerCase()) {
    throw new Error("Elegí un proveedor.");
  }
  return idProveedorPorNombre(texto);
}

function compraConNumeros(fila: Compra): Compra {
  return {
    ...fila,
    unidadesPorPaquete: Number(fila.unidadesPorPaquete),
    cantidadPaquetes: Number(fila.cantidadPaquetes),
    costoPorPaquete: Number(fila.costoPorPaquete),
  };
}

function asegurarEnviosCompra(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS envios_compra (
      id TEXT PRIMARY KEY,
      proveedorId TEXT NOT NULL REFERENCES proveedores(id),
      fecha TEXT NOT NULL,
      costo REAL NOT NULL,
      UNIQUE (proveedorId, fecha)
    );
  `);
}

function enviosPorProveedor(proveedorId: string): Map<string, number> {
  const filas = db
    .prepare(`SELECT fecha, costo FROM envios_compra WHERE proveedorId = ?`)
    .all(proveedorId) as { fecha: string; costo: number }[];
  return new Map(filas.map((fila) => [fila.fecha, Number(fila.costo)]));
}

function totalEnviosEnFechas(envios: Map<string, number>, fechas: Iterable<string>): number {
  let suma = 0;
  for (const fecha of fechas) suma += envios.get(fecha) ?? 0;
  return suma;
}

export function guardarEnvioCompra(nombreProveedor: string, fecha: string, costo: number): void {
  const registro = proveedorPorNombre(nombreProveedor);
  if (!registro) throw new Error("No se encontró el proveedor.");
  if (!Number.isFinite(costo) || costo < 0) throw new Error("El envío tiene que ser un número mayor o igual a 0.");
  const hayCompra = db
    .prepare(`SELECT 1 AS ok FROM compras WHERE proveedorId = ? AND fecha = ? LIMIT 1`)
    .get(registro.id, fecha) as { ok: number } | undefined;
  if (!hayCompra) throw new Error("Esa fecha no tiene compras de este proveedor.");
  if (costo === 0) {
    db.prepare(`DELETE FROM envios_compra WHERE proveedorId = ? AND fecha = ?`).run(registro.id, fecha);
    return;
  }
  db.prepare(
    `INSERT INTO envios_compra (id, proveedorId, fecha, costo) VALUES (?, ?, ?, ?)
     ON CONFLICT(proveedorId, fecha) DO UPDATE SET costo = excluded.costo`,
  ).run(crypto.randomUUID(), registro.id, fecha, costo);
}

function comprasPorProveedorId(proveedorId: string): Compra[] {
  const filas = db
    .prepare(`${SQL_COMPRAS_JOIN} WHERE c.proveedorId = ? ORDER BY c.fecha, c.rowid`)
    .all(proveedorId) as Compra[];
  return filas.map(compraConNumeros);
}

function proveedorPorNombre(nombre: string): Proveedor | undefined {
  return db
    .prepare(`SELECT id, nombre FROM proveedores WHERE nombre = ? COLLATE NOCASE`)
    .get(nombre.trim()) as Proveedor | undefined;
}

type ProductoVistaProveedor = Pick<Producto, "id" | "nombre" | "detalle"> & { eliminado: number };

function productoParaVistaProveedor(productoId: string): ProductoVistaProveedor | undefined {
  return db
    .prepare(`SELECT id, nombre, detalle, eliminado FROM productos WHERE id = ?`)
    .get(productoId) as ProductoVistaProveedor | undefined;
}

export function listarProveedoresResumen(): ProveedorResumen[] {
  const catalogo = db
    .prepare(`SELECT id, nombre FROM proveedores WHERE nombre != ? COLLATE NOCASE ORDER BY nombre COLLATE NOCASE`)
    .all(PROVEEDOR_SIN_ASIGNAR) as Proveedor[];
  return catalogo.map((proveedor) => {
    const comprasProveedor = comprasPorProveedorId(proveedor.id);
    const envios = enviosPorProveedor(proveedor.id);
    const fechas = new Set(comprasProveedor.map((compra) => compra.fecha));
    return {
      id: proveedor.id,
      nombre: proveedor.nombre,
      cantidadCompras: comprasProveedor.length,
      totalInvertido: totalInvertido(comprasProveedor) + totalEnviosEnFechas(envios, fechas),
    };
  });
}

export function listarProveedores(): Proveedor[] {
  return listarProveedoresResumen().map(({ id, nombre }) => ({ id, nombre }));
}

export function crearProveedor(nombre: string): Proveedor {
  const texto = nombre.trim();
  if (!texto) throw new Error("Escribí el nombre del proveedor.");
  if (texto.toLowerCase() === PROVEEDOR_SIN_ASIGNAR.toLowerCase()) {
    throw new Error(`"${PROVEEDOR_SIN_ASIGNAR}" no se puede dar de alta.`);
  }
  const duplicado = db.prepare(`SELECT id FROM proveedores WHERE nombre = ? COLLATE NOCASE`).get(texto) as { id: string } | undefined;
  if (duplicado) throw new Error(`Ya existe el proveedor "${texto}".`);
  const proveedor: Proveedor = { id: crypto.randomUUID(), nombre: texto };
  db.prepare(`INSERT INTO proveedores (id, nombre) VALUES (?, ?)`).run(proveedor.id, proveedor.nombre);
  return proveedor;
}

function proveedoresDeProducto(comprasProducto: Compra[]): string {
  const set = new Set(
    comprasProducto.map((compra) => proveedorNormalizado(compra.proveedor)).filter((p) => p !== "Sin asignar"),
  );
  if (set.size === 0) return "Sin asignar";
  return [...set].sort((a, b) => a.localeCompare(b, "es")).join(", ");
}

function sincronizarDedales(): void {
  const producto = db.prepare("SELECT id FROM productos WHERE nombre = ?").get("DEDALES DE SILICONA") as { id: string } | undefined;
  if (!producto) return;
  const actualizarProveedor = db.prepare("UPDATE compras SET proveedorId = ? WHERE productoId = ? AND fecha = ?");
  const fechas = db
    .prepare("SELECT DISTINCT fecha FROM compras WHERE productoId = ?")
    .all(producto.id) as { fecha: string }[];
  for (const { fecha } of fechas) {
    const prov = proveedorDedales(fecha);
    if (prov !== PROVEEDOR_SIN_ASIGNAR) actualizarProveedor.run(idProveedorPorNombre(prov), producto.id, fecha);
  }

  const guardarPub = db.prepare(
    `UPDATE publicaciones SET cuenta = ?, numeroPublicacion = ?, titulo = ?, unidadesPorPaqueteVenta = ?, precioPublicado = ?, totalRecibido = ?
     WHERE id = ?`,
  );
  const insertarPub = db.prepare(
    `INSERT INTO publicaciones (id, productoId, cuenta, numeroPublicacion, titulo, unidadesPorPaqueteVenta, precioPublicado, totalRecibido)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  const primera = db
    .prepare(
      `SELECT id, numeroPublicacion FROM publicaciones WHERE productoId = ? AND titulo = 'Dedal x10' AND unidadesPorPaqueteVenta = 10
       ORDER BY numeroPublicacion IS NOT NULL, rowid LIMIT 1`,
    )
    .get(producto.id) as { id: string; numeroPublicacion: string | null } | undefined;
  const mlaPrimera = normalizarNumeroPublicacion("1871743749");
  if (primera && !String(primera.numeroPublicacion ?? "").trim()) {
    guardarPub.run("Alpodox", mlaPrimera, "Dedal x10", 10, 13000, 9720, primera.id);
  }

  const altas: { cuenta: CuentaMl; numero: string; titulo: string; u: number; precio: number; recibido: number }[] = [
    { cuenta: "Alpodox", numero: "2318587377", titulo: "Dedal x10 (25320)", u: 10, precio: 25320, recibido: 8580.17 },
    { cuenta: "ALP", numero: "4100117516", titulo: "Dedal x10 ALP", u: 10, precio: 12870, recibido: 9673.85 },
    { cuenta: "ALP", numero: "2341276271", titulo: "Dedal x10 ALP promo", u: 10, precio: 25000, recibido: 9264 },
    { cuenta: "Alpodox", numero: "2118771313", titulo: "Dedal Silicona X20", u: 20, precio: 22000, recibido: 16070 },
    { cuenta: "ALP", numero: "2213128823", titulo: "Dedales De Silicona X20", u: 20, precio: 20000, recibido: 14260 },
  ];
  const packSinNumero = db.prepare(
    `SELECT id FROM publicaciones
     WHERE productoId = ? AND unidadesPorPaqueteVenta = ? AND (numeroPublicacion IS NULL OR TRIM(numeroPublicacion) = '')
     LIMIT 1`,
  );
  for (const fila of altas) {
    const n = normalizarNumeroPublicacion(fila.numero);
    const existe = db.prepare("SELECT id FROM publicaciones WHERE numeroPublicacion = ?").get(n) as { id: string } | undefined;
    if (existe) continue;
    const sinNumero = packSinNumero.get(producto.id, fila.u) as { id: string } | undefined;
    if (sinNumero) {
      guardarPub.run(fila.cuenta, n, fila.titulo, fila.u, fila.precio, fila.recibido, sinNumero.id);
      continue;
    }
    insertarPub.run(crypto.randomUUID(), producto.id, fila.cuenta, n, fila.titulo, fila.u, fila.precio, fila.recibido);
  }

  db.prepare("DELETE FROM publicaciones WHERE productoId = ? AND unidadesPorPaqueteVenta = 30").run(producto.id);
  db.prepare(
    `DELETE FROM publicaciones
     WHERE productoId = ? AND unidadesPorPaqueteVenta = 20 AND (numeroPublicacion IS NULL OR TRIM(numeroPublicacion) = '')`,
  ).run(producto.id);
}

function permitirNumeroVacio(): void {
  const columnas = db.prepare("PRAGMA table_info(publicaciones)").all() as { name: string; notnull: number }[];
  const numero = columnas.find((columna) => columna.name === "numeroPublicacion");
  if (!numero || numero.notnull === 0) return;
  const tieneCuenta = columnas.some((columna) => columna.name === "cuenta");
  const cuentaOrigen = tieneCuenta ? "COALESCE(cuenta, 'Alpodox')" : "'Alpodox'";
  db.exec("PRAGMA foreign_keys = OFF");
  db.exec(`
    CREATE TABLE publicaciones_nueva (
      id TEXT PRIMARY KEY,
      productoId TEXT NOT NULL REFERENCES productos(id),
      cuenta TEXT NOT NULL DEFAULT 'Alpodox',
      numeroPublicacion TEXT UNIQUE,
      titulo TEXT NOT NULL,
      unidadesPorPaqueteVenta REAL NOT NULL,
      precioPublicado REAL NOT NULL,
      totalRecibido REAL NOT NULL
    );
    INSERT INTO publicaciones_nueva (id, productoId, cuenta, numeroPublicacion, titulo, unidadesPorPaqueteVenta, precioPublicado, totalRecibido)
      SELECT id, productoId, ${cuentaOrigen}, numeroPublicacion, titulo, unidadesPorPaqueteVenta, precioPublicado, totalRecibido
      FROM publicaciones;
    DROP TABLE publicaciones;
    ALTER TABLE publicaciones_nueva RENAME TO publicaciones;
  `);
  db.exec("PRAGMA foreign_keys = ON");
}

function productos(): Producto[] {
  return db
    .prepare("SELECT id, proveedor, nombre, detalle, imagen, origen FROM productos WHERE eliminado = 0")
    .all()
    .map((fila) => {
      const item = fila as Producto;
      return { ...item, origen: normalizarOrigen(item.origen) };
    });
}

function publicaciones(): Publicacion[] {
  return db
    .prepare(
      `SELECT id, productoId, cuenta, numeroPublicacion, titulo, unidadesPorPaqueteVenta, precioPublicado, totalRecibido
       FROM publicaciones`,
    )
    .all() as Publicacion[];
}

function compras(): Compra[] {
  return db.prepare(SQL_COMPRAS_JOIN).all() as Compra[];
}

function publicacionPrincipal(lista: Publicacion[]): Publicacion | undefined {
  if (lista.length === 0) return undefined;
  const alpodox = lista.filter((item) => normalizarCuenta(item.cuenta) === "Alpodox");
  const pool = alpodox.length > 0 ? alpodox : lista;
  return [...pool].sort((a, b) => a.unidadesPorPaqueteVenta - b.unidadesPorPaqueteVenta)[0];
}

export function resumen(): ResumenDashboard {
  const listaProductos = productos();
  const listaPublicaciones = publicaciones();
  const listaCompras = compras();
  const filas: FilaDashboard[] = [];

  for (const producto of listaProductos) {
    const origen = normalizarOrigen(producto.origen);
    const pubs = listaPublicaciones.filter((item) => item.productoId === producto.id);
    const comprasProducto = listaCompras.filter((compra) => compra.productoId === producto.id);
    const costoPorUnidad = costoPorUnidadDeProducto(producto.id, origen, comprasProducto);
    const principal = publicacionPrincipal(pubs);
    const base = principal ? costoPorUnidad * principal.unidadesPorPaqueteVenta : 0;
    const gananciaPublicacion = principal ? ganancia(principal.totalRecibido, base) : 0;
    const numeros = pubs.map((item) => item.numeroPublicacion).filter((n): n is string => Boolean(n));
    const proveedor =
      origen === "fabricacion" ? ETIQUETA_FABRICACION_PROPIA : proveedoresDeProducto(comprasProducto);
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
  const proveedores = listarProveedores().map((item) => item.nombre);

  return {
    cantidadProductos: listaProductos.length,
    cantidadPublicaciones: listaPublicaciones.filter((p) => listaProductos.some((prod) => prod.id === p.productoId)).length,
    totalInvertido: totalInvertido(listaCompras.filter((c) => idsActivos.has(c.productoId))),
    filas,
    proveedores,
  };
}

function validarNumerosPublicacion(publicaciones: PublicacionInput[]): void {
  const conNumero = publicaciones.map((p) => normalizarNumeroPublicacion(p.numeroPublicacion)).filter(Boolean);
  if (new Set(conNumero).size !== conNumero.length) {
    throw new Error("Hay números de publicación repetidos en este producto.");
  }
  const existente = db.prepare("SELECT numeroPublicacion FROM publicaciones WHERE numeroPublicacion = ?");
  for (const numero of conNumero) {
    const row = existente.get(numero);
    if (row) throw new Error(`El número ${numero} ya está cargado en otro producto.`);
  }
}

export function crearProducto(input: NuevoProducto, imagen: string | null): void {
  validarNumerosPublicacion(input.publicaciones);

  const productoId = crypto.randomUUID();
  db.exec("BEGIN");
  try {
    db.prepare(
      "INSERT INTO productos (id, proveedor, nombre, detalle, imagen, origen) VALUES (?, 'Sin asignar', ?, ?, ?, 'compra')",
    ).run(productoId, input.nombre.trim(), input.detalle.trim(), imagen);
    const insertCompra = db.prepare(
      `INSERT INTO compras (id, productoId, fecha, proveedorId, unidadesPorPaquete, cantidadPaquetes, costoPorPaquete)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const compra of input.compras) {
      insertCompra.run(
        crypto.randomUUID(),
        productoId,
        compra.fecha,
        resolverProveedorIdParaCompra(compra.proveedor),
        compra.unidadesPorPaquete,
        compra.cantidadPaquetes,
        compra.costoPorPaquete,
      );
    }
    const insertPublicacion = db.prepare(
      `INSERT INTO publicaciones (
         id, productoId, cuenta, numeroPublicacion, titulo, unidadesPorPaqueteVenta, precioPublicado, totalRecibido
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const publicacion of input.publicaciones) {
      const numero = normalizarNumeroPublicacion(publicacion.numeroPublicacion);
      insertPublicacion.run(
        crypto.randomUUID(),
        productoId,
        publicacion.cuenta,
        numero || null,
        publicacion.titulo.trim(),
        publicacion.unidadesPorPaqueteVenta,
        publicacion.precioPublicado,
        publicacion.totalRecibido,
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function crearProductoFabricacion(input: NuevoProductoFabricacion, imagen: string | null): void {
  validarNumerosPublicacion(input.publicaciones);
  const presentacion = presentacionPorId(input.presentacionId);
  if (!presentacion) throw new Error("Elegí un envase válido.");

  const productoId = crypto.randomUUID();
  db.exec("BEGIN");
  try {
    db.prepare(
      "INSERT INTO productos (id, proveedor, nombre, detalle, imagen, origen) VALUES (?, 'Sin asignar', ?, ?, ?, 'fabricacion')",
    ).run(productoId, input.nombre.trim(), input.detalle.trim(), imagen);
    db.prepare(`INSERT INTO discos (productoId, grano, diametroMm, presentacionId) VALUES (?, ?, ?, ?)`).run(
      productoId,
      input.grano,
      input.diametroMm,
      presentacion.id,
    );
    const insertPublicacion = db.prepare(
      `INSERT INTO publicaciones (
         id, productoId, cuenta, numeroPublicacion, titulo, unidadesPorPaqueteVenta, precioPublicado, totalRecibido
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const publicacion of input.publicaciones) {
      const numero = normalizarNumeroPublicacion(publicacion.numeroPublicacion);
      insertPublicacion.run(
        crypto.randomUUID(),
        productoId,
        publicacion.cuenta,
        numero || null,
        publicacion.titulo.trim(),
        publicacion.unidadesPorPaqueteVenta,
        publicacion.precioPublicado,
        publicacion.totalRecibido,
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export type ProductoMigrado = {
  nombre: string;
  detalle: string;
  imagen: string | null;
  compras: { fecha: string; proveedor: string; unidadesPorPaquete: number; cantidadPaquetes: number; costoPorPaquete: number }[];
  publicaciones: { titulo: string; unidadesPorPaqueteVenta: number; precioPublicado: number; totalRecibido: number }[];
};

export function migrarSiNoExiste(producto: ProductoMigrado): boolean {
  const existe = db.prepare("SELECT id FROM productos WHERE nombre = ?").get(producto.nombre) as { id: string } | undefined;
  if (existe) return false;
  const productoId = crypto.randomUUID();
  db.exec("BEGIN");
  try {
    db.prepare("INSERT INTO productos (id, proveedor, nombre, detalle, imagen) VALUES (?, 'Sin asignar', ?, ?, ?)").run(
      productoId,
      producto.nombre,
      producto.detalle,
      producto.imagen,
    );
    const compra = db.prepare(
      `INSERT INTO compras (id, productoId, fecha, proveedorId, unidadesPorPaquete, cantidadPaquetes, costoPorPaquete)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const fila of producto.compras) {
      const proveedorId =
        fila.proveedor.trim().toLowerCase() === PROVEEDOR_SIN_ASIGNAR.toLowerCase()
          ? idProveedorPorNombre(PROVEEDOR_SIN_ASIGNAR)
          : resolverProveedorIdParaCompra(fila.proveedor);
      compra.run(
        crypto.randomUUID(),
        productoId,
        fila.fecha,
        proveedorId,
        fila.unidadesPorPaquete,
        fila.cantidadPaquetes,
        fila.costoPorPaquete,
      );
    }
    const publicacion = db.prepare(
      `INSERT INTO publicaciones (id, productoId, cuenta, numeroPublicacion, titulo, unidadesPorPaqueteVenta, precioPublicado, totalRecibido)
       VALUES (?, ?, 'Alpodox', NULL, ?, ?, ?, ?)`,
    );
    for (const fila of producto.publicaciones) {
      publicacion.run(crypto.randomUUID(), productoId, fila.titulo, fila.unidadesPorPaqueteVenta, fila.precioPublicado, fila.totalRecibido);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return true;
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

function filasPublicacion(productoId: string, costoPorUnidad: number): FilaPublicacionDetalle[] {
  const lista = db
    .prepare(
      `SELECT id, cuenta, numeroPublicacion, titulo, unidadesPorPaqueteVenta, precioPublicado, totalRecibido
       FROM publicaciones WHERE productoId = ? ORDER BY cuenta, titulo, rowid`,
    )
    .all(productoId) as Publicacion[];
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

export function detalleProducto(id: string): DetalleProducto | null {
  const producto = db
    .prepare("SELECT id, nombre, detalle, imagen, origen FROM productos WHERE id = ? AND eliminado = 0")
    .get(id) as Pick<Producto, "id" | "nombre" | "detalle" | "imagen" | "origen"> | undefined;
  if (!producto) return null;
  const origen = normalizarOrigen(producto.origen);
  if (origen === "fabricacion") return null;
  const comprasProducto = db
    .prepare(`${SQL_COMPRAS_JOIN} WHERE c.productoId = ? ORDER BY c.fecha, c.rowid`)
    .all(id) as Compra[];
  const lista = comprasProducto.map(filaCompra);
  const costoPorUnidad = costoUnitarioPromedio(comprasProducto);
  return {
    ...producto,
    origen,
    compras: lista,
    publicaciones: filasPublicacion(id, costoPorUnidad),
    unidadesTotales: lista.reduce((suma, compra) => suma + compra.unidadesTotales, 0),
    totalInvertido: lista.reduce((suma, compra) => suma + compra.costoTotal, 0),
  };
}

export function detalleFabricacion(id: string): DetalleFabricacion | null {
  const producto = db
    .prepare("SELECT id, nombre, detalle, imagen, origen FROM productos WHERE id = ? AND eliminado = 0")
    .get(id) as Pick<Producto, "id" | "nombre" | "detalle" | "imagen" | "origen"> | undefined;
  if (!producto || normalizarOrigen(producto.origen) !== "fabricacion") return null;
  const disco = filaDisco(id);
  if (!disco) return null;
  const presentacion = presentacionPorId(disco.presentacionId);
  if (!presentacion) return null;
  const costoFabricacion = totalRecetaPresentacion(presentacion.id);
  const costoPorUnidad = presentacion.cantidadDiscos > 0 ? costoFabricacion / presentacion.cantidadDiscos : 0;
  return {
    id: producto.id,
    nombre: producto.nombre,
    detalle: producto.detalle,
    imagen: producto.imagen,
    origen: "fabricacion",
    grano: Number(disco.grano),
    diametroMm: Number(disco.diametroMm),
    presentacion,
    costoFabricacion,
    costoPorUnidad,
    costos: costosDePresentacion(presentacion.id),
    publicaciones: filasPublicacion(id, costoPorUnidad),
  };
}

export function crearCostoFabricacion(presentacionId: string, input: CostoFabricacionInput): void {
  if (!presentacionPorId(presentacionId)) throw new Error("No se encontró el envase.");
  const concepto = input.concepto.trim();
  if (!concepto) throw new Error("El concepto es obligatorio.");
  const costo = Number(input.costo);
  if (!Number.isFinite(costo) || costo < 0) throw new Error("El costo tiene que ser un número mayor o igual a 0.");
  db.prepare(`INSERT INTO costos_fabricacion (id, presentacionId, concepto, costo) VALUES (?, ?, ?, ?)`).run(
    crypto.randomUUID(),
    presentacionId,
    concepto,
    costo,
  );
}

export function actualizarCostoFabricacion(id: string, input: CostoFabricacionInput): void {
  const actual = db.prepare(`SELECT id FROM costos_fabricacion WHERE id = ?`).get(id);
  if (!actual) throw new Error("No se encontró el concepto.");
  const concepto = input.concepto.trim();
  if (!concepto) throw new Error("El concepto es obligatorio.");
  const costo = Number(input.costo);
  if (!Number.isFinite(costo) || costo < 0) throw new Error("El costo tiene que ser un número mayor o igual a 0.");
  db.prepare(`UPDATE costos_fabricacion SET concepto = ?, costo = ? WHERE id = ?`).run(concepto, costo, id);
}

export function eliminarCostoFabricacion(id: string): void {
  const resultado = db.prepare(`DELETE FROM costos_fabricacion WHERE id = ?`).run(id);
  if (resultado.changes === 0) throw new Error("No se encontró el concepto.");
}

export function actualizarProducto(id: string, datos: { nombre: string; detalle: string }): void {
  const nombre = datos.nombre.trim();
  if (!nombre) throw new Error("El nombre del producto es obligatorio.");
  const detalle = String(datos.detalle ?? "");
  const resultado = db
    .prepare("UPDATE productos SET nombre = ?, detalle = ? WHERE id = ? AND eliminado = 0")
    .run(nombre, detalle, id);
  if (resultado.changes === 0) throw new Error("No se encontró el producto.");
}

export function eliminarProducto(id: string): void {
  const resultado = db.prepare("UPDATE productos SET eliminado = 1 WHERE id = ? AND eliminado = 0").run(id);
  if (resultado.changes === 0) throw new Error("No se encontró el producto.");
}

export function vistaProveedor(nombre: string): VistaProveedor {
  const registro = proveedorPorNombre(nombre);
  if (!registro) {
    return { proveedor: nombre.trim(), bloques: [], cantidadCompras: 0, totalInvertido: 0 };
  }

  const lista = comprasPorProveedorId(registro.id);
  const envios = enviosPorProveedor(registro.id);
  const listaPublicaciones = publicaciones();
  const porFecha = new Map<string, FilaCompraProveedor[]>();

  for (const compra of lista) {
    const producto = productoParaVistaProveedor(compra.productoId);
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

  const bloques: BloqueProveedor[] = [...porFecha.entries()].map(([fecha, filas]) => {
    const envio = envios.get(fecha) ?? 0;
    const mercaderia = filas.reduce((suma, fila) => suma + fila.costoTotal, 0);
    return {
      fecha,
      filas,
      envio,
      total: mercaderia + envio,
    };
  });

  return {
    proveedor: registro.nombre,
    bloques,
    cantidadCompras: lista.length,
    totalInvertido: totalInvertido(lista) + totalEnviosEnFechas(envios, porFecha.keys()),
  };
}

export function actualizarCompra(id: string, compra: CompraInput): string {
  const actual = db.prepare("SELECT productoId FROM compras WHERE id = ?").get(id) as { productoId: string } | undefined;
  if (!actual) throw new Error("No se encontró la compra.");
  const proveedorId = resolverProveedorIdParaCompra(compra.proveedor);
  db.prepare(
    `UPDATE compras SET fecha = ?, proveedorId = ?, unidadesPorPaquete = ?, cantidadPaquetes = ?, costoPorPaquete = ? WHERE id = ?`,
  ).run(compra.fecha, proveedorId, compra.unidadesPorPaquete, compra.cantidadPaquetes, compra.costoPorPaquete, id);
  return actual.productoId;
}

export function eliminarCompra(id: string): string {
  const actual = db.prepare("SELECT productoId FROM compras WHERE id = ?").get(id) as { productoId: string } | undefined;
  if (!actual) throw new Error("No se encontró la compra.");
  const restantes = db.prepare("SELECT COUNT(*) AS n FROM compras WHERE productoId = ? AND id != ?").get(actual.productoId, id) as { n: number };
  if (restantes.n === 0) throw new Error("El producto tiene que conservar al menos una compra.");
  db.prepare("DELETE FROM compras WHERE id = ?").run(id);
  return actual.productoId;
}

export function agregarCompra(productoId: string, compra: CompraInput): void {
  const producto = db.prepare("SELECT id FROM productos WHERE id = ? AND eliminado = 0").get(productoId);
  if (!producto) throw new Error("No se encontró el producto.");
  if (origenDeProducto(productoId) === "fabricacion") {
    throw new Error("Este producto es de fabricación propia: el costo se carga en la pantalla de fabricación.");
  }
  const proveedorId = resolverProveedorIdParaCompra(compra.proveedor);
  db.prepare(
    `INSERT INTO compras (id, productoId, fecha, proveedorId, unidadesPorPaquete, cantidadPaquetes, costoPorPaquete)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    crypto.randomUUID(),
    productoId,
    compra.fecha,
    proveedorId,
    compra.unidadesPorPaquete,
    compra.cantidadPaquetes,
    compra.costoPorPaquete,
  );
}

export function agregarPublicacion(productoId: string, publicacion: PublicacionInput): void {
  const producto = db.prepare("SELECT id FROM productos WHERE id = ? AND eliminado = 0").get(productoId);
  if (!producto) throw new Error("No se encontró el producto.");
  validarNumerosPublicacion([publicacion]);
  const numero = normalizarNumeroPublicacion(publicacion.numeroPublicacion);
  if (!numero) throw new Error("Escribí el número de publicación.");
  db.prepare(
    `INSERT INTO publicaciones (id, productoId, cuenta, numeroPublicacion, titulo, unidadesPorPaqueteVenta, precioPublicado, totalRecibido)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    crypto.randomUUID(),
    productoId,
    publicacion.cuenta,
    numero,
    publicacion.titulo.trim(),
    publicacion.unidadesPorPaqueteVenta,
    publicacion.precioPublicado,
    publicacion.totalRecibido,
  );
}

export function listarGastos(): Gasto[] {
  return db
    .prepare("SELECT id, fecha, categoria, descripcion, cantidad, precio, pagadoPor, total FROM gastos ORDER BY fecha, rowid")
    .all() as Gasto[];
}

export function recuperadoEnVentas(): number {
  const fila = db
    .prepare(
      `SELECT COALESCE(SUM(pub.totalRecibido), 0) AS total
       FROM publicaciones pub
       JOIN productos prod ON prod.id = pub.productoId
       WHERE prod.eliminado = 0`,
    )
    .get() as { total: number };
  return fila.total;
}

export function crearGasto(gasto: GastoInput): void {
  const total = gasto.cantidad * gasto.precio;
  db.prepare(
    `INSERT INTO gastos (id, fecha, categoria, descripcion, cantidad, precio, pagadoPor, total)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(crypto.randomUUID(), gasto.fecha, gasto.categoria.trim(), gasto.descripcion.trim(), gasto.cantidad, gasto.precio, gasto.pagadoPor.trim(), total);
}

export function actualizarGasto(id: string, gasto: GastoInput): void {
  const total = gasto.cantidad * gasto.precio;
  const resultado = db
    .prepare(
      `UPDATE gastos SET fecha = ?, categoria = ?, descripcion = ?, cantidad = ?, precio = ?, pagadoPor = ?, total = ? WHERE id = ?`,
    )
    .run(
      gasto.fecha,
      gasto.categoria.trim(),
      gasto.descripcion.trim(),
      gasto.cantidad,
      gasto.precio,
      gasto.pagadoPor.trim(),
      total,
      id,
    );
  if (resultado.changes === 0) throw new Error("No se encontró el gasto.");
}

export function eliminarGasto(id: string): void {
  const resultado = db.prepare("DELETE FROM gastos WHERE id = ?").run(id);
  if (resultado.changes === 0) throw new Error("No se encontró el gasto.");
}

export function migrarGastosSiVacio(gastos: GastoInput[]): boolean {
  const existentes = db.prepare("SELECT COUNT(*) AS n FROM gastos").get() as { n: number };
  if (existentes.n > 0) return false;
  const insertar = db.prepare(
    `INSERT INTO gastos (id, fecha, categoria, descripcion, cantidad, precio, pagadoPor, total)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  db.exec("BEGIN");
  try {
    for (const gasto of gastos) {
      const total = gasto.cantidad * gasto.precio;
      insertar.run(
        crypto.randomUUID(),
        gasto.fecha,
        gasto.categoria.trim(),
        gasto.descripcion.trim(),
        gasto.cantidad,
        gasto.precio,
        gasto.pagadoPor.trim(),
        total,
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return true;
}

export function asignarNumeroPublicacion(id: string, numero: string): void {
  const limpio = normalizarNumeroPublicacion(numero);
  if (!limpio) throw new Error("Escribí el número de publicación.");
  const otro = db.prepare("SELECT id FROM publicaciones WHERE numeroPublicacion = ? AND id != ?").get(limpio, id) as
    | { id: string }
    | undefined;
  if (otro) throw new Error(`El número ${limpio} ya está cargado.`);
  const resultado = db.prepare("UPDATE publicaciones SET numeroPublicacion = ? WHERE id = ?").run(limpio, id);
  if (resultado.changes === 0) throw new Error("No se encontró la publicación.");
}

export function actualizarPublicacion(id: string, publicacion: PublicacionInput): string {
  const actual = db.prepare("SELECT productoId FROM publicaciones WHERE id = ?").get(id) as { productoId: string } | undefined;
  if (!actual) throw new Error("No se encontró la publicación.");
  const numero = normalizarNumeroPublicacion(publicacion.numeroPublicacion);
  if (!numero) throw new Error("Escribí el número de publicación.");
  const otro = db.prepare("SELECT id FROM publicaciones WHERE numeroPublicacion = ? AND id != ?").get(numero, id) as
    | { id: string }
    | undefined;
  if (otro) throw new Error(`El número ${numero} ya está cargado.`);
  const resultado = db
    .prepare(
      `UPDATE publicaciones SET cuenta = ?, numeroPublicacion = ?, titulo = ?, unidadesPorPaqueteVenta = ?, precioPublicado = ?, totalRecibido = ? WHERE id = ?`,
    )
    .run(
      publicacion.cuenta,
      numero,
      publicacion.titulo.trim(),
      publicacion.unidadesPorPaqueteVenta,
      publicacion.precioPublicado,
      publicacion.totalRecibido,
      id,
    );
  if (resultado.changes === 0) throw new Error("No se encontró la publicación.");
  return actual.productoId;
}

export function eliminarPublicacion(id: string): string {
  const actual = db.prepare("SELECT productoId FROM publicaciones WHERE id = ?").get(id) as { productoId: string } | undefined;
  if (!actual) throw new Error("No se encontró la publicación.");
  db.prepare("DELETE FROM publicaciones WHERE id = ?").run(id);
  return actual.productoId;
}

export function listarEtiquetas(): string[] {
  return fs
    .readdirSync(etiquetasDir)
    .filter((nombre) => nombre.toLowerCase().endsWith(".pdf"))
    .sort((a, b) => a.localeCompare(b, "es"));
}
