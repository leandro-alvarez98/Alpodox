import { sql } from "./conexion.js";
import { leerStockYVendidosCuenta } from "./mercadolibre.js";
import { conexionActual, listarVariantesTienda } from "./tiendanube.js";
import type { CuentaMl } from "./types.js";

export type CanalInventario = CuentaMl | "Tienda Nube";

export type PublicacionInventario = {
  id: string;
  canal: CanalInventario;
  numeroPublicacion: string | null;
  titulo: string;
  estado: string | null;
  stock: number | null;
  faltaLeer: boolean;
};

export type FilaInventario = {
  productoId: string;
  nombre: string;
  imagen: string | null;
  origen: string;
  proveedor: string;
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
  publicaciones: PublicacionInventario[];
};

type PublicacionStock = {
  id: string;
  productoId: string;
  cuenta: CuentaMl;
  numeroPublicacion: string | null;
  titulo: string;
};

type LecturaAviso = {
  stock: number | null;
  estado: string | null;
  titulo: string | null;
};

type CanalLeido = {
  publicaciones: number;
  stock: number | null;
  faltaLeer: boolean;
};

type FichaTiendaLeida = {
  stock: number | null;
  publicada: boolean;
  nombre: string;
};

function normalizarIdPublicacion(valor: string): string {
  return valor.trim().replace(/^#/, "").replace(/^mla/i, "");
}

function leerCanal(numeros: string[], lecturas: Map<string, LecturaAviso> | null): CanalLeido {
  if (numeros.length === 0) return { publicaciones: 0, stock: null, faltaLeer: false };
  if (!lecturas) return { publicaciones: numeros.length, stock: null, faltaLeer: true };
  let stockActivo = 0;
  for (const numero of numeros) {
    const aviso = lecturas.get(normalizarIdPublicacion(numero));
    if (!aviso || aviso.stock == null || !aviso.estado) {
      return { publicaciones: numeros.length, stock: null, faltaLeer: true };
    }
    if (aviso.estado === "active") stockActivo += aviso.stock;
  }
  return { publicaciones: numeros.length, stock: stockActivo, faltaLeer: false };
}

async function stocksTienda(): Promise<Map<string, FichaTiendaLeida> | null> {
  const conexion = await conexionActual();
  if (!conexion) return null;
  try {
    const variantes = await listarVariantesTienda();
    return new Map(variantes.map((fila) => [`${fila.productId}:${fila.variantId}`, { stock: fila.stock, publicada: fila.publicada, nombre: fila.nombre }]));
  } catch {
    return null;
  }
}

const PROVEEDOR_SIN_ASIGNAR = "Sin asignar";
const ETIQUETA_FABRICACION_PROPIA = "Fabricación propia";
const ORDEN_CANAL: Record<CanalInventario, number> = { Alpodox: 0, ALP: 1, "Tienda Nube": 2 };

function proveedorDeProducto(origen: string, nombres: string[]): string {
  if (origen === "fabricacion") return ETIQUETA_FABRICACION_PROPIA;
  const set = new Set(nombres.map((nombre) => nombre.trim()).filter((nombre) => nombre && nombre !== PROVEEDOR_SIN_ASIGNAR));
  if (set.size === 0) return PROVEEDOR_SIN_ASIGNAR;
  return [...set].sort((a, b) => a.localeCompare(b, "es")).join(", ");
}

function rangoEstado(fila: PublicacionInventario): number {
  if (fila.estado === "active") return 0;
  if (fila.estado === "paused") return 1;
  return 2;
}

function ordenarPublicaciones(filas: PublicacionInventario[]): PublicacionInventario[] {
  return [...filas].sort((a, b) => {
    const porEstado = rangoEstado(a) - rangoEstado(b);
    if (porEstado !== 0) return porEstado;
    const porCanal = ORDEN_CANAL[a.canal] - ORDEN_CANAL[b.canal];
    if (porCanal !== 0) return porCanal;
    return a.titulo.localeCompare(b.titulo, "es");
  });
}

function publicacionMl(
  fila: PublicacionStock,
  lecturas: Map<string, LecturaAviso> | null,
): PublicacionInventario {
  const numero = fila.numeroPublicacion?.trim() || null;
  const tituloLocal = fila.titulo.trim();
  if (!numero) {
    return {
      id: fila.id,
      canal: fila.cuenta,
      numeroPublicacion: null,
      titulo: tituloLocal || "Sin número",
      estado: null,
      stock: null,
      faltaLeer: false,
    };
  }
  if (!lecturas) {
    return {
      id: fila.id,
      canal: fila.cuenta,
      numeroPublicacion: numero,
      titulo: tituloLocal || "Falta leer",
      estado: null,
      stock: null,
      faltaLeer: true,
    };
  }
  const aviso = lecturas.get(normalizarIdPublicacion(numero));
  if (!aviso || aviso.stock == null || !aviso.estado) {
    return {
      id: fila.id,
      canal: fila.cuenta,
      numeroPublicacion: numero,
      titulo: aviso?.titulo || tituloLocal || "Falta leer",
      estado: aviso?.estado ?? null,
      stock: aviso?.stock ?? null,
      faltaLeer: true,
    };
  }
  return {
    id: fila.id,
    canal: fila.cuenta,
    numeroPublicacion: numero,
    titulo: aviso.titulo || tituloLocal || "Falta leer",
    estado: aviso.estado,
    stock: aviso.stock,
    faltaLeer: false,
  };
}

export async function listarInventario(): Promise<FilaInventario[]> {
  const [productos, publicaciones, vinculos, compras, stocksAlpodox, stocksAlp, stocksDeTienda] = await Promise.all([
    sql<{ productoId: string; nombre: string; imagen: string | null; origen: string }[]>`
      SELECT id AS producto_id, nombre, imagen, origen
      FROM productos
      WHERE eliminado = false
      ORDER BY nombre`,
    sql<PublicacionStock[]>`
      SELECT id, producto_id, cuenta, numero_publicacion, titulo
      FROM publicaciones`,
    sql<{ productoId: string; productId: string; variantId: string }[]>`
      SELECT producto_id, product_id, variant_id
      FROM tiendanube_vinculo`,
    sql<{ productoId: string; proveedor: string }[]>`
      SELECT c.producto_id, p.nombre AS proveedor
      FROM compras c
      JOIN proveedores p ON p.id = c.proveedor_id`,
    leerStockYVendidosCuenta("Alpodox"),
    leerStockYVendidosCuenta("ALP"),
    stocksTienda(),
  ]);

  const pubsPorProducto = new Map<string, PublicacionStock[]>();
  for (const fila of publicaciones) {
    const lista = pubsPorProducto.get(fila.productoId) ?? [];
    lista.push(fila);
    pubsPorProducto.set(fila.productoId, lista);
  }
  const vinculoPorProducto = new Map(vinculos.map((fila) => [fila.productoId, fila]));
  const proveedoresPorProducto = new Map<string, string[]>();
  for (const fila of compras) {
    const lista = proveedoresPorProducto.get(fila.productoId) ?? [];
    lista.push(fila.proveedor);
    proveedoresPorProducto.set(fila.productoId, lista);
  }

  return productos.flatMap((producto) => {
    const pubs = pubsPorProducto.get(producto.productoId) ?? [];
    const tieneCompra = (proveedoresPorProducto.get(producto.productoId) ?? []).length > 0;
    const vinculoPrevio = vinculoPorProducto.get(producto.productoId);
    if (producto.origen !== "fabricacion" && !tieneCompra && pubs.length === 0 && !vinculoPrevio) return [];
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
    let fichaTienda: FichaTiendaLeida | undefined;
    if (vinculo) {
      if (!stocksDeTienda) {
        faltaLeerTienda = true;
      } else {
        fichaTienda = stocksDeTienda.get(`${vinculo.productId}:${vinculo.variantId}`);
        if (!fichaTienda || fichaTienda.stock == null) faltaLeerTienda = true;
        else stockTienda = fichaTienda.publicada ? fichaTienda.stock : 0;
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
    const detalle: PublicacionInventario[] = pubs.map((fila) =>
      publicacionMl(fila, fila.cuenta === "Alpodox" ? stocksAlpodox : stocksAlp),
    );
    if (vinculo) {
      detalle.push({
        id: `tienda-${producto.productoId}`,
        canal: "Tienda Nube",
        numeroPublicacion: null,
        titulo: fichaTienda?.nombre || producto.nombre,
        estado: faltaLeerTienda ? null : fichaTienda?.publicada ? "active" : "unpublished",
        stock: faltaLeerTienda ? null : fichaTienda?.stock ?? null,
        faltaLeer: faltaLeerTienda,
      });
    }
    return {
      productoId: producto.productoId,
      nombre: producto.nombre,
      imagen: producto.imagen,
      origen: producto.origen,
      proveedor: proveedorDeProducto(producto.origen, proveedoresPorProducto.get(producto.productoId) ?? []),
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
      publicaciones: ordenarPublicaciones(detalle),
    };
  });
}

export async function procesarAvisoMl(_aviso: { topic?: unknown; resource?: unknown; user_id?: unknown }): Promise<void> {
  // La venta descuenta la publicación. Alpodox vuelve a leer ese stock.
}

export async function procesarPedidoTienda(_pedidoId: string): Promise<void> {
  // La venta descuenta la ficha. Alpodox vuelve a leer ese stock.
}
