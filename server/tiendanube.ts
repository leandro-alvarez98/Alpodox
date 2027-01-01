import crypto from "node:crypto";
import { sql } from "./conexion.js";
import { urlHttps } from "./seguridad.js";

const APP_ID_POR_DEFECTO = "60253";
const API_VERSION = "2025-03";
const USER_AGENT = "Alpodox (https://alpodox.vercel.app)";

export type ConexionTiendanube = {
  storeId: string;
  scope: string;
  conectadoEn: string;
};

export type ProductoTiendanube = {
  id: number;
  nombre: string;
};

export type LecturaTiendanube = {
  conectada: boolean;
  storeId: string | null;
  tienda: string | null;
  productos: ProductoTiendanube[];
};

function variable(nombre: string): string {
  const valor = process.env[nombre]?.trim();
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}.`);
  return valor;
}

function appId(): string {
  return process.env.TIENDANUBE_APP_ID?.trim() || APP_ID_POR_DEFECTO;
}

function secretoApp(): string {
  return variable("TIENDANUBE_CLIENT_SECRET");
}

function iguales(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function firmaWebhookValida(cuerpo: Buffer, firma: string | undefined): boolean {
  if (!firma) return false;
  const esperada = crypto.createHmac("sha256", secretoApp()).update(cuerpo).digest("hex");
  return iguales(esperada, firma);
}

function textoNombre(valor: unknown): string {
  if (typeof valor === "string") return valor;
  if (valor && typeof valor === "object") {
    const nombres = valor as Record<string, unknown>;
    if (typeof nombres.es === "string" && nombres.es) return nombres.es;
    const primero = Object.values(nombres).find((item) => typeof item === "string" && item);
    if (typeof primero === "string") return primero;
  }
  return "";
}

function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pedirApi(storeId: string, token: string, ruta: string, intento = 0): Promise<unknown> {
  const lectura = await pedirApiEstado(storeId, token, ruta, intento);
  if (!lectura.ok) {
    throw new Error(`Tienda Nube respondió ${lectura.status} al leer ${ruta}.`);
  }
  return lectura.cuerpo;
}

export async function pedirApiEstado(
  storeId: string,
  token: string,
  ruta: string,
  intento = 0,
): Promise<{ ok: boolean; status: number; cuerpo: unknown }> {
  const respuesta = await fetch(`https://api.tiendanube.com/${API_VERSION}/${storeId}${ruta}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": USER_AGENT,
    },
  });
  if (respuesta.status === 429 && intento < 4) {
    const reset = Number(respuesta.headers.get("x-rate-limit-reset") ?? 1000);
    await esperar(Number.isFinite(reset) && reset > 0 ? reset : 1000);
    return pedirApiEstado(storeId, token, ruta, intento + 1);
  }
  const cuerpo = await respuesta.json().catch(() => null);
  return { ok: respuesta.ok, status: respuesta.status, cuerpo };
}

export async function pedirApiPostEstado(
  storeId: string,
  token: string,
  ruta: string,
  intento = 0,
): Promise<{ ok: boolean; status: number; cuerpo: unknown }> {
  const respuesta = await fetch(`https://api.tiendanube.com/${API_VERSION}/${storeId}${ruta}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": USER_AGENT,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  if (respuesta.status === 429 && intento < 4) {
    const reset = Number(respuesta.headers.get("x-rate-limit-reset") ?? 1000);
    await esperar(Number.isFinite(reset) && reset > 0 ? reset : 1000);
    return pedirApiPostEstado(storeId, token, ruta, intento + 1);
  }
  const cuerpo = await respuesta.json().catch(() => null);
  return { ok: respuesta.ok, status: respuesta.status, cuerpo };
}

export function tieneScopeTienda(scope: string, permiso: string): boolean {
  return scope.split(/[,\s]+/).map((item) => item.trim()).filter(Boolean).includes(permiso);
}

export function permisosFaltantesTienda(scope: string): string[] {
  const faltan: string[] = [];
  if (!tieneScopeTienda(scope, "read_orders")) faltan.push("lectura de pedidos");
  if (!tieneScopeTienda(scope, "read_fulfillment_orders")) faltan.push("lectura de despachos");
  return faltan;
}

async function enviarApi(storeId: string, token: string, ruta: string, cuerpo: unknown, intento = 0): Promise<unknown> {
  const respuesta = await fetch(`https://api.tiendanube.com/${API_VERSION}/${storeId}${ruta}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": USER_AGENT,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(cuerpo),
  });
  if (respuesta.status === 429 && intento < 4) {
    const reset = Number(respuesta.headers.get("x-rate-limit-reset") ?? 1000);
    await esperar(Number.isFinite(reset) && reset > 0 ? reset : 1000);
    return enviarApi(storeId, token, ruta, cuerpo, intento + 1);
  }
  const json = await respuesta.json().catch(() => null) as { description?: string; message?: string } | null;
  if (!respuesta.ok) {
    throw new Error(json?.description || json?.message || `Tienda Nube respondió ${respuesta.status} al crear la publicación.`);
  }
  return json;
}

async function actualizarApi(storeId: string, token: string, ruta: string, cuerpo: unknown, intento = 0): Promise<unknown> {
  const respuesta = await fetch(`https://api.tiendanube.com/${API_VERSION}/${storeId}${ruta}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": USER_AGENT,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(cuerpo),
  });
  if (respuesta.status === 429 && intento < 4) {
    const reset = Number(respuesta.headers.get("x-rate-limit-reset") ?? 1000);
    await esperar(Number.isFinite(reset) && reset > 0 ? reset : 1000);
    return actualizarApi(storeId, token, ruta, cuerpo, intento + 1);
  }
  const json = await respuesta.json().catch(() => null) as { description?: string; message?: string } | null;
  if (!respuesta.ok) {
    throw new Error(json?.description || json?.message || `Tienda Nube respondió ${respuesta.status} al actualizar ${ruta}.`);
  }
  return json;
}

export async function conexionActual(): Promise<(ConexionTiendanube & { accessToken: string }) | null> {
  const [fila] = await sql<{ storeId: string; accessToken: string; scope: string; conectadoEn: Date | string }[]>`
    SELECT store_id, access_token, scope, conectado_en
    FROM tiendanube_conexion
    WHERE id = 'alpodox'`;
  if (!fila) return null;
  return {
    storeId: fila.storeId,
    accessToken: fila.accessToken,
    scope: fila.scope,
    conectadoEn: fila.conectadoEn instanceof Date ? fila.conectadoEn.toISOString() : String(fila.conectadoEn),
  };
}

export async function guardarConexion(storeId: string, accessToken: string, scope: string): Promise<void> {
  await sql`
    INSERT INTO tiendanube_conexion (id, store_id, access_token, scope, conectado_en)
    VALUES ('alpodox', ${storeId}, ${accessToken}, ${scope}, now())
    ON CONFLICT (id) DO UPDATE SET
      store_id = EXCLUDED.store_id,
      access_token = EXCLUDED.access_token,
      scope = EXCLUDED.scope,
      conectado_en = now()`;
}

export async function borrarConexion(storeId: string): Promise<void> {
  await sql`DELETE FROM tiendanube_conexion WHERE id = 'alpodox' AND store_id = ${storeId}`;
}

export async function canjearCodigo(code: string): Promise<void> {
  const respuesta = await fetch("https://www.tiendanube.com/apps/authorize/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": USER_AGENT,
    },
    body: JSON.stringify({
      client_id: appId(),
      client_secret: secretoApp(),
      grant_type: "authorization_code",
      code,
    }),
  });
  const cuerpo = await respuesta.json() as {
    access_token?: string;
    token_type?: string;
    scope?: string;
    user_id?: string | number;
    error?: string;
    error_description?: string;
  };
  if (!respuesta.ok || !cuerpo.access_token || cuerpo.user_id == null) {
    throw new Error(cuerpo.error_description || cuerpo.error || "Tienda Nube no entregó el permiso de la tienda.");
  }
  await guardarConexion(String(cuerpo.user_id), cuerpo.access_token, String(cuerpo.scope ?? ""));
}

export type VarianteTiendanube = {
  productId: string;
  variantId: string;
  nombre: string;
  stock: number | null;
  publicada: boolean;
};

type ProductoApi = {
  id?: unknown;
  name?: unknown;
  published?: unknown;
  canonical_url?: unknown;
  variants?: { id?: unknown; price?: unknown; stock?: unknown; values?: unknown }[];
};

function permalinkDeProducto(valor: unknown): string | null {
  return urlHttps(typeof valor === "string" ? valor : null);
}

async function listarProductosApi(): Promise<ProductoApi[]> {
  const conexion = await conexionActual();
  if (!conexion) return [];
  const productos: ProductoApi[] = [];
  for (let pagina = 1; pagina <= 50; pagina += 1) {
    const lote = await pedirApi(
      conexion.storeId,
      conexion.accessToken,
      `/products?page=${pagina}&per_page=50`,
    ) as ProductoApi[];
    if (!Array.isArray(lote) || lote.length === 0) break;
    productos.push(...lote);
    if (lote.length < 50) break;
  }
  return productos;
}

export async function listarVariantesTienda(): Promise<VarianteTiendanube[]> {
  const productos = await listarProductosApi();
  const filas: VarianteTiendanube[] = [];
  for (const producto of Array.isArray(productos) ? productos : []) {
    const productId = String(producto.id ?? "");
    const nombreProducto = textoNombre(producto.name) || `Producto ${productId}`;
    const publicada = producto.published === true;
    const variantes = Array.isArray(producto.variants) ? producto.variants : [];
    if (variantes.length === 0) {
      filas.push({ productId, variantId: "", nombre: nombreProducto, stock: null, publicada });
      continue;
    }
    for (const variante of variantes) {
      const variantId = String(variante.id ?? "");
      const extra = Array.isArray(variante.values)
        ? variante.values.map((valor) => textoNombre(valor)).filter(Boolean).join(" / ")
        : "";
      filas.push({
        productId,
        variantId,
        nombre: extra ? `${nombreProducto} · ${extra}` : nombreProducto,
        stock: typeof variante.stock === "number" ? variante.stock : null,
        publicada,
      });
    }
  }
  return filas;
}

export async function actualizarStockVariante(productId: string, variantId: string, stock: number): Promise<void> {
  const conexion = await conexionActual();
  if (!conexion) throw new Error("Todavía no hay una tienda conectada.");
  const respuesta = await fetch(
    `https://api.tiendanube.com/${API_VERSION}/${conexion.storeId}/products/${productId}/variants/${variantId}`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${conexion.accessToken}`,
        "User-Agent": USER_AGENT,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ stock }),
    },
  );
  if (!respuesta.ok) {
    throw new Error(`Tienda Nube respondió ${respuesta.status} al actualizar el stock.`);
  }
}

export async function leerPedidoTienda(pedidoId: string): Promise<{
  id: string;
  estado: string;
  productos: { productId: string; variantId: string; cantidad: number }[];
}> {
  const conexion = await conexionActual();
  if (!conexion) throw new Error("Todavía no hay una tienda conectada.");
  const pedido = await pedirApi(conexion.storeId, conexion.accessToken, `/orders/${pedidoId}`) as {
    id?: unknown;
    status?: unknown;
    payment_status?: unknown;
    products?: { product_id?: unknown; variant_id?: unknown; quantity?: unknown }[];
  };
  return {
    id: String(pedido.id ?? pedidoId),
    estado: String(pedido.payment_status ?? pedido.status ?? ""),
    productos: (pedido.products ?? []).map((linea) => ({
      productId: String(linea.product_id ?? ""),
      variantId: String(linea.variant_id ?? ""),
      cantidad: Number(linea.quantity ?? 0),
    })),
  };
}

export type FichaTiendanube = {
  productId: string;
  variantId: string;
  titulo: string;
  precio: number | null;
  stock: number | null;
  publicada: boolean;
  permalink: string | null;
};

export async function listarFichasTienda(): Promise<FichaTiendanube[]> {
  const productos = await listarProductosApi();
  const fichas: FichaTiendanube[] = [];
  for (const producto of productos) {
    const productId = String(producto.id ?? "");
    const titulo = textoNombre(producto.name) || `Producto ${productId}`;
    const variantes = Array.isArray(producto.variants) ? producto.variants : [];
    const variante = variantes[0];
    const precio = variante?.price == null || variante.price === "" ? null : Number(variante.price);
    fichas.push({
      productId,
      variantId: variante ? String(variante.id ?? "") : "",
      titulo,
      precio: precio != null && Number.isFinite(precio) ? precio : null,
      stock: typeof variante?.stock === "number" ? variante.stock : null,
      publicada: producto.published === true,
      permalink: permalinkDeProducto(producto.canonical_url),
    });
  }
  return fichas;
}

export async function leerFichaTienda(productId: string, variantId: string): Promise<FichaTiendanube> {
  const conexion = await conexionActual();
  if (!conexion) throw new Error("Todavía no hay una tienda conectada.");
  const producto = await pedirApi(conexion.storeId, conexion.accessToken, `/products/${productId}`) as ProductoApi;
  const variantes = Array.isArray(producto.variants) ? producto.variants : [];
  const variante = variantes.find((item) => String(item.id ?? "") === variantId) ?? variantes[0];
  const precio = variante?.price == null || variante.price === "" ? null : Number(variante.price);
  return {
    productId,
    variantId: variante ? String(variante.id ?? variantId) : variantId,
    titulo: textoNombre(producto.name) || `Producto ${productId}`,
    precio: precio != null && Number.isFinite(precio) ? precio : null,
    stock: typeof variante?.stock === "number" ? variante.stock : null,
    publicada: producto.published === true,
    permalink: permalinkDeProducto(producto.canonical_url),
  };
}

export type AltaProductoTienda = {
  titulo: string;
  descripcion: string;
  precio: number;
  imagenes: string[];
  marca?: string | null;
  sku?: string | null;
  pesoKg?: string | null;
  altoCm?: string | null;
  anchoCm?: string | null;
  profundidadCm?: string | null;
};

function varianteDeAlta(input: AltaProductoTienda): Record<string, unknown> {
  const variante: Record<string, unknown> = {
    price: input.precio.toFixed(2),
    stock_management: true,
    stock: 0,
  };
  if (input.sku) variante.sku = input.sku;
  if (input.pesoKg) variante.weight = input.pesoKg;
  if (input.altoCm) variante.height = input.altoCm;
  if (input.anchoCm) variante.width = input.anchoCm;
  if (input.profundidadCm) variante.depth = input.profundidadCm;
  return variante;
}

function imagenJpgSiFalla(url: string): string | null {
  if (/\.webp($|\?)/i.test(url)) return url.replace(/\.webp(?=$|\?)/i, ".jpg");
  return null;
}

function urlFaltante(mensaje: string): string | null {
  const match = mensaje.match(/Remote image not found:\s+(\S+)/i);
  return match?.[1] ?? null;
}

export async function crearProductoTienda(input: AltaProductoTienda): Promise<{ productId: string; variantId: string }> {
  const conexion = await conexionActual();
  if (!conexion) throw new Error("Todavía no hay una tienda conectada.");
  let imagenes = input.imagenes.filter(Boolean);
  if (imagenes.length === 0) throw new Error("No hay fotos para publicar en Tienda Nube.");
  let creado: ProductoApi | null = null;
  for (let intento = 0; intento < imagenes.length + 2; intento += 1) {
    const cuerpo: Record<string, unknown> = {
      name: { es: input.titulo },
      description: { es: input.descripcion },
      published: true,
      images: imagenes.slice(0, 9).map((src) => ({ src })),
      variants: [varianteDeAlta(input)],
    };
    if (input.marca) cuerpo.brand = input.marca;
    try {
      creado = await enviarApi(conexion.storeId, conexion.accessToken, "/products", cuerpo) as ProductoApi;
      break;
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : "";
      const faltante = urlFaltante(mensaje);
      if (!faltante) throw error;
      const jpg = imagenJpgSiFalla(faltante);
      imagenes = imagenes.flatMap((src) => {
        if (src !== faltante) return [src];
        return jpg && jpg !== src ? [jpg] : [];
      });
      if (imagenes.length === 0) throw new Error("No hay fotos para publicar en Tienda Nube.");
    }
  }
  if (!creado) throw new Error("Tienda Nube no pudo tomar las fotos de Mercado Libre.");
  const productId = String(creado.id ?? "");
  const variantId = String(creado.variants?.[0]?.id ?? "");
  if (!productId || !variantId) throw new Error("Tienda Nube no devolvió la publicación creada.");
  for (const src of imagenes.slice(9)) {
    try {
      await enviarApi(conexion.storeId, conexion.accessToken, `/products/${productId}/images`, { src });
    } catch {
      const jpg = imagenJpgSiFalla(src);
      if (!jpg) continue;
      try {
        await enviarApi(conexion.storeId, conexion.accessToken, `/products/${productId}/images`, { src: jpg });
      } catch {
        // Una foto rota no puede frenar el resto de la ficha.
      }
    }
  }
  return { productId, variantId };
}

export async function listarImagenesTienda(productId: string): Promise<{ id: string; src: string }[]> {
  const conexion = await conexionActual();
  if (!conexion) throw new Error("Todavía no hay una tienda conectada.");
  const filas = await pedirApi(conexion.storeId, conexion.accessToken, `/products/${productId}/images`) as { id?: unknown; src?: unknown }[];
  return (Array.isArray(filas) ? filas : []).map((fila) => ({
    id: String(fila.id ?? ""),
    src: String(fila.src ?? ""),
  })).filter((fila) => fila.id);
}

export async function completarFichaTienda(input: {
  productId: string;
  variantId: string;
  descripcion: string;
  imagenes: string[];
  marca?: string | null;
  sku?: string | null;
  pesoKg?: string | null;
  altoCm?: string | null;
  anchoCm?: string | null;
  profundidadCm?: string | null;
}): Promise<void> {
  const conexion = await conexionActual();
  if (!conexion) throw new Error("Todavía no hay una tienda conectada.");
  const cuerpo: Record<string, unknown> = {
    description: { es: input.descripcion },
  };
  if (input.marca) cuerpo.brand = input.marca;
  await actualizarApi(conexion.storeId, conexion.accessToken, `/products/${input.productId}`, cuerpo);
  const actuales = await listarImagenesTienda(input.productId);
  if (actuales.length <= 1) {
    for (const src of input.imagenes.filter(Boolean)) {
      try {
        await enviarApi(conexion.storeId, conexion.accessToken, `/products/${input.productId}/images`, { src });
      } catch {
        const jpg = imagenJpgSiFalla(src);
        if (!jpg) continue;
        try {
          await enviarApi(conexion.storeId, conexion.accessToken, `/products/${input.productId}/images`, { src: jpg });
        } catch {
          // Una foto rota no puede frenar el resto de la ficha.
        }
      }
    }
  }
  const variante: Record<string, unknown> = {};
  if (input.sku) variante.sku = input.sku;
  if (input.pesoKg) variante.weight = input.pesoKg;
  if (input.altoCm) variante.height = input.altoCm;
  if (input.anchoCm) variante.width = input.anchoCm;
  if (input.profundidadCm) variante.depth = input.profundidadCm;
  if (Object.keys(variante).length > 0) {
    await actualizarApi(
      conexion.storeId,
      conexion.accessToken,
      `/products/${input.productId}/variants/${input.variantId}`,
      variante,
    );
  }
}

type PedidoVentaTienda = {
  origin?: unknown;
  channel?: unknown;
  products?: { product_id?: unknown; variant_id?: unknown; quantity?: unknown }[];
};

let cachePedidosPagos: { hasta: number; pedidos: PedidoVentaTienda[] } | null = null;

function pedidoDeMercadoLibre(pedido: PedidoVentaTienda): boolean {
  const origen = String(pedido.origin ?? "").toLowerCase();
  const canal = String(pedido.channel ?? "").toLowerCase();
  return origen === "meli" || canal === "meli";
}

function pedidosVacios(status: number, cuerpo: unknown): boolean {
  if (status !== 404 || !cuerpo || typeof cuerpo !== "object") return false;
  const descripcion = String((cuerpo as { description?: unknown }).description ?? "");
  return descripcion.toLowerCase().includes("last page is 0");
}

async function pedidosPagosTienda(): Promise<PedidoVentaTienda[] | null> {
  if (cachePedidosPagos && cachePedidosPagos.hasta > Date.now()) return cachePedidosPagos.pedidos;
  const conexion = await conexionActual();
  if (!conexion) return null;
  if (permisosFaltantesTienda(conexion.scope).includes("lectura de pedidos")) return null;
  const pedidos: PedidoVentaTienda[] = [];
  let pagina = 1;
  for (;;) {
    const lectura = await pedirApiEstado(
      conexion.storeId,
      conexion.accessToken,
      `/orders?payment_status=paid&per_page=50&page=${pagina}`,
    );
    if (!lectura.ok && pedidosVacios(lectura.status, lectura.cuerpo)) break;
    if (!lectura.ok) return null;
    const cuerpo = Array.isArray(lectura.cuerpo) ? lectura.cuerpo as PedidoVentaTienda[] : [];
    pedidos.push(...cuerpo);
    if (cuerpo.length < 50) break;
    pagina += 1;
    if (pagina > 200) return null;
  }
  cachePedidosPagos = { hasta: Date.now() + 60_000, pedidos };
  return pedidos;
}

export async function packsVendidosDeVariante(productId: string, variantId: string): Promise<number | null> {
  const pedidos = await pedidosPagosTienda();
  if (!pedidos) return null;
  let packs = 0;
  for (const pedido of pedidos) {
    if (pedidoDeMercadoLibre(pedido)) continue;
    for (const linea of pedido.products ?? []) {
      if (String(linea.product_id ?? "") !== productId) continue;
      if (variantId && String(linea.variant_id ?? "") !== variantId) continue;
      const cantidad = Number(linea.quantity ?? 0);
      if (Number.isFinite(cantidad) && cantidad > 0) packs += cantidad;
    }
  }
  return packs;
}

export async function leerTiendaYProductos(): Promise<LecturaTiendanube> {
  const conexion = await conexionActual();
  if (!conexion) {
    return { conectada: false, storeId: null, tienda: null, productos: [] };
  }
  const tienda = await pedirApi(conexion.storeId, conexion.accessToken, "/store") as { name?: unknown };
  const productos = await listarProductosApi();
  return {
    conectada: true,
    storeId: conexion.storeId,
    tienda: textoNombre(tienda.name) || null,
    productos: productos.map((producto) => ({
      id: Number(producto.id),
      nombre: textoNombre(producto.name) || `Producto ${producto.id}`,
    })),
  };
}

function escaparHtml(texto: string): string {
  return texto
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function paginaConexion(titulo: string, detalle: string): string {
  const tituloSeguro = escaparHtml(titulo);
  const detalleSeguro = escaparHtml(detalle);
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${tituloSeguro}</title>
    <style>
      body { font-family: sans-serif; margin: 2rem; color: #1b1b1b; background: #f6f6f6; }
      main { max-width: 36rem; }
      a { color: #0b6b3a; }
    </style>
  </head>
  <body>
    <main>
      <h1>${tituloSeguro}</h1>
      <p>${detalleSeguro}</p>
      <p><a href="/tiendanube">Ver la conexión en Alpodox</a></p>
    </main>
  </body>
</html>`;
}
