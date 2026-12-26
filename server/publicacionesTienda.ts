import { unidadesDeCompra } from "./calculos.js";
import { sql } from "./conexion.js";
import { normalizarCuenta, publicacionPrincipal, urlImagen } from "./db.js";
import { leerAvisoMl, leerAvisosMl, leerFichaAvisoMl, leerStockYVendidosCuenta, type AvisoMl } from "./mercadolibre.js";
import {
  completarFichaTienda,
  conexionActual,
  crearProductoTienda,
  leerFichaTienda,
  packsVendidosDeVariante,
  leerTiendaYProductos,
  listarFichasTienda,
  permisosFaltantesTienda,
  type AltaProductoTienda,
  type FichaTiendanube,
} from "./tiendanube.js";
import type { CuentaMl, Publicacion } from "./types.js";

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
  packsVendidos: number | null;
  publicada: boolean;
  permalink: string | null;
};

type ProductoFila = {
  id: string;
  nombre: string;
  detalle: string;
  imagen: string | null;
  origen: string;
};

type LecturaAviso = { stock: number | null; vendidos: number | null; estado: string | null; titulo: string | null };

export type ResultadoCargaTienda = {
  creados: { productoId: string; nombre: string; productId: string }[];
  completados: { productoId: string; nombre: string; productId: string }[];
  omitidos: { productoId: string; nombre: string; motivo: string }[];
  errores: { productoId: string; nombre: string; motivo: string }[];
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

function claveAviso(cuenta: CuentaMl, numero: string | null): string {
  return `${cuenta}:${String(numero ?? "").trim().replace(/^#/, "").replace(/^mla/i, "")}`;
}

async function avisosDePrincipales(mapa: Map<string, Publicacion[]>): Promise<Map<string, AvisoMl>> {
  const porCuenta: Record<CuentaMl, string[]> = { Alpodox: [], ALP: [] };
  for (const lista of mapa.values()) {
    const principal = publicacionPrincipal(lista);
    if (!principal?.numeroPublicacion) continue;
    porCuenta[normalizarCuenta(principal.cuenta)].push(principal.numeroPublicacion);
  }
  const [alpodox, alp] = await Promise.all([
    leerAvisosMl("Alpodox", porCuenta.Alpodox),
    leerAvisosMl("ALP", porCuenta.ALP),
  ]);
  const avisos = new Map<string, AvisoMl>();
  for (const [id, aviso] of alpodox) avisos.set(`Alpodox:${id}`, aviso);
  for (const [id, aviso] of alp) avisos.set(`ALP:${id}`, aviso);
  return avisos;
}

function motivoDe(producto: ProductoFila, principal: Publicacion | undefined, aviso: AvisoMl | undefined): string | null {
  if (!principal) return "Sin publicación de Mercado Libre.";
  if (!principal.numeroPublicacion) return "La publicación de Mercado Libre no tiene número.";
  if (!aviso || aviso.precio == null || aviso.precio <= 0) return "No se pudo leer el precio de Mercado Libre.";
  if (!(Number(principal.unidadesPorPaqueteVenta) > 0)) return "Falta el pack de la publicación de Mercado Libre.";
  return null;
}

function htmlDeTexto(texto: string): string {
  const limpio = texto.trim();
  if (!limpio) return "";
  return limpio
    .split(/\n{2,}/)
    .map((parrafo) => `<p>${parrafo.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\n", "<br>")}</p>`)
    .join("");
}

function numeroAviso(numero: string | null): string {
  return String(numero ?? "").trim().replace(/^#/, "").replace(/^mla/i, "");
}

async function lecturasDeCuentas(): Promise<Record<CuentaMl, Map<string, LecturaAviso> | null>> {
  const [alpodox, alp] = await Promise.all([
    leerStockYVendidosCuenta("Alpodox"),
    leerStockYVendidosCuenta("ALP"),
  ]);
  return { Alpodox: alpodox, ALP: alp };
}

async function lecturaDePublicacion(
  publicacion: Publicacion,
  lecturas: Record<CuentaMl, Map<string, LecturaAviso> | null>,
): Promise<LecturaAviso | null> {
  if (!publicacion.numeroPublicacion) return null;
  const cuenta = normalizarCuenta(publicacion.cuenta);
  const mapa = lecturas[cuenta];
  const clave = numeroAviso(publicacion.numeroPublicacion);
  const actual = mapa?.get(clave);
  if (actual && actual.stock != null) return actual;
  const ficha = await leerFichaAvisoMl(cuenta, publicacion.numeroPublicacion);
  if (!ficha) return actual ?? null;
  return { stock: ficha.stock, vendidos: null, estado: ficha.estado, titulo: ficha.titulo };
}

async function publicacionesActivas(
  publicaciones: Publicacion[],
  lecturas: Record<CuentaMl, Map<string, LecturaAviso> | null>,
): Promise<{ activas: Publicacion[]; stock: number; faltaLeer: boolean }> {
  const activas: Publicacion[] = [];
  let stock = 0;
  for (const publicacion of publicaciones) {
    if (!publicacion.numeroPublicacion) continue;
    const lectura = await lecturaDePublicacion(publicacion, lecturas);
    if (!lectura || lectura.stock == null) return { activas: [], stock: 0, faltaLeer: true };
    if (lectura.estado === "active") {
      activas.push(publicacion);
      stock += Number(lectura.stock);
    }
  }
  return { activas, stock, faltaLeer: false };
}

function referenciaDe(activas: Publicacion[], todas: Publicacion[]): Publicacion | undefined {
  return publicacionPrincipal(activas) ?? publicacionPrincipal(todas);
}

async function altaDesdeProducto(
  producto: ProductoFila,
  publicaciones: Publicacion[],
  exigirActiva: boolean,
  lecturas?: Record<CuentaMl, Map<string, LecturaAviso> | null>,
): Promise<{ alta: AltaProductoTienda; pack: number; referencia: Publicacion }> {
  const mapas = lecturas ?? await lecturasDeCuentas();
  const { activas, faltaLeer } = await publicacionesActivas(publicaciones, mapas);
  if (exigirActiva && faltaLeer) throw new Error("No se pudo leer Mercado Libre.");
  if (exigirActiva && activas.length === 0) throw new Error("No hay una publicación activa de Mercado Libre.");
  const referencia = exigirActiva ? publicacionPrincipal(activas) : referenciaDe(activas, publicaciones);
  if (!referencia?.numeroPublicacion) throw new Error("Sin publicación de Mercado Libre.");
  if (!(Number(referencia.unidadesPorPaqueteVenta) > 0)) throw new Error("Falta el pack de la publicación de Mercado Libre.");
  const ficha = await leerFichaAvisoMl(normalizarCuenta(referencia.cuenta), referencia.numeroPublicacion);
  if (!ficha || ficha.precio == null || ficha.precio <= 0) throw new Error("No se pudo leer el precio de Mercado Libre.");
  const imagenes = ficha.imagenes.length > 0
    ? ficha.imagenes
    : producto.imagen
      ? [urlImagen(producto.imagen)]
      : [];
  if (imagenes.length === 0) throw new Error("No hay fotos para publicar en Tienda Nube.");
  const texto = ficha.descripcion || producto.detalle;
  return {
    referencia,
    pack: Number(referencia.unidadesPorPaqueteVenta),
    alta: {
      titulo: ficha.titulo?.trim() || producto.nombre,
      descripcion: htmlDeTexto(texto) || htmlDeTexto(producto.nombre),
      precio: ficha.precio,
      imagenes,
      marca: ficha.marca,
      sku: ficha.sku,
      pesoKg: ficha.pesoKg,
      altoCm: ficha.altoCm,
      anchoCm: ficha.anchoCm,
      profundidadCm: ficha.profundidadCm,
    },
  };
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
    SELECT id, nombre, detalle, imagen, origen FROM productos WHERE NOT eliminado ORDER BY nombre`;
  const publicaciones = await publicacionesPorProducto();
  const avisos = await avisosDePrincipales(publicaciones);
  const vinculos = await sql<{ productoId: string; productId: string; variantId: string; pack: number }[]>`
    SELECT producto_id, product_id, variant_id, unidades_por_pack AS pack
    FROM tiendanube_vinculo`;
  const compras = await sql<{ productoId: string }[]>`
    SELECT DISTINCT producto_id FROM compras`;
  const conCompra = new Set(compras.map((fila) => fila.productoId));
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
    const pubs = publicaciones.get(producto.id) ?? [];
    if (producto.origen !== "fabricacion" && !conCompra.has(producto.id) && pubs.length === 0) continue;
    const principal = publicacionPrincipal(pubs);
    const aviso = principal?.numeroPublicacion
      ? avisos.get(claveAviso(normalizarCuenta(principal.cuenta), principal.numeroPublicacion))
      : undefined;
    const motivo = motivoDe(producto, principal, aviso);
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
    SELECT id, nombre, detalle, imagen, origen FROM productos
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
  const { alta, pack } = await altaDesdeProducto(producto, publicaciones, false);
  const creado = await crearProductoTienda(alta);
  await guardarVinculo(productoId, creado.productId, creado.variantId, pack);
  const ficha = await leerFichaTienda(creado.productId, creado.variantId);
  return {
    productId: creado.productId,
    variantId: creado.variantId,
    pack,
    titulo: ficha.titulo,
    precio: ficha.precio,
    stock: ficha.stock,
    packsVendidos: 0,
    publicada: ficha.publicada,
    permalink: ficha.permalink,
  };
}

export async function completarPublicacionTienda(productoId: string): Promise<void> {
  if (!(await conexionActual())) throw new Error("Todavía no hay una tienda conectada.");
  const [producto] = await sql<ProductoFila[]>`
    SELECT id, nombre, detalle, imagen, origen FROM productos
    WHERE id = ${productoId} AND NOT eliminado`;
  if (!producto) throw new Error("No se encontró el producto.");
  const [vinculo] = await sql<{ productId: string; variantId: string }[]>`
    SELECT product_id, variant_id FROM tiendanube_vinculo WHERE producto_id = ${productoId}`;
  if (!vinculo) throw new Error("Este producto todavía no está en Tienda Nube.");
  const publicaciones = await sql<Publicacion[]>`
    SELECT id, producto_id, cuenta, numero_publicacion, titulo, unidades_por_paquete_venta, precio_publicado, total_recibido
    FROM publicaciones
    WHERE producto_id = ${productoId}
    ORDER BY orden`;
  const { alta } = await altaDesdeProducto(producto, publicaciones, false);
  await completarFichaTienda({
    productId: vinculo.productId,
    variantId: vinculo.variantId,
    descripcion: alta.descripcion,
    imagenes: alta.imagenes,
    marca: alta.marca,
    sku: alta.sku,
    pesoKg: alta.pesoKg,
    altoCm: alta.altoCm,
    anchoCm: alta.anchoCm,
    profundidadCm: alta.profundidadCm,
  });
}

async function packsComprados(productoId: string, pack: number): Promise<number> {
  const compras = await sql<{ unidadesPorPaquete: number; cantidadPaquetes: number }[]>`
    SELECT unidades_por_paquete, cantidad_paquetes FROM compras WHERE producto_id = ${productoId}`;
  const unidades = compras.reduce(
    (suma, compra) => suma + unidadesDeCompra(Number(compra.unidadesPorPaquete), Number(compra.cantidadPaquetes)),
    0,
  );
  return pack > 0 ? unidades / pack : unidades;
}

export async function publicarElegiblesTienda(): Promise<ResultadoCargaTienda> {
  if (!(await conexionActual())) throw new Error("Todavía no hay una tienda conectada.");
  const resultado: ResultadoCargaTienda = { creados: [], completados: [], omitidos: [], errores: [] };
  const productos = await sql<ProductoFila[]>`
    SELECT id, nombre, detalle, imagen, origen FROM productos WHERE NOT eliminado ORDER BY nombre`;
  const publicaciones = await publicacionesPorProducto();
  const vinculos = await sql<{ productoId: string; productId: string }[]>`
    SELECT producto_id, product_id FROM tiendanube_vinculo`;
  const porProducto = new Map(vinculos.map((fila) => [fila.productoId, fila.productId]));
  let lecturas = await lecturasDeCuentas();
  if (!lecturas.Alpodox || !lecturas.ALP) {
    lecturas = await lecturasDeCuentas();
  }

  for (const producto of productos) {
    const ya = porProducto.get(producto.id);
    if (ya) {
      try {
        console.error(`Completando ${producto.nombre}`);
        await completarPublicacionTienda(producto.id);
        resultado.completados.push({ productoId: producto.id, nombre: producto.nombre, productId: ya });
      } catch (error) {
        resultado.errores.push({
          productoId: producto.id,
          nombre: producto.nombre,
          motivo: error instanceof Error ? error.message : "No se pudo completar la ficha.",
        });
      }
      continue;
    }

    const lista = publicaciones.get(producto.id) ?? [];
    if (lista.length === 0) {
      resultado.omitidos.push({ productoId: producto.id, nombre: producto.nombre, motivo: "Sin publicación de Mercado Libre." });
      continue;
    }
    const { activas, stock, faltaLeer } = await publicacionesActivas(lista, lecturas);
    if (faltaLeer) {
      resultado.errores.push({ productoId: producto.id, nombre: producto.nombre, motivo: "No se pudo leer Mercado Libre." });
      continue;
    }
    if (activas.length === 0) {
      resultado.omitidos.push({ productoId: producto.id, nombre: producto.nombre, motivo: "No hay una publicación activa." });
      continue;
    }
    const principal = publicacionPrincipal(lista);
    const pack = Number(principal?.unidadesPorPaqueteVenta ?? 0);
    if (!(pack > 0)) {
      resultado.omitidos.push({ productoId: producto.id, nombre: producto.nombre, motivo: "Falta el pack de la publicación de Mercado Libre." });
      continue;
    }
    const comprado = await packsComprados(producto.id, pack);
    if (!(stock > (2 / 3) * comprado)) {
      resultado.omitidos.push({
        productoId: producto.id,
        nombre: producto.nombre,
        motivo: `Stock insuficiente para repartir (${stock} de ${comprado} packs comprados).`,
      });
      continue;
    }
    try {
      console.error(`Publicando ${producto.nombre}`);
      const { alta, pack: packFicha } = await altaDesdeProducto(producto, lista, true, lecturas);
      const creado = await crearProductoTienda(alta);
      await guardarVinculo(producto.id, creado.productId, creado.variantId, packFicha);
      resultado.creados.push({ productoId: producto.id, nombre: producto.nombre, productId: creado.productId });
    } catch (error) {
      resultado.errores.push({
        productoId: producto.id,
        nombre: producto.nombre,
        motivo: error instanceof Error ? error.message : "No se pudo publicar en Tienda Nube.",
      });
    }
  }
  return resultado;
}

export async function publicacionTiendaDeProducto(productoId: string): Promise<PublicacionTiendaDetalle | null> {
  const [vinculo] = await sql<{ productId: string; variantId: string; pack: number }[]>`
    SELECT product_id, variant_id, unidades_por_pack AS pack
    FROM tiendanube_vinculo
    WHERE producto_id = ${productoId}`;
  if (!vinculo) return null;
  const packsVendidos = await packsVendidosDeVariante(vinculo.productId, vinculo.variantId);
  try {
    const ficha = await leerFichaTienda(vinculo.productId, vinculo.variantId);
    return {
      productId: vinculo.productId,
      variantId: vinculo.variantId,
      pack: Number(vinculo.pack),
      titulo: ficha.titulo,
      precio: ficha.precio,
      stock: ficha.stock,
      packsVendidos,
      publicada: ficha.publicada,
      permalink: ficha.permalink,
    };
  } catch {
    return {
      productId: vinculo.productId,
      variantId: vinculo.variantId,
      pack: Number(vinculo.pack),
      titulo: "",
      precio: null,
      stock: null,
      packsVendidos,
      publicada: false,
      permalink: null,
    };
  }
}
