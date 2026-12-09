import { initDb, migrarSiNoExiste, type ProductoMigrado } from "../server/db.ts";

const PROVEEDOR = "Halfsock";
const AGOSTO = "2026-08-12";
const OCTUBRE = "2026-10-20";

type Fila = {
  nombre: string;
  fecha: string;
  pack: number;
  publicado: number;
  recibido: number;
};

const filas: Fila[] = [
  { nombre: "Media Caña lisa negra", fecha: AGOSTO, pack: 17900, publicado: 23000, recibido: 15830 },
  { nombre: "Media Caña modelo blanco", fecha: AGOSTO, pack: 17900, publicado: 23000, recibido: 16635 },
  { nombre: "Media Caña gris melange", fecha: AGOSTO, pack: 17900, publicado: 23000, recibido: 16635 },
  { nombre: "Antideslizante Deportiva argentina", fecha: AGOSTO, pack: 26400, publicado: 30000, recibido: 21990 },
  { nombre: "Antideslizante Deportiva azules", fecha: AGOSTO, pack: 26400, publicado: 30000, recibido: 21990 },
  { nombre: "Soquete algodon liso negro", fecha: AGOSTO, pack: 11490, publicado: 18000, recibido: 12430 },
  { nombre: "Soquete algodon liso blanco", fecha: AGOSTO, pack: 11490, publicado: 18000, recibido: 12430 },
  { nombre: "Soquete algodon gris melange", fecha: AGOSTO, pack: 11490, publicado: 18000, recibido: 12430 },
  { nombre: "simpson", fecha: AGOSTO, pack: 15900, publicado: 18000, recibido: 12745 },
  { nombre: "Media Caña adidas", fecha: OCTUBRE, pack: 18900, publicado: 25000, recibido: 18000 },
  { nombre: "Media caña Rosa y gris", fecha: OCTUBRE, pack: 17900, publicado: 23000, recibido: 16635 },
  { nombre: "Soquete algodon liso negro", fecha: OCTUBRE, pack: 11490, publicado: 18000, recibido: 12470 },
  { nombre: "Soquete algodon liso blanco", fecha: OCTUBRE, pack: 11490, publicado: 18000, recibido: 12470 },
  { nombre: "Media Caña lisa negra", fecha: OCTUBRE, pack: 17900, publicado: 23000, recibido: 15830 },
];

function productos(): ProductoMigrado[] {
  const porNombre = new Map<string, ProductoMigrado>();
  for (const fila of filas) {
    let producto = porNombre.get(fila.nombre);
    if (!producto) {
      producto = { nombre: fila.nombre, detalle: "", imagen: null, compras: [], publicaciones: [] };
      porNombre.set(fila.nombre, producto);
    }
    producto.compras.push({
      fecha: fila.fecha,
      proveedor: PROVEEDOR,
      unidadesPorPaquete: 12,
      cantidadPaquetes: 1,
      costoPorPaquete: fila.pack,
    });
    producto.publicaciones = [
      {
        titulo: `${fila.nombre} x3`,
        unidadesPorPaqueteVenta: 3,
        precioPublicado: fila.publicado,
        totalRecibido: fila.recibido,
      },
    ];
  }
  return [...porNombre.values()];
}

function suma(fecha: string): number {
  return filas.filter((fila) => fila.fecha === fecha).reduce((total, fila) => total + fila.pack, 0);
}

const agosto = suma(AGOSTO);
const octubre = suma(OCTUBRE);
if (agosto !== 156870) throw new Error(`Agosto dio ${agosto}, se esperaba 156870.`);
if (octubre !== 77680) throw new Error(`Octubre dio ${octubre}, se esperaba 77680.`);

initDb();
const lista = productos();
if (lista.length !== 11) throw new Error(`Se armaron ${lista.length} productos, se esperaban 11.`);

for (const producto of lista) {
  const entro = migrarSiNoExiste(producto);
  console.log(
    `${entro ? "migrado" : "ya estaba"} ${producto.nombre}: ${producto.compras.length} compras, ${producto.publicaciones.length} publicación`,
  );
}
