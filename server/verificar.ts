import { unidadesDeCompra } from "./calculos.js";
import { sql } from "./conexion.js";
import { leerStockYVendidosCuenta } from "./mercadolibre.js";
import { conexionActual, listarVariantesTienda, packsVendidosDeVariante } from "./tiendanube.js";
import type { CuentaMl } from "./types.js";

export type EstadoVerificacion = "coincide" | "de-mas" | "de-menos" | "falta-pack" | "falta-leer";

export type FilaVerificacion = {
  productoId: string;
  nombre: string;
  comprado: number;
  stockUnidades: number | null;
  vendido: number | null;
  stockMasVendido: number | null;
  diferencia: number | null;
  estado: EstadoVerificacion;
  motivo: string | null;
};

type PublicacionVerificar = {
  productoId: string;
  cuenta: CuentaMl;
  numeroPublicacion: string | null;
  unidadesPorPaqueteVenta: number;
};

function normalizarIdPublicacion(valor: string): string {
  return valor.trim().replace(/^#/, "").replace(/^mla/i, "");
}

function packPrincipal(publicaciones: PublicacionVerificar[]): number {
  if (publicaciones.length === 0) return 0;
  const alpodox = publicaciones.filter((fila) => fila.cuenta === "Alpodox");
  const pool = alpodox.length > 0 ? alpodox : publicaciones;
  const conPack = pool.filter((fila) => Number(fila.unidadesPorPaqueteVenta) > 0);
  const base = conPack.length > 0 ? conPack : pool;
  return Number([...base].sort((a, b) => Number(a.unidadesPorPaqueteVenta) - Number(b.unidadesPorPaqueteVenta))[0]?.unidadesPorPaqueteVenta ?? 0);
}

async function stocksTienda(): Promise<Map<string, { stock: number | null; publicada: boolean }> | null> {
  const conexion = await conexionActual();
  if (!conexion) return null;
  try {
    const variantes = await listarVariantesTienda();
    return new Map(variantes.map((fila) => [`${fila.productId}:${fila.variantId}`, { stock: fila.stock, publicada: fila.publicada }]));
  } catch {
    return null;
  }
}

export async function listarVerificacion(): Promise<FilaVerificacion[]> {
  const [productos, compras, publicaciones, vinculos, alpodox, alp, stocksDeTienda] = await Promise.all([
    sql<{ productoId: string; nombre: string }[]>`
      SELECT id AS producto_id, nombre
      FROM productos
      WHERE eliminado = false AND origen = 'compra'
      ORDER BY nombre`,
    sql<{ productoId: string; unidadesPorPaquete: number; cantidadPaquetes: number }[]>`
      SELECT producto_id, unidades_por_paquete, cantidad_paquetes
      FROM compras`,
    sql<PublicacionVerificar[]>`
      SELECT producto_id, cuenta, numero_publicacion, unidades_por_paquete_venta
      FROM publicaciones`,
    sql<{ productoId: string; productId: string; variantId: string; pack: number }[]>`
      SELECT producto_id, product_id, variant_id, unidades_por_pack AS pack
      FROM tiendanube_vinculo`,
    leerStockYVendidosCuenta("Alpodox"),
    leerStockYVendidosCuenta("ALP"),
    stocksTienda(),
  ]);

  const compradoPorProducto = new Map<string, number>();
  for (const compra of compras) {
    const actual = compradoPorProducto.get(compra.productoId) ?? 0;
    compradoPorProducto.set(
      compra.productoId,
      actual + unidadesDeCompra(Number(compra.unidadesPorPaquete), Number(compra.cantidadPaquetes)),
    );
  }

  const pubsPorProducto = new Map<string, PublicacionVerificar[]>();
  for (const fila of publicaciones) {
    const lista = pubsPorProducto.get(fila.productoId) ?? [];
    lista.push(fila);
    pubsPorProducto.set(fila.productoId, lista);
  }
  const vinculoPorProducto = new Map(vinculos.map((fila) => [fila.productoId, fila]));
  const lecturas: Record<CuentaMl, Map<string, { stock: number | null; vendidos: number | null; estado: string | null; titulo: string | null }> | null> = {
    Alpodox: alpodox,
    ALP: alp,
  };

  const filas: FilaVerificacion[] = [];
  for (const producto of productos) {
    const unidades = compradoPorProducto.get(producto.productoId) ?? 0;
    const pubs = (pubsPorProducto.get(producto.productoId) ?? []).filter((fila) => fila.numeroPublicacion);
    const vinculo = vinculoPorProducto.get(producto.productoId);
    if (unidades === 0 && pubs.length === 0 && !vinculo) continue;
    const pack = packPrincipal(pubs);
    const faltaPack = !(pack > 0);
    const comprado = faltaPack ? unidades : unidades / pack;

    let faltaLeerMl = false;
    let faltaLeerTienda = false;
    let stockUnidades = 0;
    let vendido = 0;

    for (const pub of pubs) {
      const lectura = lecturas[pub.cuenta === "ALP" ? "ALP" : "Alpodox"];
      if (!lectura) {
        faltaLeerMl = true;
        break;
      }
      const aviso = lectura.get(normalizarIdPublicacion(pub.numeroPublicacion ?? ""));
      if (!aviso || aviso.stock == null || aviso.vendidos == null) {
        faltaLeerMl = true;
        break;
      }
      if (aviso.estado === "active") stockUnidades += aviso.stock;
      vendido += aviso.vendidos;
    }

    if (vinculo) {
      if (!stocksDeTienda) {
        faltaLeerTienda = true;
      } else {
        const ficha = stocksDeTienda.get(`${vinculo.productId}:${vinculo.variantId}`);
        const packsVendidos = await packsVendidosDeVariante(vinculo.productId, vinculo.variantId);
        if (!ficha || ficha.stock == null || packsVendidos == null) faltaLeerTienda = true;
        else {
          if (ficha.publicada) stockUnidades += ficha.stock;
          vendido += packsVendidos;
        }
      }
    }

    if (faltaLeerMl || faltaLeerTienda) {
      filas.push({
        productoId: producto.productoId,
        nombre: producto.nombre,
        comprado,
        stockUnidades: null,
        vendido: null,
        stockMasVendido: null,
        diferencia: null,
        estado: "falta-leer",
        motivo: faltaLeerMl ? "Falta leer Mercado Libre" : "Falta leer Tienda Nube",
      });
      continue;
    }
    if (faltaPack) {
      filas.push({
        productoId: producto.productoId,
        nombre: producto.nombre,
        comprado,
        stockUnidades: null,
        vendido: null,
        stockMasVendido: null,
        diferencia: null,
        estado: "falta-pack",
        motivo: "faltan las unidades de venta para calcular",
      });
      continue;
    }

    const stockMasVendido = stockUnidades + vendido;
    const diferencia = stockMasVendido - comprado;
    const estado: EstadoVerificacion = diferencia === 0 ? "coincide" : diferencia > 0 ? "de-mas" : "de-menos";
    filas.push({
      productoId: producto.productoId,
      nombre: producto.nombre,
      comprado,
      stockUnidades,
      vendido,
      stockMasVendido,
      diferencia,
      estado,
      motivo: null,
    });
  }
  return filas;
}
