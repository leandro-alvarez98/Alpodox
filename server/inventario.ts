import { sql } from "./conexion.js";
import { leerStocksCuenta } from "./mercadolibre.js";
import { conexionActual, listarVariantesTienda } from "./tiendanube.js";
import type { CuentaMl } from "./types.js";

export type FilaInventario = {
  productoId: string;
  nombre: string;
  imagen: string | null;
  origen: string;
  publicacionesAlpodox: number;
  publicacionesAlp: number;
  stockAlpodox: number | null;
  stockAlp: number | null;
  vinculadoTienda: boolean;
  stockTienda: number | null;
  faltaLeerAlpodox: boolean;
  faltaLeerAlp: boolean;
  faltaLeerTienda: boolean;
  faltaLeerMercadoLibre: boolean;
  stockTotal: number | null;
};

type PublicacionStock = {
  productoId: string;
  cuenta: CuentaMl;
  numeroPublicacion: string | null;
};

type CanalLeido = {
  publicaciones: number;
  stock: number | null;
  faltaLeer: boolean;
};

function normalizarIdPublicacion(valor: string): string {
  return valor.trim().replace(/^#/, "").replace(/^mla/i, "");
}

function leerCanal(numeros: string[], stocks: Map<string, number | null> | null): CanalLeido {
  if (numeros.length === 0) return { publicaciones: 0, stock: null, faltaLeer: false };
  if (!stocks) return { publicaciones: numeros.length, stock: null, faltaLeer: true };
  let suma = 0;
  for (const numero of numeros) {
    const stock = stocks.get(normalizarIdPublicacion(numero));
    if (stock == null) return { publicaciones: numeros.length, stock: null, faltaLeer: true };
    suma += stock;
  }
  return { publicaciones: numeros.length, stock: suma, faltaLeer: false };
}

async function stocksTienda(): Promise<Map<string, number | null> | null> {
  const conexion = await conexionActual();
  if (!conexion) return null;
  try {
    const variantes = await listarVariantesTienda();
    return new Map(variantes.map((fila) => [`${fila.productId}:${fila.variantId}`, fila.stock]));
  } catch {
    return null;
  }
}

export async function listarInventario(): Promise<FilaInventario[]> {
  const [productos, publicaciones, vinculos, stocksAlpodox, stocksAlp, stocksDeTienda] = await Promise.all([
    sql<{ productoId: string; nombre: string; imagen: string | null; origen: string }[]>`
      SELECT id AS producto_id, nombre, imagen, origen
      FROM productos
      WHERE eliminado = false
      ORDER BY nombre`,
    sql<PublicacionStock[]>`
      SELECT producto_id, cuenta, numero_publicacion
      FROM publicaciones`,
    sql<{ productoId: string; productId: string; variantId: string }[]>`
      SELECT producto_id, product_id, variant_id
      FROM tiendanube_vinculo`,
    leerStocksCuenta("Alpodox"),
    leerStocksCuenta("ALP"),
    stocksTienda(),
  ]);

  const pubsPorProducto = new Map<string, PublicacionStock[]>();
  for (const fila of publicaciones) {
    const lista = pubsPorProducto.get(fila.productoId) ?? [];
    lista.push(fila);
    pubsPorProducto.set(fila.productoId, lista);
  }
  const vinculoPorProducto = new Map(vinculos.map((fila) => [fila.productoId, fila]));

  return productos.map((producto) => {
    const pubs = pubsPorProducto.get(producto.productoId) ?? [];
    const numeros = (cuenta: CuentaMl) =>
      pubs
        .filter((fila) => fila.cuenta === cuenta && fila.numeroPublicacion)
        .map((fila) => fila.numeroPublicacion ?? "");
    const alpodox = leerCanal(numeros("Alpodox"), stocksAlpodox);
    const alp = leerCanal(numeros("ALP"), stocksAlp);
    const vinculo = vinculoPorProducto.get(producto.productoId);
    const vinculadoTienda = Boolean(vinculo);
    let stockTienda: number | null = null;
    let faltaLeerTienda = false;
    if (vinculo) {
      if (!stocksDeTienda) {
        faltaLeerTienda = true;
      } else {
        const stock = stocksDeTienda.get(`${vinculo.productId}:${vinculo.variantId}`);
        if (stock == null) faltaLeerTienda = true;
        else stockTienda = stock;
      }
    }
    const faltaLeerMercadoLibre = alpodox.faltaLeer || alp.faltaLeer;
    let stockTotal: number | null = null;
    if (!faltaLeerMercadoLibre && !faltaLeerTienda) {
      let suma = 0;
      let hay = false;
      if (alpodox.stock != null) {
        suma += alpodox.stock;
        hay = true;
      }
      if (alp.stock != null) {
        suma += alp.stock;
        hay = true;
      }
      if (stockTienda != null) {
        suma += stockTienda;
        hay = true;
      }
      stockTotal = hay ? suma : null;
    }
    return {
      productoId: producto.productoId,
      nombre: producto.nombre,
      imagen: producto.imagen,
      origen: producto.origen,
      publicacionesAlpodox: alpodox.publicaciones,
      publicacionesAlp: alp.publicaciones,
      stockAlpodox: alpodox.stock,
      stockAlp: alp.stock,
      vinculadoTienda,
      stockTienda,
      faltaLeerAlpodox: alpodox.faltaLeer,
      faltaLeerAlp: alp.faltaLeer,
      faltaLeerTienda,
      faltaLeerMercadoLibre,
      stockTotal,
    };
  });
}

export async function procesarAvisoMl(_aviso: { topic?: unknown; resource?: unknown; user_id?: unknown }): Promise<void> {
  // La venta descuenta la publicación. Alpodox vuelve a leer ese stock.
}

export async function procesarPedidoTienda(_pedidoId: string): Promise<void> {
  // La venta descuenta la ficha. Alpodox vuelve a leer ese stock.
}
