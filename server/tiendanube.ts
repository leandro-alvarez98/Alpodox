import crypto from "node:crypto";
import { sql } from "./conexion.js";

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

async function pedirApi(storeId: string, token: string, ruta: string): Promise<unknown> {
  const respuesta = await fetch(`https://api.tiendanube.com/${API_VERSION}/${storeId}${ruta}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": USER_AGENT,
    },
  });
  if (!respuesta.ok) {
    throw new Error(`Tienda Nube respondió ${respuesta.status} al leer ${ruta}.`);
  }
  return respuesta.json();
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
};

export async function listarVariantesTienda(): Promise<VarianteTiendanube[]> {
  const conexion = await conexionActual();
  if (!conexion) return [];
  const productos = await pedirApi(conexion.storeId, conexion.accessToken, "/products") as {
    id?: unknown;
    name?: unknown;
    variants?: { id?: unknown; stock?: unknown; values?: unknown }[];
  }[];
  const filas: VarianteTiendanube[] = [];
  for (const producto of Array.isArray(productos) ? productos : []) {
    const productId = String(producto.id ?? "");
    const nombreProducto = textoNombre(producto.name) || `Producto ${productId}`;
    const variantes = Array.isArray(producto.variants) ? producto.variants : [];
    if (variantes.length === 0) {
      filas.push({ productId, variantId: "", nombre: nombreProducto, stock: null });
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

export async function leerTiendaYProductos(): Promise<LecturaTiendanube> {
  const conexion = await conexionActual();
  if (!conexion) {
    return { conectada: false, storeId: null, tienda: null, productos: [] };
  }
  const tienda = await pedirApi(conexion.storeId, conexion.accessToken, "/store") as { name?: unknown };
  const productos = await pedirApi(conexion.storeId, conexion.accessToken, "/products") as { id?: unknown; name?: unknown }[];
  return {
    conectada: true,
    storeId: conexion.storeId,
    tienda: textoNombre(tienda.name) || null,
    productos: (Array.isArray(productos) ? productos : []).map((producto) => ({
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
