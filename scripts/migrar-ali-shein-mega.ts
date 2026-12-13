import { sql } from "../server/conexion.ts";

type Pack = { unidades: number; precio: number; recibido: number };

type Linea = {
  proveedor: string;
  fecha: string;
  nombre: string;
  detalle: string;
  unidadesPorPaquete: number;
  cantidadPaquetes: number;
  costoPorPaquete: number;
  pack?: Pack;
};

const precioAli: Pack = { unidades: 2, precio: 13000, recibido: 9720 };

const lineas: Linea[] = [
  {
    proveedor: "AliExpress",
    fecha: "2026-11-09",
    nombre: "ALMOHADILLAS PARA CALLOS",
    detalle: "OVALADAS",
    unidadesPorPaquete: 60,
    cantidadPaquetes: 2,
    costoPorPaquete: 15315,
    pack: precioAli,
  },
  {
    proveedor: "AliExpress",
    fecha: "2026-11-09",
    nombre: "ALMOHADILLAS PARA CALLOS",
    detalle: "CIRCULARES",
    unidadesPorPaquete: 60,
    cantidadPaquetes: 2,
    costoPorPaquete: 15498,
    pack: precioAli,
  },
  {
    proveedor: "AliExpress",
    fecha: "2026-11-09",
    nombre: "PROTECTORES 4 Y 5 DEDO",
    detalle: "TIPO GOTA",
    unidadesPorPaquete: 4,
    cantidadPaquetes: 25,
    costoPorPaquete: 5751,
    pack: precioAli,
  },
  {
    proveedor: "Shein",
    fecha: "2026-11-26",
    nombre: "DEDALES GAMER",
    detalle: "",
    unidadesPorPaquete: 120,
    cantidadPaquetes: 1,
    costoPorPaquete: 10199,
  },
  {
    proveedor: "Shein",
    fecha: "2026-11-30",
    nombre: "ALMOHADILLA CIRCULAR VIOLETA/TRANSPARENTE",
    detalle: "",
    unidadesPorPaquete: 3,
    cantidadPaquetes: 3,
    costoPorPaquete: 5416,
  },
  compra("2026-10-26", "SEPARADORES SIMPLES", "DOBLE T", 2, 15, 2009, 2, 13000, 9720),
  compra("2026-10-26", "TALONERA ESPOLON", "COLOR AZUL", 2, 2, 3800, 2, 19000, 13410),
  compra("2026-10-26", "PLANTILLA SILICONA", "COLOR GRIS", 2, 1, 6600, 2, 19990, 14251),
  compra("2026-10-26", "PUNTERA SILICONA BALLET", "PUNTAS PROTECTORAS", 2, 4, 2371, 2, 13000, 9590),
  compra("2026-10-26", "SEPARADOR DEDO EN GARRA", "3 ORIFICIOS", 2, 15, 1900, 2, 11990, 8861),
  compra("2026-10-26", "SEPARADOR DE DEDOS", "COMPLETO BLANCO", 2, 15, 1996, 2, 15000, 10010),
  compra("2026-10-26", "SEPARADOR ANILLO DE SILICONA", "1 ORIFICIO", 2, 15, 2500, 2, 14000, 10570),
  compra("2026-10-26", "SEPARADOR DOBLE DEDO", "TIPO GOTA 2 ORIFICIOS", 2, 15, 2000, 2, 15000, 10010),
  compra("2026-12-07", "PLANTILLAS CALEFACCION", "PLANTA DEL PIE", 2, 3, 1800),
  compra("2026-12-07", "FRESAS PUNTAS DIAMANTADAS", "3,2 Mm", 30, 10, 5614),
  compra("2026-12-07", "ALMOHADILLA PARCHE ADHESIVA", "TALON Y PIE", 2, 10, 1700),
  compra("2026-12-07", "SEPARADOR DEDOS GEL", "TIPO TABA", 2, 4, 2009),
  compra("2026-12-07", "SEPARADOR SILICONA", "5 DEDOS", 2, 8, 1996),
  compra("2026-12-07", "SEPARADOR ANILLO DE SILICONA", "1 ORIFICIO", 2, 6, 2500),
  compra("2026-12-07", "SEPARADOR DOBLE DEDO", "TIPO GOTA 2 ORIFICIOS", 2, 19, 2000),
  compra("2026-12-07", "PROTECTOR METATARSO", "ANTIDESLIZANTE PARA ZAPATO", 2, 8, 1746),
];

function compra(
  fecha: string,
  nombre: string,
  detalle: string,
  unidadesPorPaquete: number,
  cantidadPaquetes: number,
  costoPorPaquete: number,
  unidadesVenta?: number,
  precio?: number,
  recibido?: number,
): Linea {
  return {
    proveedor: "Mega Cuper",
    fecha,
    nombre,
    detalle,
    unidadesPorPaquete,
    cantidadPaquetes,
    costoPorPaquete,
    pack: unidadesVenta !== undefined && precio !== undefined && recibido !== undefined
      ? { unidades: unidadesVenta, precio, recibido }
      : undefined,
  };
}

function titulo(linea: Linea): string {
  const nombre = [linea.nombre, linea.detalle].filter(Boolean).join(" ");
  return `${nombre} x${linea.pack?.unidades}`;
}

async function idProveedor(nombre: string): Promise<string> {
  const [fila] = await sql<{ id: string }[]>`SELECT id FROM proveedores WHERE lower(nombre) = lower(${nombre})`;
  if (!fila) throw new Error(`El proveedor "${nombre}" no está en el catálogo.`);
  return fila.id;
}

async function idProducto(nombre: string, detalle: string): Promise<{ id: string; creado: boolean }> {
  const [existente] = await sql<{ id: string }[]>`
    SELECT id FROM productos
    WHERE lower(nombre) = lower(${nombre}) AND lower(detalle) = lower(${detalle}) AND NOT eliminado`;
  if (existente) return { id: existente.id, creado: false };
  const id = crypto.randomUUID();
  await sql`
    INSERT INTO productos (id, nombre, detalle, origen)
    VALUES (${id}, ${nombre}, ${detalle}, 'compra')`;
  return { id, creado: true };
}

const creados: string[] = [];
const yaEstaban: string[] = [];

const fechaCorregida = await sql`
  UPDATE compras c
  SET fecha = '2026-11-12'
  FROM productos p, proveedores pr
  WHERE c.producto_id = p.id
    AND c.proveedor_id = pr.id
    AND p.nombre = 'DEDALES DE SILICONA'
    AND pr.nombre = 'Shein'
    AND c.fecha = '2026-10-12'
    AND c.unidades_por_paquete = 200
    AND c.cantidad_paquetes = 3
    AND c.costo_por_paquete = 13009.5`;
console.log(`fecha Shein 12/10 → 12/11: ${fechaCorregida.count} compra`);

for (const linea of lineas) {
  const proveedorId = await idProveedor(linea.proveedor);
  const producto = await idProducto(linea.nombre, linea.detalle);
  const etiqueta = `${linea.proveedor} ${linea.fecha} ${linea.nombre} ${linea.detalle}`.trim();
  if (producto.creado) creados.push(etiqueta);
  else yaEstaban.push(etiqueta);

  const [compraExistente] = await sql<{ id: string }[]>`
    SELECT id FROM compras
    WHERE producto_id = ${producto.id}
      AND proveedor_id = ${proveedorId}
      AND fecha = ${linea.fecha}
      AND unidades_por_paquete = ${linea.unidadesPorPaquete}
      AND cantidad_paquetes = ${linea.cantidadPaquetes}
      AND costo_por_paquete = ${linea.costoPorPaquete}`;
  if (!compraExistente) {
    await sql`
      INSERT INTO compras (id, producto_id, proveedor_id, fecha, unidades_por_paquete, cantidad_paquetes, costo_por_paquete)
      VALUES (
        ${crypto.randomUUID()}, ${producto.id}, ${proveedorId}, ${linea.fecha},
        ${linea.unidadesPorPaquete}, ${linea.cantidadPaquetes}, ${linea.costoPorPaquete}
      )`;
  }

  if (linea.pack) {
    const [publicacion] = await sql<{ id: string }[]>`
      SELECT id FROM publicaciones
      WHERE producto_id = ${producto.id}
        AND unidades_por_paquete_venta = ${linea.pack.unidades}
        AND precio_publicado = ${linea.pack.precio}
        AND total_recibido = ${linea.pack.recibido}`;
    if (!publicacion) {
      await sql`
        INSERT INTO publicaciones (
          id, producto_id, cuenta, numero_publicacion, titulo,
          unidades_por_paquete_venta, precio_publicado, total_recibido
        ) VALUES (
          ${crypto.randomUUID()}, ${producto.id}, 'Alpodox', ${null}, ${titulo(linea)},
          ${linea.pack.unidades}, ${linea.pack.precio}, ${linea.pack.recibido}
        )`;
    }
  }
}

const esperados: [string, string, number][] = [
  ["AliExpress", "AliExpress", 205401],
  ["Shein", "Shein", 26447],
  ["Mega Cuper", "Mega Cuper", 349271],
];

const errores: string[] = [];
for (const [rotulo, proveedor, esperado] of esperados) {
  const nombres = [...new Set(lineas.filter((linea) => linea.proveedor === proveedor).map((linea) => linea.nombre))];
  const [fila] = await sql<{ total: number }[]>`
    SELECT COALESCE(SUM(c.cantidad_paquetes * c.costo_por_paquete), 0) AS total
    FROM compras c
    JOIN productos p ON p.id = c.producto_id
    JOIN proveedores pr ON pr.id = c.proveedor_id
    WHERE pr.nombre = ${proveedor} AND p.nombre = ANY(${nombres})`;
  const total = Number(fila.total);
  if (Math.abs(total - esperado) > 0.001) errores.push(`${rotulo}: base ${total}, esperado ${esperado}`);
  else console.log(`ok ${rotulo}: ${total}`);
}

const [sheinFecha] = await sql<{ n: number }[]>`
  SELECT COUNT(*)::int AS n
  FROM compras c
  JOIN productos p ON p.id = c.producto_id
  JOIN proveedores pr ON pr.id = c.proveedor_id
  WHERE p.nombre = 'DEDALES DE SILICONA' AND pr.nombre = 'Shein'
    AND c.fecha = '2026-11-12' AND c.costo_por_paquete = 13009.5`;
if (sheinFecha.n !== 1) errores.push(`compra Shein 12/11: hay ${sheinFecha.n}, se esperaba 1`);
else console.log("ok dedales silicona Shein en 12/11/2026");

console.log(`productos nuevos: ${creados.length}`);
for (const linea of creados) console.log(`  + ${linea}`);
console.log(`productos que ya existían: ${yaEstaban.length}`);

await sql.end();
if (errores.length > 0) {
  for (const error of errores) console.error(error);
  process.exitCode = 1;
}
