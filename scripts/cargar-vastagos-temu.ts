import { readFile } from "node:fs/promises";
import { BUCKET_IMAGENES, sql, storage } from "../server/conexion.ts";

type Linea = {
  fecha: string;
  unidadesPorPaquete: number;
  cantidadPaquetes: number;
  costoPorPaquete: number;
};

type ProductoCarga = {
  nombre: string;
  detalle: string;
  lineas: Linea[];
  unidades: number;
  mercaderia: number;
  compras: number;
};

const productos: ProductoCarga[] = [
  {
    nombre: "Vástagos 2,35",
    detalle: "Diámetro 2,35 mm",
    unidades: 415,
    mercaderia: 133179,
    compras: 9,
    lineas: [
      { fecha: "2026-05-13", unidadesPorPaquete: 20, cantidadPaquetes: 3, costoPorPaquete: 4570 },
      { fecha: "2026-05-13", unidadesPorPaquete: 20, cantidadPaquetes: 3, costoPorPaquete: 4801 },
      { fecha: "2026-06-10", unidadesPorPaquete: 20, cantidadPaquetes: 1, costoPorPaquete: 8326 },
      { fecha: "2026-06-10", unidadesPorPaquete: 20, cantidadPaquetes: 1, costoPorPaquete: 7859 },
      { fecha: "2026-07-28", unidadesPorPaquete: 5, cantidadPaquetes: 3, costoPorPaquete: 2676 },
      { fecha: "2026-07-28", unidadesPorPaquete: 20, cantidadPaquetes: 3, costoPorPaquete: 5699 },
      { fecha: "2026-07-28", unidadesPorPaquete: 20, cantidadPaquetes: 3, costoPorPaquete: 10022 },
      { fecha: "2026-07-28", unidadesPorPaquete: 20, cantidadPaquetes: 3, costoPorPaquete: 5531 },
      { fecha: "2026-07-28", unidadesPorPaquete: 20, cantidadPaquetes: 3, costoPorPaquete: 5699 },
    ],
  },
  {
    nombre: "Vástagos 1/8",
    detalle: "Diámetro 1/8",
    unidades: 55,
    mercaderia: 32782,
    compras: 6,
    lineas: [
      { fecha: "2026-06-10", unidadesPorPaquete: 5, cantidadPaquetes: 1, costoPorPaquete: 3615 },
      { fecha: "2026-06-10", unidadesPorPaquete: 5, cantidadPaquetes: 1, costoPorPaquete: 3723 },
      { fecha: "2026-07-28", unidadesPorPaquete: 5, cantidadPaquetes: 3, costoPorPaquete: 2948 },
      { fecha: "2026-07-28", unidadesPorPaquete: 5, cantidadPaquetes: 3, costoPorPaquete: 2948 },
      { fecha: "2026-07-28", unidadesPorPaquete: 5, cantidadPaquetes: 2, costoPorPaquete: 2540 },
      { fecha: "2026-07-28", unidadesPorPaquete: 5, cantidadPaquetes: 1, costoPorPaquete: 2676 },
    ],
  },
];

function fotoEnElProyecto(): string {
  return "C:/Users/Usuario/.cursor/projects/e-ALPODOX-Alpodox/assets/Vastagos-f2565919-de7e-4807-96a2-90d81a1ddbb9.jpg";
}

async function proveedorTemu(): Promise<string> {
  const [existente] = await sql<{ id: string }[]>`
    SELECT id FROM proveedores WHERE lower(nombre) = 'temu'`;
  if (existente) return existente.id;
  const id = crypto.randomUUID();
  await sql`INSERT INTO proveedores (id, nombre) VALUES (${id}, 'Temu')`;
  console.log("proveedor Temu creado");
  return id;
}

async function subirFoto(): Promise<string> {
  const buffer = await readFile(fotoEnElProyecto());
  const nombre = `${crypto.randomUUID()}.jpg`;
  const { error } = await storage.from(BUCKET_IMAGENES).upload(nombre, buffer, { contentType: "image/jpeg" });
  if (error) throw new Error(`No se pudo guardar la foto: ${error.message}`);
  console.log(`foto subida: ${nombre}`);
  return nombre;
}

async function productoExistente(nombre: string): Promise<{ id: string; imagen: string | null } | null> {
  const [fila] = await sql<{ id: string; imagen: string | null }[]>`
    SELECT id, imagen FROM productos WHERE lower(nombre) = lower(${nombre}) AND NOT eliminado`;
  return fila ?? null;
}

const proveedorId = await proveedorTemu();
const faltantes = [];
for (const producto of productos) {
  const existente = await productoExistente(producto.nombre);
  if (existente) {
    console.log(`ya estaba: ${producto.nombre}`);
    continue;
  }
  faltantes.push(producto);
}

let imagen: string | null = null;
if (faltantes.length > 0) {
  const [conFoto] = await sql<{ imagen: string }[]>`
    SELECT imagen FROM productos
    WHERE lower(nombre) IN ('vástagos 2,35', 'vástagos 1/8') AND imagen IS NOT NULL AND NOT eliminado
    LIMIT 1`;
  imagen = conFoto?.imagen ?? await subirFoto();

  await sql.begin(async (tx) => {
    for (const producto of faltantes) {
      const productoId = crypto.randomUUID();
      await tx`
        INSERT INTO productos (id, nombre, detalle, imagen, origen)
        VALUES (${productoId}, ${producto.nombre}, ${producto.detalle}, ${imagen}, 'compra')`;
      for (const linea of producto.lineas) {
        await tx`
          INSERT INTO compras (id, producto_id, proveedor_id, fecha, unidades_por_paquete, cantidad_paquetes, costo_por_paquete)
          VALUES (
            ${crypto.randomUUID()}, ${productoId}, ${proveedorId}, ${linea.fecha},
            ${linea.unidadesPorPaquete}, ${linea.cantidadPaquetes}, ${linea.costoPorPaquete}
          )`;
      }
      console.log(`cargado: ${producto.nombre} (${producto.lineas.length} compras)`);
    }
  });
}

const errores: string[] = [];
const imagenes = new Set<string>();
for (const producto of productos) {
  const [fila] = await sql<{
    compras: number;
    unidades: number;
    mercaderia: number;
    imagen: string | null;
    publicaciones: number;
  }[]>`
    SELECT
      COUNT(c.id)::int AS compras,
      COALESCE(SUM(c.unidades_por_paquete * c.cantidad_paquetes), 0) AS unidades,
      COALESCE(SUM(c.cantidad_paquetes * c.costo_por_paquete), 0) AS mercaderia,
      p.imagen,
      (SELECT COUNT(*)::int FROM publicaciones pub WHERE pub.producto_id = p.id) AS publicaciones
    FROM productos p
    LEFT JOIN compras c ON c.producto_id = p.id
    WHERE lower(p.nombre) = lower(${producto.nombre}) AND NOT p.eliminado
    GROUP BY p.id, p.imagen`;
  if (!fila) {
    errores.push(`${producto.nombre}: no está`);
    continue;
  }
  if (fila.imagen) imagenes.add(fila.imagen);
  if (fila.compras !== producto.compras) errores.push(`${producto.nombre}: ${fila.compras} compras, se esperaban ${producto.compras}`);
  if (Number(fila.unidades) !== producto.unidades) errores.push(`${producto.nombre}: ${fila.unidades} unidades, se esperaban ${producto.unidades}`);
  if (Number(fila.mercaderia) !== producto.mercaderia) errores.push(`${producto.nombre}: mercadería ${fila.mercaderia}, se esperaban ${producto.mercaderia}`);
  if (fila.publicaciones !== 0) errores.push(`${producto.nombre}: ${fila.publicaciones} publicaciones`);
  else console.log(`ok ${producto.nombre}: ${fila.compras} compras, ${fila.unidades} u, ${fila.mercaderia}`);
}

if (imagenes.size !== 1) errores.push(`fotos distintas: ${[...imagenes].join(", ") || "ninguna"}`);
else console.log(`ok misma foto: ${[...imagenes][0]}`);

const [dias] = await sql<{ n: number }[]>`
  SELECT COUNT(DISTINCT fecha)::int AS n FROM compras WHERE proveedor_id = ${proveedorId}`;
const [gastos] = await sql<{ n: number }[]>`
  SELECT COUNT(*)::int AS n FROM gastos WHERE proveedor_id = ${proveedorId}`;
if (gastos.n !== dias.n) errores.push(`gastos de Temu: ${gastos.n}, días de compra: ${dias.n}`);
else console.log(`ok ${gastos.n} gastos de Temu, uno por día`);

await sql.end();
if (errores.length > 0) {
  for (const error of errores) console.error(error);
  process.exitCode = 1;
}
