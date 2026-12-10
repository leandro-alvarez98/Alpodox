import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { BUCKET_IMAGENES, sql, storage } from "../server/conexion.ts";

const root = path.resolve(import.meta.dirname, "..");
const sqlite = new DatabaseSync(path.join(root, "data", "alpodox.db"), { readOnly: true });
const imagenesDir = path.join(root, "data", "imagenes");

type Fila = Record<string, unknown>;

function leer(consulta: string): Fila[] {
  return sqlite.prepare(consulta).all() as Fila[];
}

const proveedores = leer("SELECT id, nombre FROM proveedores ORDER BY rowid");
const presentaciones = leer("SELECT id, nombre, cantidadDiscos FROM presentaciones ORDER BY rowid");
const productos = leer("SELECT id, nombre, detalle, imagen, origen, eliminado FROM productos ORDER BY rowid").map((fila) => ({
  ...fila,
  eliminado: Number(fila.eliminado) === 1,
}));
const discos = leer("SELECT productoId, grano, diametroMm, presentacionId FROM discos ORDER BY rowid");
const costos = leer("SELECT id, presentacionId, concepto, costo FROM costos_fabricacion ORDER BY rowid");
const compras = leer(
  "SELECT id, productoId, proveedorId, fecha, unidadesPorPaquete, cantidadPaquetes, costoPorPaquete FROM compras ORDER BY fecha, rowid",
);
const publicaciones = leer(
  `SELECT id, productoId, cuenta, numeroPublicacion, titulo, unidadesPorPaqueteVenta, precioPublicado, totalRecibido
   FROM publicaciones ORDER BY rowid`,
);
const gastos = leer("SELECT id, fecha, categoria, descripcion, cantidad, precio, pagadoPor, total FROM gastos ORDER BY fecha, rowid");
const envios = leer("SELECT id, proveedorId, fecha, costo FROM envios_compra ORDER BY rowid");

const [{ n: yaCargados }] = await sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM productos`;
if (yaCargados > 0) {
  console.log(`Supabase ya tiene ${yaCargados} productos. No se vuelve a migrar; solo se verifica.`);
} else {
  await sql.begin(async (tx) => {
    const insertar = async (tabla: string, filas: Fila[]) => {
      if (filas.length === 0) return;
      await tx`INSERT INTO ${tx(tabla)} ${tx(filas)}`;
      console.log(`${tabla}: ${filas.length}`);
    };
    await insertar("proveedores", proveedores);
    await insertar("presentaciones", presentaciones);
    await insertar("productos", productos);
    await insertar("discos", discos);
    await insertar("costos_fabricacion", costos);
    await insertar("compras", compras);
    await insertar("publicaciones", publicaciones);
    await insertar("gastos", gastos);
    await insertar("envios_compra", envios);
  });
}

const tiposImagen: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };
for (const archivo of fs.readdirSync(imagenesDir)) {
  if (archivo.startsWith(".")) continue;
  const { error } = await storage.from(BUCKET_IMAGENES).upload(archivo, fs.readFileSync(path.join(imagenesDir, archivo)), {
    contentType: tiposImagen[path.extname(archivo).toLowerCase()] ?? "application/octet-stream",
    upsert: true,
  });
  if (error) throw new Error(`No se pudo subir ${archivo}: ${error.message}`);
  console.log(`imagen subida: ${archivo}`);
}

const errores: string[] = [];

function comparar(nombre: string, esperado: number, obtenido: number): void {
  if (Math.abs(esperado - obtenido) > 0.001) errores.push(`${nombre}: SQLite ${esperado}, Supabase ${obtenido}`);
  else console.log(`ok ${nombre}: ${obtenido}`);
}

const cantidades: [string, number][] = [
  ["proveedores", proveedores.length],
  ["presentaciones", presentaciones.length],
  ["productos", productos.length],
  ["discos", discos.length],
  ["costos_fabricacion", costos.length],
  ["compras", compras.length],
  ["publicaciones", publicaciones.length],
  ["gastos", gastos.length],
  ["envios_compra", envios.length],
];
for (const [tabla, esperado] of cantidades) {
  const [{ n }] = await sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM ${sql(tabla)}`;
  comparar(`cantidad ${tabla}`, esperado, n);
}

const sumaSqlite = (consulta: string) => Number((sqlite.prepare(consulta).get() as { total: number }).total);

comparar(
  "mercadería total",
  sumaSqlite("SELECT SUM(cantidadPaquetes * costoPorPaquete) AS total FROM compras"),
  (await sql<{ total: number }[]>`SELECT SUM(cantidad_paquetes * costo_por_paquete) AS total FROM compras`)[0].total,
);
comparar(
  "total recibido de publicaciones",
  sumaSqlite("SELECT SUM(totalRecibido) AS total FROM publicaciones"),
  (await sql<{ total: number }[]>`SELECT SUM(total_recibido) AS total FROM publicaciones`)[0].total,
);
comparar(
  "total de gastos",
  sumaSqlite("SELECT SUM(total) AS total FROM gastos"),
  (await sql<{ total: number }[]>`SELECT SUM(total) AS total FROM gastos`)[0].total,
);

const [dedales] = await sql<{ total: number }[]>`
  SELECT SUM(c.cantidad_paquetes * c.costo_por_paquete) AS total
  FROM compras c JOIN productos p ON p.id = c.producto_id
  WHERE p.nombre = 'DEDALES DE SILICONA'`;
comparar("mercadería dedales (Excel)", 483248.5, dedales.total);

for (const [fecha, esperado] of [["2026-08-12", 156870], ["2026-10-20", 77680]] as const) {
  const [medias] = await sql<{ total: number }[]>`
    SELECT SUM(c.cantidad_paquetes * c.costo_por_paquete) AS total
    FROM compras c JOIN proveedores pr ON pr.id = c.proveedor_id
    WHERE pr.nombre = 'Halfsock' AND c.fecha = ${fecha}`;
  comparar(`medias Halfsock ${fecha} (Excel)`, esperado, medias.total);
}

for (const [nombre, esperado] of [["Envase 100 unidades", 405], ["Envase 30 unidades", 519.5]] as const) {
  const [envase] = await sql<{ total: number }[]>`
    SELECT SUM(cf.costo) AS total
    FROM costos_fabricacion cf JOIN presentaciones pr ON pr.id = cf.presentacion_id
    WHERE pr.nombre = ${nombre}`;
  comparar(`costo ${nombre} (Excel)`, esperado, envase.total);
}

await sql.end();
sqlite.close();

if (errores.length > 0) {
  console.error("\nLa verificación encontró diferencias:");
  for (const error of errores) console.error(`- ${error}`);
  process.exit(1);
}
console.log("\nMigración verificada: Supabase coincide con SQLite y con el Excel.");
