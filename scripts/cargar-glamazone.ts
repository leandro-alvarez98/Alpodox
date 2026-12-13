import { sql } from "../server/conexion.ts";

const FECHA = "2026-12-11";
const PROVEEDOR = "Glamazone";
const MERCADERIA = 457148;

type Linea = {
  nombre: string;
  detalle: string;
  unidadesPorPaquete: number;
  cantidadPaquetes: number;
  costoPorPaquete: number;
};

const lineas: Linea[] = [
  { nombre: "MEDIAS HIDRATANTES LECHE X1U", detalle: "", unidadesPorPaquete: 3, cantidadPaquetes: 4, costoPorPaquete: 5670 },
  { nombre: "MEDIAS HIDRATANTES ROSAS DUACJIEO X1U", detalle: "", unidadesPorPaquete: 6, cantidadPaquetes: 3, costoPorPaquete: 13860 },
  { nombre: "REPUESTO DE CALLOS 80# x50pcs", detalle: "Discos abrasivos", unidadesPorPaquete: 3, cantidadPaquetes: 3, costoPorPaquete: 6900 },
  { nombre: "REPUESTO DE CALLOS 180# x50pcs", detalle: "Discos abrasivos", unidadesPorPaquete: 3, cantidadPaquetes: 3, costoPorPaquete: 6900 },
  { nombre: "REPUESTO DE CALLOS 120# x50pcs", detalle: "Discos abrasivos", unidadesPorPaquete: 3, cantidadPaquetes: 3, costoPorPaquete: 6900 },
  { nombre: "Fresa Disco Pedicuria Manicuria NAEZ", detalle: "", unidadesPorPaquete: 2, cantidadPaquetes: 3, costoPorPaquete: 8800 },
  { nombre: "REPUESTOS PARA TORNO DE PEDICURA CITY GIRL", detalle: "", unidadesPorPaquete: 2, cantidadPaquetes: 3, costoPorPaquete: 8000 },
  { nombre: "KIT DE BANDAS DE LIJADO CITY GIRL – 60PCS", detalle: "PG-Q-250656", unidadesPorPaquete: 3, cantidadPaquetes: 2, costoPorPaquete: 8400 },
  { nombre: "KIT DE BANDAS DE LIJADO CITY GIRL – 60PCS", detalle: "PG-Q-250657", unidadesPorPaquete: 2, cantidadPaquetes: 3, costoPorPaquete: 9000 },
  { nombre: "FRESA RUSA #16B", detalle: "", unidadesPorPaquete: 6, cantidadPaquetes: 2, costoPorPaquete: 4536 },
  { nombre: "FRESA RUSA #8A", detalle: "", unidadesPorPaquete: 6, cantidadPaquetes: 2, costoPorPaquete: 4536 },
  { nombre: "FRESA RUSA #4C", detalle: "", unidadesPorPaquete: 6, cantidadPaquetes: 2, costoPorPaquete: 4536 },
  { nombre: "FRESA RUSA #2", detalle: "", unidadesPorPaquete: 6, cantidadPaquetes: 2, costoPorPaquete: 4536 },
  { nombre: "Alicate para uñas pies", detalle: "", unidadesPorPaquete: 1, cantidadPaquetes: 4, costoPorPaquete: 11550 },
  { nombre: "Fresa", detalle: "PL-P25", unidadesPorPaquete: 6, cantidadPaquetes: 2, costoPorPaquete: 3600 },
  { nombre: "Fresa", detalle: "PL-P20", unidadesPorPaquete: 6, cantidadPaquetes: 2, costoPorPaquete: 3600 },
  { nombre: "Fresa", detalle: "PL-P7", unidadesPorPaquete: 6, cantidadPaquetes: 3, costoPorPaquete: 3600 },
  { nombre: "SET DE FRESA X4", detalle: "", unidadesPorPaquete: 3, cantidadPaquetes: 3, costoPorPaquete: 4800 },
  { nombre: "SET DE FRESA 12 PCS", detalle: "", unidadesPorPaquete: 2, cantidadPaquetes: 4, costoPorPaquete: 6200 },
  { nombre: "Repuesto de lima para fresa 100pcs ELOISE", detalle: "", unidadesPorPaquete: 3, cantidadPaquetes: 2, costoPorPaquete: 7200 },
  { nombre: "Repuesto de lima para fresa 50pcs ELOISE", detalle: "", unidadesPorPaquete: 6, cantidadPaquetes: 2, costoPorPaquete: 9000 },
  { nombre: "Escofina para pies de metal REDONDO ZESHANGMEI", detalle: "", unidadesPorPaquete: 6, cantidadPaquetes: 1, costoPorPaquete: 6000 },
  { nombre: "Alicate para uñas PLATEADO ELOISE", detalle: "", unidadesPorPaquete: 3, cantidadPaquetes: 2, costoPorPaquete: 9000 },
  { nombre: "Fresa P10", detalle: "", unidadesPorPaquete: 6, cantidadPaquetes: 3, costoPorPaquete: 3600 },
  { nombre: "Fresa de carburo N°165", detalle: "", unidadesPorPaquete: 3, cantidadPaquetes: 3, costoPorPaquete: 7500 },
];

async function proveedorId(): Promise<string> {
  const [existente] = await sql<{ id: string }[]>`
    SELECT id FROM proveedores WHERE lower(nombre) = lower(${PROVEEDOR})`;
  if (existente) return existente.id;
  const id = crypto.randomUUID();
  await sql`INSERT INTO proveedores (id, nombre) VALUES (${id}, ${PROVEEDOR})`;
  console.log("proveedor Glamazone creado");
  return id;
}

async function nombreCatalogo(tabla: "categorias_gasto" | "pagadores", nombre: string): Promise<string> {
  const filas = tabla === "categorias_gasto"
    ? await sql<{ nombre: string }[]>`SELECT nombre FROM categorias_gasto WHERE lower(nombre) = lower(${nombre})`
    : await sql<{ nombre: string }[]>`SELECT nombre FROM pagadores WHERE lower(nombre) = lower(${nombre})`;
  if (!filas[0]) throw new Error(`No está en el catálogo: ${nombre}`);
  return filas[0].nombre;
}

const idProveedor = await proveedorId();

await sql.begin(async (tx) => {
  for (const linea of lineas) {
    const [existente] = await tx<{ id: string }[]>`
      SELECT id FROM productos
      WHERE lower(nombre) = lower(${linea.nombre}) AND lower(detalle) = lower(${linea.detalle}) AND NOT eliminado`;
    if (existente) {
      console.log(`ya estaba: ${linea.nombre} ${linea.detalle}`.trim());
      continue;
    }
    const productoId = crypto.randomUUID();
    await tx`
      INSERT INTO productos (id, nombre, detalle, origen)
      VALUES (${productoId}, ${linea.nombre}, ${linea.detalle}, 'compra')`;
    await tx`
      INSERT INTO compras (id, producto_id, proveedor_id, fecha, unidades_por_paquete, cantidad_paquetes, costo_por_paquete)
      VALUES (
        ${crypto.randomUUID()}, ${productoId}, ${idProveedor}, ${FECHA},
        ${linea.unidadesPorPaquete}, ${linea.cantidadPaquetes}, ${linea.costoPorPaquete}
      )`;
    console.log(`cargado: ${linea.nombre} ${linea.detalle}`.trim());
  }
});

const [mercaderiaFila] = await sql<{ mercaderia: number }[]>`
  SELECT COALESCE(SUM(cantidad_paquetes * costo_por_paquete), 0) AS mercaderia
  FROM compras WHERE proveedor_id = ${idProveedor} AND fecha = ${FECHA}`;
const total = Number(mercaderiaFila.mercaderia);
const [gasto] = await sql<{ id: string }[]>`
  SELECT id FROM gastos WHERE proveedor_id = ${idProveedor} AND fecha = ${FECHA}`;
if (gasto) {
  await sql`UPDATE gastos SET cantidad = 1, precio = ${total}, total = ${total} WHERE id = ${gasto.id}`;
} else {
  const categoria = await nombreCatalogo("categorias_gasto", "Productos");
  const pagadoPor = await nombreCatalogo("pagadores", "Alpodox");
  await sql`
    INSERT INTO gastos (id, fecha, categoria, descripcion, cantidad, precio, pagado_por, total, proveedor_id)
    VALUES (${crypto.randomUUID()}, ${FECHA}, ${categoria}, ${"1 compra en " + PROVEEDOR}, 1, ${total}, ${pagadoPor}, ${total}, ${idProveedor})`;
}

const errores: string[] = [];
const [conteo] = await sql<{ productos: number; compras: number; mercaderia: number; publicaciones: number }[]>`
  SELECT
    COUNT(DISTINCT p.id)::int AS productos,
    COUNT(c.id)::int AS compras,
    COALESCE(SUM(c.cantidad_paquetes * c.costo_por_paquete), 0) AS mercaderia,
    COUNT(pub.id)::int AS publicaciones
  FROM productos p
  JOIN compras c ON c.producto_id = p.id AND c.proveedor_id = ${idProveedor} AND c.fecha = ${FECHA}
  LEFT JOIN publicaciones pub ON pub.producto_id = p.id
  WHERE NOT p.eliminado`;
if (conteo.productos !== lineas.length) errores.push(`productos: ${conteo.productos}, se esperaban ${lineas.length}`);
if (conteo.compras !== lineas.length) errores.push(`compras: ${conteo.compras}, se esperaban ${lineas.length}`);
if (Number(conteo.mercaderia) !== MERCADERIA) errores.push(`mercadería ${conteo.mercaderia}, se esperaban ${MERCADERIA}`);
if (conteo.publicaciones !== 0) errores.push(`publicaciones: ${conteo.publicaciones}`);

const [envios] = await sql<{ n: number }[]>`
  SELECT COUNT(*)::int AS n FROM envios_compra WHERE proveedor_id = ${idProveedor} AND fecha = ${FECHA}`;
if (envios.n !== 0) errores.push(`envíos: ${envios.n}`);

const [gastos] = await sql<{ n: number; total: number }[]>`
  SELECT COUNT(*)::int AS n, COALESCE(SUM(total), 0) AS total
  FROM gastos WHERE proveedor_id = ${idProveedor} AND fecha = ${FECHA}`;
if (gastos.n !== 1 || Number(gastos.total) !== MERCADERIA) {
  errores.push(`gasto: ${gastos.n} filas, total ${gastos.total}`);
}

const [callos] = await sql<{ n: number }[]>`
  SELECT COUNT(*)::int AS n FROM productos
  WHERE detalle = 'Discos abrasivos' AND nombre LIKE 'REPUESTO DE CALLOS%' AND NOT eliminado`;
if (callos.n !== 3) errores.push(`callos con detalle Discos abrasivos: ${callos.n}`);

if (errores.length === 0) {
  console.log(`ok ${conteo.productos} productos, ${conteo.compras} compras, mercadería ${conteo.mercaderia}`);
  console.log("ok un gasto de Glamazone sin envío");
}

await sql.end();
if (errores.length > 0) {
  for (const error of errores) console.error(error);
  process.exitCode = 1;
}
