import { sql } from "./conexion.js";
import { publicacionPrincipal, urlImagen } from "./db.js";
import {
  conexionActual,
  crearProductoTienda,
  leerFichaTienda,
  leerTiendaYProductos,
  listarFichasTienda,
  permisosFaltantesTienda,
  type FichaTiendanube,
} from "./tiendanube.js";
import type { Publicacion } from "./types.js";

export type PublicadoTienda = {
  productoId: string;
  nombre: string;
  productId: string;
  variantId: string;
  pack: number;
  titulo: string;
  precio: number | null;
  stock: number | null;
};

export type PendienteTienda = {
  productoId: string;
  nombre: string;
  motivo: string;
  puedeCargar: boolean;
};

export type TableroTienda = {
  conectada: boolean;
  storeId: string | null;
  tienda: string | null;
  permisosFaltantes: string[];
  publicados: PublicadoTienda[];
  pendientes: PendienteTienda[];
};

export type PublicacionTiendaDetalle = {
  productId: string;
  variantId: string;
  pack: number;
  titulo: string;
  precio: number | null;
  stock: number | null;
};

type ProductoFila = {
  id: string;
  nombre: string;
  detalle: string;
  imagen: string | null;
};

function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

async function publicacionesPorProducto(): Promise<Map<string, Publicacion[]>> {
  const filas = await sql<Publicacion[]>`
    SELECT id, producto_id, cuenta, numero_publicacion, titulo, unidades_por_paquete_venta, precio_publicado, total_recibido
    FROM publicaciones
    ORDER BY orden`;
  const mapa = new Map<string, Publicacion[]>();
  for (const fila of filas) {
    const lista = mapa.get(fila.productoId) ?? [];
    lista.push(fila);
    mapa.set(fila.productoId, lista);
  }
  return mapa;
}

function motivoDe(producto: ProductoFila, principal: Publicacion | undefined): string | null {
  if (!principal) return "Sin publicación de Mercado Libre.";
  if (!Number.isFinite(Number(principal.precioPublicado)) || Number(principal.precioPublicado) <= 0) {
    return "La publicación de Mercado Libre no tiene precio.";
  }
  if (!producto.imagen) return "Sin foto.";
  return null;
}

async function guardarVinculo(productoId: string, productId: string, variantId: string, pack: number): Promise<void> {
  await sql`
    INSERT INTO tiendanube_vinculo (producto_id, product_id, variant_id, unidades_por_pack)
    VALUES (${productoId}, ${productId}, ${variantId}, ${pack})
    ON CONFLICT (producto_id) DO UPDATE SET
      product_id = EXCLUDED.product_id,
      variant_id = EXCLUDED.variant_id,
      unidades_por_pack = EXCLUDED.unidades_por_pack`;
}

async function vincularDedalesExistentes(fichas: FichaTiendanube[]): Promise<void> {
  const [producto] = await sql<{ id: string }[]>`
    SELECT id FROM productos
    WHERE NOT eliminado AND lower(nombre) = 'dedales de silicona'
    LIMIT 1`;
  if (!producto) return;
  const [ya] = await sql<{ productoId: string }[]>`
    SELECT producto_id FROM tiendanube_vinculo WHERE producto_id = ${producto.id}`;
  if (ya) return;
  const candidatas = fichas.filter((ficha) => {
    const nombre = normalizar(ficha.titulo);
    return nombre.includes("dedal") && nombre.includes("silicona");
  });
  const elegida = candidatas.find((ficha) => normalizar(ficha.titulo).includes("10")) ?? (candidatas.length === 1 ? candidatas[0] : undefined);
  if (!elegida?.productId || !elegida.variantId) return;
  const [ocupada] = await sql<{ productoId: string }[]>`
    SELECT producto_id FROM tiendanube_vinculo
    WHERE product_id = ${elegida.productId} AND variant_id = ${elegida.variantId}`;
  if (ocupada) return;
  await guardarVinculo(producto.id, elegida.productId, elegida.variantId, 10);
}

export async function leerTableroTienda(): Promise<TableroTienda> {
  const lectura = await leerTiendaYProductos();
  const conexion = await conexionActual();
  const permisosFaltantes = conexion ? permisosFaltantesTienda(conexion.scope) : ["lectura de pedidos", "lectura de despachos"];
  if (!lectura.conectada) {
    return { conectada: false, storeId: null, tienda: null, permisosFaltantes, publicados: [], pendientes: [] };
  }
  const fichas = await listarFichasTienda();
  await vincularDedalesExistentes(fichas);
  const productos = await sql<ProductoFila[]>`
    SELECT id, nombre, detalle, imagen FROM productos WHERE NOT eliminado ORDER BY nombre`;
  const publicaciones = await publicacionesPorProducto();
  const vinculos = await sql<{ productoId: string; productId: string; variantId: string; pack: number }[]>`
    SELECT producto_id, product_id, variant_id, unidades_por_pack AS pack
    FROM tiendanube_vinculo`;
  const porProducto = new Map(vinculos.map((fila) => [fila.productoId, fila]));
  const porFicha = new Map(fichas.map((ficha) => [`${ficha.productId}:${ficha.variantId}`, ficha]));
  const publicados: PublicadoTienda[] = [];
  const pendientes: PendienteTienda[] = [];
  for (const producto of productos) {
    const vinculo = porProducto.get(producto.id);
    if (vinculo) {
      const ficha = porFicha.get(`${vinculo.productId}:${vinculo.variantId}`);
      publicados.push({
        productoId: producto.id,
        nombre: producto.nombre,
        productId: vinculo.productId,
        variantId: vinculo.variantId,
        pack: Number(vinculo.pack),
        titulo: ficha?.titulo ?? producto.nombre,
        precio: ficha?.precio ?? null,
        stock: ficha?.stock ?? null,
      });
      continue;
    }
    const motivo = motivoDe(producto, publicacionPrincipal(publicaciones.get(producto.id) ?? []));
    pendientes.push({
      productoId: producto.id,
      nombre: producto.nombre,
      motivo: motivo ?? "Todavía no se cargó en la tienda.",
      puedeCargar: motivo == null,
    });
  }
  return {
    conectada: true,
    storeId: lectura.storeId,
    tienda: lectura.tienda,
    permisosFaltantes,
    publicados,
    pendientes,
  };
}

export async function publicarProductoTienda(productoId: string): Promise<PublicacionTiendaDetalle> {
  if (!(await conexionActual())) throw new Error("Todavía no hay una tienda conectada.");
  const [producto] = await sql<ProductoFila[]>`
    SELECT id, nombre, detalle, imagen FROM productos
    WHERE id = ${productoId} AND NOT eliminado`;
  if (!producto) throw new Error("No se encontró el producto.");
  const [vinculo] = await sql<{ productId: string }[]>`
    SELECT product_id FROM tiendanube_vinculo WHERE producto_id = ${productoId}`;
  if (vinculo) throw new Error("Este producto ya está en Tienda Nube.");
  const publicaciones = await sql<Publicacion[]>`
    SELECT id, producto_id, cuenta, numero_publicacion, titulo, unidades_por_paquete_venta, precio_publicado, total_recibido
    FROM publicaciones
    WHERE producto_id = ${productoId}
    ORDER BY orden`;
  const principal = publicacionPrincipal(publicaciones);
  const motivo = motivoDe(producto, principal);
  if (motivo || !principal || !producto.imagen) throw new Error(motivo ?? "Faltan datos para publicar.");
  const pack = Number(principal.unidadesPorPaqueteVenta) > 0 ? Number(principal.unidadesPorPaqueteVenta) : 1;
  const creado = await crearProductoTienda({
    titulo: principal.titulo.trim() || producto.nombre,
    descripcion: producto.detalle,
    precio: Number(principal.precioPublicado),
    imagenUrl: urlImagen(producto.imagen),
  });
  await guardarVinculo(productoId, creado.productId, creado.variantId, pack);
  const ficha = await leerFichaTienda(creado.productId, creado.variantId);
  return {
    productId: creado.productId,
    variantId: creado.variantId,
    pack,
    titulo: ficha.titulo,
    precio: ficha.precio,
    stock: ficha.stock,
  };
}

export async function publicacionTiendaDeProducto(productoId: string): Promise<PublicacionTiendaDetalle | null> {
  const [vinculo] = await sql<{ productId: string; variantId: string; pack: number }[]>`
    SELECT product_id, variant_id, unidades_por_pack AS pack
    FROM tiendanube_vinculo
    WHERE producto_id = ${productoId}`;
  if (!vinculo) return null;
  try {
    const ficha = await leerFichaTienda(vinculo.productId, vinculo.variantId);
    return {
      productId: vinculo.productId,
      variantId: vinculo.variantId,
      pack: Number(vinculo.pack),
      titulo: ficha.titulo,
      precio: ficha.precio,
      stock: ficha.stock,
    };
  } catch {
    return {
      productId: vinculo.productId,
      variantId: vinculo.variantId,
      pack: Number(vinculo.pack),
      titulo: "",
      precio: null,
      stock: null,
    };
  }
}
