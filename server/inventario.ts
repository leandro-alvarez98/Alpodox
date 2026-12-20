import crypto from "node:crypto";
import { sql } from "./conexion.js";
import { conexionPorUserId, enviarConToken, pedirConToken } from "./mercadolibre.js";
import { actualizarStockVariante, leerPedidoTienda, listarVariantesTienda } from "./tiendanube.js";
import type { CuentaMl } from "./types.js";

export type FilaInventario = {
  productoId: string;
  nombre: string;
  origen: string;
  unidades: number;
  publicaciones: number;
  vinculoTienda: string | null;
};

export type VarianteParaVincular = {
  productId: string;
  variantId: string;
  nombre: string;
  stock: number | null;
  productoId: string | null;
};

function idNuevo(): string {
  return crypto.randomUUID();
}

function packsDesdeUnidades(unidades: number, pack: number): number {
  if (pack <= 0) return 0;
  return Math.max(0, Math.floor(unidades / pack));
}

export async function listarInventario(): Promise<FilaInventario[]> {
  const filas = await sql<{
    productoId: string;
    nombre: string;
    origen: string;
    unidades: number | null;
    publicaciones: number;
    variantId: string | null;
  }[]>`
    SELECT
      p.id AS producto_id,
      p.nombre,
      p.origen,
      i.unidades,
      (SELECT count(*) FROM publicaciones pub WHERE pub.producto_id = p.id) AS publicaciones,
      v.variant_id
    FROM productos p
    LEFT JOIN inventario i ON i.producto_id = p.id
    LEFT JOIN tiendanube_vinculo v ON v.producto_id = p.id
    WHERE p.eliminado = false
    ORDER BY p.nombre`;
  return filas.map((fila) => ({
    productoId: fila.productoId,
    nombre: fila.nombre,
    origen: fila.origen,
    unidades: Number(fila.unidades ?? 0),
    publicaciones: Number(fila.publicaciones ?? 0),
    vinculoTienda: fila.variantId,
  }));
}

async function unidadesDe(productoId: string): Promise<number> {
  const [fila] = await sql<{ unidades: number }[]>`
    SELECT unidades FROM inventario WHERE producto_id = ${productoId}`;
  return Number(fila?.unidades ?? 0);
}

async function guardarUnidades(productoId: string, unidades: number): Promise<void> {
  await sql`
    INSERT INTO inventario (producto_id, unidades, actualizado_en)
    VALUES (${productoId}, ${unidades}, now())
    ON CONFLICT (producto_id) DO UPDATE SET
      unidades = EXCLUDED.unidades,
      actualizado_en = now()`;
}

async function registrarMovimiento(
  productoId: string,
  tipo: "conteo" | "venta" | "cancelacion" | "full",
  unidades: number,
  canal: string,
  referencia: string,
): Promise<void> {
  await sql`
    INSERT INTO inventario_movimiento (id, producto_id, tipo, unidades, canal, referencia)
    VALUES (${idNuevo()}, ${productoId}, ${tipo}, ${unidades}, ${canal}, ${referencia})`;
}

export async function ajustarInventario(productoId: string, unidades: number): Promise<FilaInventario[]> {
  if (!Number.isFinite(unidades) || unidades < 0) throw new Error("Las unidades tienen que ser cero o más.");
  const [producto] = await sql<{ id: string }[]>`SELECT id FROM productos WHERE id = ${productoId} AND eliminado = false`;
  if (!producto) throw new Error("Ese producto no está en Alpodox.");
  const anterior = await unidadesDe(productoId);
  await guardarUnidades(productoId, unidades);
  await registrarMovimiento(productoId, "conteo", unidades - anterior, "alpodox", "conteo");
  await publicarStockLocal(productoId);
  return listarInventario();
}

export async function listarVariantesParaVincular(): Promise<VarianteParaVincular[]> {
  const variantes = await listarVariantesTienda();
  const vinculos = await sql<{ productoId: string; variantId: string }[]>`
    SELECT producto_id, variant_id FROM tiendanube_vinculo`;
  const porVariante = new Map(vinculos.map((fila) => [fila.variantId, fila.productoId]));
  return variantes
    .filter((fila) => fila.variantId)
    .map((fila) => ({
      ...fila,
      productoId: porVariante.get(fila.variantId) ?? null,
    }));
}

export async function vincularTienda(
  productoId: string,
  productId: string,
  variantId: string,
  unidadesPorPack: number,
): Promise<FilaInventario[]> {
  if (!productId || !variantId) throw new Error("Falta el producto o la variante de Tienda Nube.");
  if (!Number.isFinite(unidadesPorPack) || unidadesPorPack <= 0) {
    throw new Error("El pack de Tienda Nube tiene que ser mayor a cero.");
  }
  await sql`
    INSERT INTO tiendanube_vinculo (producto_id, product_id, variant_id, unidades_por_pack)
    VALUES (${productoId}, ${productId}, ${variantId}, ${unidadesPorPack})
    ON CONFLICT (producto_id) DO UPDATE SET
      product_id = EXCLUDED.product_id,
      variant_id = EXCLUDED.variant_id,
      unidades_por_pack = EXCLUDED.unidades_por_pack`;
  await publicarStockLocal(productoId);
  return listarInventario();
}

async function publicarEnAviso(cuenta: CuentaMl, numero: string, packs: number): Promise<void> {
  const itemId = numero.toUpperCase().startsWith("MLA") ? numero.toUpperCase() : `MLA${numero}`;
  const item = await pedirConToken(cuenta, `/items/${itemId}`) as {
    shipping?: { logistic_type?: string };
    user_product_id?: string;
    variations?: { id?: number }[];
  };
  const logistica = String(item.shipping?.logistic_type ?? "");
  if (logistica === "fulfillment") return;

  if (item.user_product_id) {
    try {
      const stock = await pedirConToken(cuenta, `/user-products/${item.user_product_id}/stock`) as {
        locations?: { type?: string }[];
      };
      const tipos = new Set((stock.locations ?? []).map((loc) => loc.type));
      if (tipos.has("seller_warehouse")) {
        await enviarConToken(cuenta, `/user-products/${item.user_product_id}/stock/type/seller_warehouse`, { quantity: packs });
        return;
      }
      if (tipos.has("selling_address")) {
        await enviarConToken(cuenta, `/user-products/${item.user_product_id}/stock/type/selling_address`, { quantity: packs });
        return;
      }
    } catch {
      // Si la cuenta no usa depósitos, se actualiza el aviso.
    }
  }

  if (item.variations && item.variations.length > 0) {
    await enviarConToken(cuenta, `/items/${itemId}`, {
      variations: item.variations.map((variacion) => ({ id: variacion.id, available_quantity: packs })),
    });
    return;
  }
  await enviarConToken(cuenta, `/items/${itemId}`, { available_quantity: packs });
}

export async function publicarStockLocal(productoId: string): Promise<void> {
  const unidades = await unidadesDe(productoId);
  const publicaciones = await sql<{
    cuenta: CuentaMl;
    numeroPublicacion: string | null;
    unidadesPorPaqueteVenta: number;
  }[]>`
    SELECT cuenta, numero_publicacion, unidades_por_paquete_venta
    FROM publicaciones
    WHERE producto_id = ${productoId} AND numero_publicacion IS NOT NULL`;
  for (const publicacion of publicaciones) {
    if (!publicacion.numeroPublicacion) continue;
    const packs = packsDesdeUnidades(unidades, Number(publicacion.unidadesPorPaqueteVenta));
    try {
      await publicarEnAviso(publicacion.cuenta, publicacion.numeroPublicacion.replace(/^#/, "").replace(/^mla/i, ""), packs);
    } catch (error) {
      console.error(error);
    }
  }
  const [vinculo] = await sql<{ productId: string; variantId: string; unidadesPorPack: number }[]>`
    SELECT product_id, variant_id, unidades_por_pack
    FROM tiendanube_vinculo
    WHERE producto_id = ${productoId}`;
  if (vinculo) {
    const packs = packsDesdeUnidades(unidades, Number(vinculo.unidadesPorPack));
    try {
      await actualizarStockVariante(vinculo.productId, vinculo.variantId, packs);
    } catch (error) {
      console.error(error);
    }
  }
}

async function productoDePublicacion(cuenta: CuentaMl, itemId: string): Promise<{ productoId: string; pack: number } | null> {
  const numero = itemId.replace(/^MLA/i, "");
  const [fila] = await sql<{ productoId: string; unidadesPorPaqueteVenta: number }[]>`
    SELECT producto_id, unidades_por_paquete_venta
    FROM publicaciones
    WHERE cuenta = ${cuenta}
      AND regexp_replace(coalesce(numero_publicacion, ''), '^MLA', '', 'i') = ${numero}`;
  if (!fila) return null;
  return { productoId: fila.productoId, pack: Number(fila.unidadesPorPaqueteVenta) };
}

async function pedidoYaVisto(canal: string, pedidoId: string): Promise<string | null> {
  const [fila] = await sql<{ estado: string }[]>`
    SELECT estado FROM inventario_pedido WHERE canal = ${canal} AND pedido_id = ${pedidoId}`;
  return fila?.estado ?? null;
}

async function marcarPedido(canal: string, pedidoId: string, estado: string): Promise<void> {
  await sql`
    INSERT INTO inventario_pedido (canal, pedido_id, estado)
    VALUES (${canal}, ${pedidoId}, ${estado})
    ON CONFLICT (canal, pedido_id) DO UPDATE SET estado = EXCLUDED.estado`;
}

async function moverPorVenta(
  productoId: string,
  unidades: number,
  canal: string,
  referencia: string,
  full: boolean,
): Promise<void> {
  if (full) {
    await registrarMovimiento(productoId, "full", 0, canal, referencia);
    return;
  }
  const actual = await unidadesDe(productoId);
  const siguiente = Math.max(0, actual - unidades);
  await guardarUnidades(productoId, siguiente);
  await registrarMovimiento(productoId, "venta", siguiente - actual, canal, referencia);
  await publicarStockLocal(productoId);
}

async function devolverPorCancelacion(productoId: string, unidades: number, canal: string, referencia: string): Promise<void> {
  const actual = await unidadesDe(productoId);
  const siguiente = actual + unidades;
  await guardarUnidades(productoId, siguiente);
  await registrarMovimiento(productoId, "cancelacion", unidades, canal, referencia);
  await publicarStockLocal(productoId);
}

export async function procesarAvisoMl(aviso: { topic?: unknown; resource?: unknown; user_id?: unknown }): Promise<void> {
  const topic = String(aviso.topic ?? "");
  const resource = String(aviso.resource ?? "");
  const userId = String(aviso.user_id ?? "");
  if (topic !== "orders_v2" && topic !== "orders") return;
  const pedidoId = resource.split("/").filter(Boolean).pop();
  if (!pedidoId || !userId) return;
  const conexion = await conexionPorUserId(userId);
  if (!conexion) return;

  const pedido = await pedirConToken(conexion.cuenta, `/orders/${pedidoId}`) as {
    status?: string;
    order_items?: { quantity?: number; item?: { id?: string } }[];
    shipping?: { id?: number };
  };
  const estado = String(pedido.status ?? "");
  const visto = await pedidoYaVisto(conexion.cuenta, pedidoId);
  const lineas = pedido.order_items ?? [];

  if ((estado === "paid" || estado === "confirmed") && visto !== "descontado" && visto !== "full") {
    let huboLocal = false;
    for (const linea of lineas) {
      const itemId = String(linea.item?.id ?? "");
      const cantidad = Number(linea.quantity ?? 0);
      if (!itemId || cantidad <= 0) continue;
      const local = await productoDePublicacion(conexion.cuenta, itemId);
      if (!local) continue;
      let full = false;
      try {
        const item = await pedirConToken(conexion.cuenta, `/items/${itemId}`) as { shipping?: { logistic_type?: string } };
        full = item.shipping?.logistic_type === "fulfillment";
      } catch {
        full = false;
      }
      await moverPorVenta(local.productoId, cantidad * local.pack, conexion.cuenta, pedidoId, full);
      if (!full) huboLocal = true;
    }
    await marcarPedido(conexion.cuenta, pedidoId, huboLocal ? "descontado" : "full");
    return;
  }

  if (estado === "cancelled" && visto === "descontado") {
    for (const linea of lineas) {
      const itemId = String(linea.item?.id ?? "");
      const cantidad = Number(linea.quantity ?? 0);
      if (!itemId || cantidad <= 0) continue;
      const local = await productoDePublicacion(conexion.cuenta, itemId);
      if (!local) continue;
      await devolverPorCancelacion(local.productoId, cantidad * local.pack, conexion.cuenta, pedidoId);
    }
    await marcarPedido(conexion.cuenta, pedidoId, "cancelado");
  }
}

export async function procesarPedidoTienda(pedidoId: string): Promise<void> {
  const pedido = await leerPedidoTienda(pedidoId);
  const visto = await pedidoYaVisto("TiendaNube", pedido.id);
  const pagado = ["paid", "authorized", "confirmed"].includes(pedido.estado);
  if (pagado && visto !== "descontado") {
    for (const linea of pedido.productos) {
      const [vinculo] = await sql<{ productoId: string; unidadesPorPack: number }[]>`
        SELECT producto_id, unidades_por_pack
        FROM tiendanube_vinculo
        WHERE product_id = ${linea.productId} AND variant_id = ${linea.variantId}`;
      if (!vinculo || linea.cantidad <= 0) continue;
      await moverPorVenta(
        vinculo.productoId,
        linea.cantidad * Number(vinculo.unidadesPorPack),
        "TiendaNube",
        pedido.id,
        false,
      );
    }
    await marcarPedido("TiendaNube", pedido.id, "descontado");
    return;
  }
  if ((pedido.estado === "voided" || pedido.estado === "cancelled") && visto === "descontado") {
    for (const linea of pedido.productos) {
      const [vinculo] = await sql<{ productoId: string; unidadesPorPack: number }[]>`
        SELECT producto_id, unidades_por_pack
        FROM tiendanube_vinculo
        WHERE product_id = ${linea.productId} AND variant_id = ${linea.variantId}`;
      if (!vinculo || linea.cantidad <= 0) continue;
      await devolverPorCancelacion(
        vinculo.productoId,
        linea.cantidad * Number(vinculo.unidadesPorPack),
        "TiendaNube",
        pedido.id,
      );
    }
    await marcarPedido("TiendaNube", pedido.id, "cancelado");
  }
}
