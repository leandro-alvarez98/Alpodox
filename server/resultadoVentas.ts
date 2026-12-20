import { sql } from "./conexion.js";
import { costosUnitariosPorProducto, listarGastos } from "./db.js";
import { pedirMlDeCuenta, tokenDeCuenta } from "./mercadolibre.js";
import { conexionActual, pedirApiEstado, permisosFaltantesTienda } from "./tiendanube.js";
import type { CuentaMl } from "./types.js";

export type CuentaResultado = CuentaMl | "Tienda Nube";

export type FiltroResultado = {
  desde: string;
  hasta: string;
  cuenta: "todas" | CuentaResultado;
};

export type VentaResultado = {
  id: string;
  fecha: string;
  cuenta: CuentaResultado;
  producto: string;
  productoId: string | null;
  origen: "compra" | "fabricacion" | null;
  vendido: number;
  comision: number | null;
  envio: number | null;
  neto: number | null;
  sinCargar: boolean;
};

export type FilaCuentaResultado = {
  cuenta: CuentaResultado;
  leida: boolean;
  motivo: string | null;
  vendido: number | null;
  comision: number | null;
  envio: number | null;
  publicidadYOtros: number | null;
  costoMercaderia: number | null;
  queda: number | null;
};

export type ResultadoVentas = {
  desde: string;
  hasta: string;
  cuenta: FiltroResultado["cuenta"];
  completo: boolean;
  avisos: string[];
  vendido: number | null;
  comision: number | null;
  envio: number | null;
  publicidadYOtros: number | null;
  costoMercaderia: number | null;
  gastosNegocio: number;
  queda: number | null;
  cuentas: FilaCuentaResultado[];
  ventas: VentaResultado[];
};

type PublicacionCruce = {
  productoId: string;
  cuenta: string;
  numero: string;
  pack: number;
};

type VinculoTienda = {
  productoId: string;
  productId: string;
  variantId: string;
  pack: number;
};

type LineaVenta = {
  id: string;
  fecha: string;
  cuenta: CuentaResultado;
  producto: string;
  productoId: string | null;
  origen: "compra" | "fabricacion" | null;
  vendido: number;
  comision: number | null;
  envio: number | null;
  costoMercaderia: number;
  sinCargar: boolean;
};

function numero(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function pedidosVaciosTienda(status: number, cuerpo: unknown): boolean {
  if (status !== 404 || !cuerpo || typeof cuerpo !== "object") return false;
  const descripcion = String((cuerpo as { description?: unknown }).description ?? "");
  return descripcion.toLowerCase().includes("last page is 0");
}

function plata(valor: unknown): number | null {
  if (valor == null || valor === "") return null;
  if (typeof valor === "object" && valor && "value" in valor) return plata((valor as { value: unknown }).value);
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

function dia(valor: unknown): string {
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  return String(valor ?? "").slice(0, 10);
}

function fechaMl(fecha: string, fin: boolean): string {
  return `${fecha}T${fin ? "23:59:59.999" : "00:00:00.000"}-03:00`;
}

function normalizarPublicacion(valor: string): string {
  return valor.trim().replace(/^#/, "").replace(/^mla/i, "");
}

function categoriaMercaderia(categoria: string): boolean {
  return categoria.trim().toLowerCase() === "productos";
}

function categoriaYaLeidaEnPlataforma(categoria: string): boolean {
  const texto = categoria.trim().toLowerCase();
  return texto.includes("publicidad") || texto.includes("mercado libre");
}

async function enTandas<T, R>(items: T[], tanda: number, leer: (item: T) => Promise<R>): Promise<R[]> {
  const salida: R[] = [];
  for (let i = 0; i < items.length; i += tanda) {
    const grupo = items.slice(i, i + tanda);
    salida.push(...await Promise.all(grupo.map(leer)));
  }
  return salida;
}

async function publicacionesCruce(): Promise<PublicacionCruce[]> {
  const filas = await sql<{ productoId: string; cuenta: string; numero: string | null; pack: number }[]>`
    SELECT producto_id, cuenta, numero_publicacion AS numero, unidades_por_paquete_venta AS pack
    FROM publicaciones`;
  return filas
    .filter((fila) => fila.numero)
    .map((fila) => ({
      productoId: fila.productoId,
      cuenta: fila.cuenta,
      numero: normalizarPublicacion(String(fila.numero)),
      pack: Number(fila.pack) || 1,
    }));
}

async function vinculosTienda(): Promise<VinculoTienda[]> {
  return [...(await sql<VinculoTienda[]>`
    SELECT producto_id, product_id, variant_id, unidades_por_pack AS pack
    FROM tiendanube_vinculo`)];
}

function motivoMl(cuenta: CuentaMl, status: number, que: string): string {
  if (status === 0) return `${cuenta} no está conectada.`;
  if (status === 401 || status === 403) return `${cuenta} no tiene permiso de ${que}. Hay que reconectar la cuenta.`;
  return `No se pudo leer ${que} de ${cuenta}.`;
}

async function pedidosMl(cuenta: CuentaMl, desde: string, hasta: string): Promise<{ pedidos: Record<string, unknown>[]; status: number }> {
  const sesion = await tokenDeCuenta(cuenta);
  if (!sesion) return { pedidos: [], status: 0 };
  const pedidos: Record<string, unknown>[] = [];
  let offset = 0;
  for (;;) {
    const ruta = `/orders/search?seller=${encodeURIComponent(sesion.userId)}&order.status=paid`
      + `&order.date_created.from=${encodeURIComponent(fechaMl(desde, false))}`
      + `&order.date_created.to=${encodeURIComponent(fechaMl(hasta, true))}`
      + `&sort=date_desc&limit=50&offset=${offset}`;
    const lectura = await pedirMlDeCuenta(cuenta, ruta);
    if (!lectura.ok) return { pedidos: [], status: lectura.status };
    const cuerpo = lectura.cuerpo as { results?: Record<string, unknown>[]; paging?: { total?: number } };
    const pagina = Array.isArray(cuerpo.results) ? cuerpo.results : [];
    pedidos.push(...pagina);
    offset += pagina.length;
    const total = Number(cuerpo.paging?.total ?? pedidos.length);
    if (pagina.length === 0 || offset >= total || offset >= 1000) break;
  }
  return { pedidos, status: 200 };
}

async function costoEnvioMl(cuenta: CuentaMl, shipmentId: string, cache: Map<string, number | null>): Promise<number | null> {
  if (cache.has(shipmentId)) return cache.get(shipmentId) ?? null;
  const lectura = await pedirMlDeCuenta(cuenta, `/shipments/${encodeURIComponent(shipmentId)}/costs`, { "x-format-new": "true" });
  if (!lectura.ok) {
    cache.set(shipmentId, null);
    return null;
  }
  const cuerpo = lectura.cuerpo as { senders?: { cost?: unknown }[] };
  const costo = (cuerpo.senders ?? []).reduce((suma, item) => suma + numero(item.cost), 0);
  cache.set(shipmentId, costo);
  return costo;
}

function periodoSolapa(desdePeriodo: string, hastaPeriodo: string, desde: string, hasta: string): boolean {
  return desdePeriodo <= hasta && hastaPeriodo >= desde;
}

async function cargosFacturacionMl(cuenta: CuentaMl, desde: string, hasta: string): Promise<{ monto: number | null; status: number }> {
  const periodos = await pedirMlDeCuenta(cuenta, "/billing/integration/monthly/periods?group=ML&document_type=BILL&limit=12");
  if (!periodos.ok) return { monto: null, status: periodos.status };
  const cuerpo = periodos.cuerpo as {
    results?: { key?: string; period?: { date_from?: string; date_to?: string } }[];
  };
  const claves = (cuerpo.results ?? [])
    .filter((item) => {
      const desdePeriodo = dia(item.period?.date_from);
      const hastaPeriodo = dia(item.period?.date_to);
      return item.key && desdePeriodo && hastaPeriodo && periodoSolapa(desdePeriodo, hastaPeriodo, desde, hasta);
    })
    .map((item) => String(item.key));
  if (claves.length === 0) return { monto: 0, status: 200 };

  let total = 0;
  for (const clave of claves) {
    const resumen = await pedirMlDeCuenta(cuenta, `/billing/integration/periods/key/${encodeURIComponent(clave)}/summary/details?group=ML`);
    if (!resumen.ok) return { monto: null, status: resumen.status };
    const detalle = resumen.cuerpo as {
      bill_includes?: {
        total_perceptions?: unknown;
        charges?: { type?: string; amount?: unknown }[];
        bonuses?: { type?: string; label?: string; amount?: unknown }[];
      };
    };
    const cargos = detalle.bill_includes?.charges ?? [];
    const bonos = detalle.bill_includes?.bonuses ?? [];
    for (const cargo of cargos) {
      const tipo = String(cargo.type ?? "");
      if (tipo === "CV" || tipo === "CXD") continue;
      total += numero(cargo.amount);
    }
    total += numero(detalle.bill_includes?.total_perceptions);
    for (const bono of bonos) {
      const texto = `${bono.type ?? ""} ${bono.label ?? ""}`.toLowerCase();
      if (texto.includes("venta") || texto.includes("envío") || texto.includes("envio")) continue;
      total -= numero(bono.amount);
    }
  }
  return { monto: total, status: 200 };
}

async function leerCuentaMl(
  cuenta: CuentaMl,
  desde: string,
  hasta: string,
  publicaciones: PublicacionCruce[],
  costos: Map<string, { nombre: string; origen: "compra" | "fabricacion"; costoPorUnidad: number }>,
): Promise<{ fila: FilaCuentaResultado; ventas: LineaVenta[]; facturacionLeida: boolean }> {
  const lectura = await pedidosMl(cuenta, desde, hasta);
  if (lectura.status !== 200) {
    return {
      fila: {
        cuenta,
        leida: false,
        motivo: motivoMl(cuenta, lectura.status, "ventas y envíos"),
        vendido: null,
        comision: null,
        envio: null,
        publicidadYOtros: null,
        costoMercaderia: null,
        queda: null,
      },
      ventas: [],
      facturacionLeida: false,
    };
  }

  const cacheEnvio = new Map<string, number | null>();
  const shipmentIds = [...new Set(lectura.pedidos.map((pedido) => {
    const shipping = pedido.shipping as { id?: unknown } | undefined;
    return shipping?.id == null ? "" : String(shipping.id);
  }).filter(Boolean))];
  await enTandas(shipmentIds, 4, (id) => costoEnvioMl(cuenta, id, cacheEnvio));
  const envioIncompleto = shipmentIds.some((id) => cacheEnvio.get(id) == null);

  const ventas: LineaVenta[] = [];
  for (const pedido of lectura.pedidos) {
    const items = Array.isArray(pedido.order_items) ? pedido.order_items as Record<string, unknown>[] : [];
    const shipping = pedido.shipping as { id?: unknown } | undefined;
    const shipmentId = shipping?.id == null ? "" : String(shipping.id);
    const envioPedido = shipmentId ? (cacheEnvio.get(shipmentId) ?? null) : 0;
    const vendidoPedido = items.reduce((suma, item) => suma + numero(item.unit_price) * numero(item.quantity), 0);
    const fecha = dia(pedido.date_created ?? pedido.date_closed);
    for (const item of items) {
      const publicacion = item.item as { id?: unknown; title?: unknown } | undefined;
      const numeroPub = normalizarPublicacion(String(publicacion?.id ?? ""));
      const cruce = publicaciones.find((fila) => fila.cuenta === cuenta && fila.numero === numeroPub);
      const costo = cruce ? costos.get(cruce.productoId) : undefined;
      const cantidad = numero(item.quantity);
      const vendido = numero(item.unit_price) * cantidad;
      const parte = vendidoPedido > 0 ? vendido / vendidoPedido : 1 / Math.max(items.length, 1);
      const comision = numero(item.sale_fee);
      const envio = envioPedido == null ? null : envioPedido * parte;
      ventas.push({
        id: `${cuenta}-${pedido.id}-${numeroPub || ventas.length}`,
        fecha,
        cuenta,
        producto: costo?.nombre || String(publicacion?.title ?? "Publicación sin cargar"),
        productoId: cruce?.productoId ?? null,
        origen: costo?.origen ?? null,
        vendido,
        comision,
        envio,
        costoMercaderia: costo && cruce ? costo.costoPorUnidad * cruce.pack * cantidad : 0,
        sinCargar: !cruce,
      });
    }
  }

  const facturacion = await cargosFacturacionMl(cuenta, desde, hasta);
  const vendido = ventas.reduce((suma, venta) => suma + venta.vendido, 0);
  const comision = ventas.reduce((suma, venta) => suma + (venta.comision ?? 0), 0);
  const envio = envioIncompleto ? null : ventas.reduce((suma, venta) => suma + (venta.envio ?? 0), 0);
  const costoMercaderia = ventas.reduce((suma, venta) => suma + venta.costoMercaderia, 0);
  const publicidadYOtros = facturacion.monto;
  const leida = !envioIncompleto && publicidadYOtros != null;
  const motivo = envioIncompleto
    ? `${cuenta} no pudo leer el costo de algún envío.`
    : publicidadYOtros == null
      ? motivoMl(cuenta, facturacion.status, "facturación")
      : null;
  const queda = leida && envio != null && publicidadYOtros != null
    ? vendido - comision - envio - publicidadYOtros - costoMercaderia
    : null;

  return {
    fila: {
      cuenta,
      leida,
      motivo,
      vendido,
      comision,
      envio,
      publicidadYOtros,
      costoMercaderia,
      queda,
    },
    ventas,
    facturacionLeida: publicidadYOtros != null,
  };
}

type PedidoTienda = {
  id?: unknown;
  created_at?: unknown;
  payment_status?: unknown;
  subtotal?: unknown;
  discount?: unknown;
  shipping_cost_owner?: unknown;
  products?: { product_id?: unknown; variant_id?: unknown; quantity?: unknown; price?: unknown; name?: unknown }[];
  fulfillments?: { shipping?: { merchant_cost?: unknown } }[];
  fulfillment_orders?: { shipping?: { merchant_cost?: unknown } }[];
};

function envioDePedidoTienda(pedido: PedidoTienda): number | null {
  const despachos = pedido.fulfillments ?? pedido.fulfillment_orders ?? [];
  if (despachos.length > 0) {
    let total = 0;
    let leido = false;
    for (const despacho of despachos) {
      const costo = plata(despacho.shipping?.merchant_cost);
      if (costo == null) continue;
      total += costo;
      leido = true;
    }
    if (leido) return total;
  }
  return plata(pedido.shipping_cost_owner);
}

async function pedidosTienda(desde: string, hasta: string): Promise<{ pedidos: PedidoTienda[]; faltaDespacho: boolean; status: number; motivo: string | null }> {
  const conexion = await conexionActual();
  if (!conexion) {
    return { pedidos: [], faltaDespacho: true, status: 0, motivo: "Tienda Nube no está conectada." };
  }
  const faltan = permisosFaltantesTienda(conexion.scope);
  if (faltan.includes("lectura de pedidos")) {
    return { pedidos: [], faltaDespacho: true, status: 403, motivo: "Tienda Nube no tiene permiso de lectura de pedidos. Hay que volver a autorizar la tienda." };
  }
  let faltaDespacho = faltan.includes("lectura de despachos");
  const pedidos: PedidoTienda[] = [];
  let pagina = 1;
  for (;;) {
    const agregados = faltaDespacho ? "" : "&aggregates=fulfillment_orders";
    const ruta = `/orders?payment_status=paid&created_at_min=${encodeURIComponent(`${desde}T00:00:00-03:00`)}`
      + `&created_at_max=${encodeURIComponent(`${hasta}T23:59:59-03:00`)}&per_page=50&page=${pagina}${agregados}`;
    let lectura = await pedirApiEstado(conexion.storeId, conexion.accessToken, ruta);
    if (!lectura.ok && !faltaDespacho && (lectura.status === 401 || lectura.status === 403)) {
      lectura = await pedirApiEstado(
        conexion.storeId,
        conexion.accessToken,
        ruta.replace("&aggregates=fulfillment_orders", ""),
      );
      if (lectura.ok) {
        faltaDespacho = true;
        const cuerpo = Array.isArray(lectura.cuerpo) ? lectura.cuerpo as PedidoTienda[] : [];
        pedidos.push(...cuerpo);
        if (cuerpo.length < 50) break;
        pagina += 1;
        continue;
      }
    }
    if (!lectura.ok && pedidosVaciosTienda(lectura.status, lectura.cuerpo)) {
      break;
    }
    if (!lectura.ok) {
      return {
        pedidos: [],
        faltaDespacho: true,
        status: lectura.status,
        motivo: lectura.status === 401 || lectura.status === 403
          ? "Tienda Nube no tiene permiso para leer los pedidos. Hay que volver a autorizar la tienda."
          : "No se pudieron leer los pedidos de Tienda Nube.",
      };
    }
    const cuerpo = Array.isArray(lectura.cuerpo) ? lectura.cuerpo as PedidoTienda[] : [];
    pedidos.push(...cuerpo);
    if (cuerpo.length < 50) break;
    pagina += 1;
    if (pagina > 40) break;
  }
  return { pedidos, faltaDespacho, status: 200, motivo: null };
}

async function leerCuentaTienda(
  desde: string,
  hasta: string,
  vinculos: VinculoTienda[],
  costos: Map<string, { nombre: string; origen: "compra" | "fabricacion"; costoPorUnidad: number }>,
): Promise<{ fila: FilaCuentaResultado; ventas: LineaVenta[] }> {
  const lectura = await pedidosTienda(desde, hasta);
  if (lectura.status !== 200) {
    return {
      fila: {
        cuenta: "Tienda Nube",
        leida: false,
        motivo: lectura.motivo,
        vendido: null,
        comision: null,
        envio: null,
        publicidadYOtros: null,
        costoMercaderia: null,
        queda: null,
      },
      ventas: [],
    };
  }

  const ventas: LineaVenta[] = [];
  let envioIncompleto = lectura.faltaDespacho;
  for (const pedido of lectura.pedidos) {
    const productos = pedido.products ?? [];
    const vendidoPedido = Math.max(0, numero(pedido.subtotal) - numero(pedido.discount));
    const envioPedido = envioDePedidoTienda(pedido);
    if (envioPedido == null) envioIncompleto = true;
    const fecha = dia(pedido.created_at);
    const lineas = productos.length > 0 ? productos : [{ name: "Pedido", quantity: 1, price: vendidoPedido }];
    const bruto = lineas.reduce((suma, linea) => suma + numero(linea.price) * numero(linea.quantity), 0);
    for (const linea of lineas) {
      const cantidad = numero(linea.quantity) || 1;
      const brutoLinea = numero(linea.price) * cantidad;
      const parte = bruto > 0 ? brutoLinea / bruto : 1 / lineas.length;
      const vendido = vendidoPedido * parte;
      const vinculo = vinculos.find((fila) => fila.productId === String(linea.product_id ?? "") && fila.variantId === String(linea.variant_id ?? ""))
        ?? vinculos.find((fila) => fila.productId === String(linea.product_id ?? ""));
      const costo = vinculo ? costos.get(vinculo.productoId) : undefined;
      ventas.push({
        id: `TN-${pedido.id}-${linea.product_id ?? "x"}-${linea.variant_id ?? "x"}`,
        fecha,
        cuenta: "Tienda Nube",
        producto: costo?.nombre || String(linea.name ?? "Producto sin cargar"),
        productoId: vinculo?.productoId ?? null,
        origen: costo?.origen ?? null,
        vendido,
        comision: null,
        envio: envioPedido == null ? null : envioPedido * parte,
        costoMercaderia: costo && vinculo ? costo.costoPorUnidad * vinculo.pack * cantidad : 0,
        sinCargar: !vinculo,
      });
    }
  }

  const vendido = ventas.reduce((suma, venta) => suma + venta.vendido, 0);
  const envio = envioIncompleto ? null : ventas.reduce((suma, venta) => suma + (venta.envio ?? 0), 0);
  const costoMercaderia = ventas.reduce((suma, venta) => suma + venta.costoMercaderia, 0);
  const motivo = envioIncompleto
    ? "Falta el permiso de lectura de despachos, o no se pudo leer el envío a cargo de la tienda. Hay que volver a autorizar Tienda Nube."
    : "La comisión del medio de pago no se puede leer. Esa plata sigue en Gastos.";
  return {
    fila: {
      cuenta: "Tienda Nube",
      leida: !envioIncompleto,
      motivo,
      vendido,
      comision: null,
      envio,
      publicidadYOtros: 0,
      costoMercaderia,
      queda: envio == null ? null : vendido - envio - costoMercaderia,
    },
    ventas,
  };
}

function cuentasPedidas(cuenta: FiltroResultado["cuenta"]): CuentaResultado[] {
  if (cuenta === "todas") return ["Alpodox", "ALP", "Tienda Nube"];
  return [cuenta];
}

export async function leerResultadoVentas(filtro: FiltroResultado): Promise<ResultadoVentas> {
  const [costos, publicaciones, vinculos, gastos] = await Promise.all([
    costosUnitariosPorProducto(),
    publicacionesCruce(),
    vinculosTienda(),
    listarGastos(),
  ]);
  const pedidas = cuentasPedidas(filtro.cuenta);
  const filas: FilaCuentaResultado[] = [];
  const ventas: LineaVenta[] = [];
  let facturacionLeida = false;

  if (pedidas.includes("Alpodox")) {
    const lectura = await leerCuentaMl("Alpodox", filtro.desde, filtro.hasta, publicaciones, costos);
    filas.push(lectura.fila);
    ventas.push(...lectura.ventas);
    facturacionLeida = facturacionLeida || lectura.facturacionLeida;
  }
  if (pedidas.includes("ALP")) {
    const lectura = await leerCuentaMl("ALP", filtro.desde, filtro.hasta, publicaciones, costos);
    filas.push(lectura.fila);
    ventas.push(...lectura.ventas);
    facturacionLeida = facturacionLeida || lectura.facturacionLeida;
  }
  if (pedidas.includes("Tienda Nube")) {
    const lectura = await leerCuentaTienda(filtro.desde, filtro.hasta, vinculos, costos);
    filas.push(lectura.fila);
    ventas.push(...lectura.ventas);
  }

  const gastosNegocio = gastos
    .filter((gasto) => {
      const fecha = dia(gasto.fecha);
      if (fecha < filtro.desde || fecha > filtro.hasta) return false;
      if (categoriaMercaderia(gasto.categoria)) return false;
      if (facturacionLeida && categoriaYaLeidaEnPlataforma(gasto.categoria)) return false;
      return true;
    })
    .reduce((suma, gasto) => suma + (Number(gasto.total) - Number(gasto.devuelto)), 0);

  const completo = filas.every((fila) => fila.leida);
  const vendido = completo ? filas.reduce((suma, fila) => suma + (fila.vendido ?? 0), 0) : null;
  const comision = completo ? filas.reduce((suma, fila) => suma + (fila.comision ?? 0), 0) : null;
  const envio = completo ? filas.reduce((suma, fila) => suma + (fila.envio ?? 0), 0) : null;
  const publicidadYOtros = completo ? filas.reduce((suma, fila) => suma + (fila.publicidadYOtros ?? 0), 0) : null;
  const costoMercaderia = completo ? filas.reduce((suma, fila) => suma + (fila.costoMercaderia ?? 0), 0) : null;
  const avisos = filas.map((fila) => fila.motivo).filter((motivo): motivo is string => Boolean(motivo));
  if (ventas.some((venta) => venta.sinCargar)) {
    avisos.push("Hay ventas de publicaciones que no están cargadas en Alpodox. Igual suman en la cuenta.");
  }
  const queda = completo && vendido != null && comision != null && envio != null && publicidadYOtros != null && costoMercaderia != null
    ? vendido - comision - envio - publicidadYOtros - costoMercaderia - gastosNegocio
    : null;

  ventas.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.cuenta.localeCompare(b.cuenta, "es"));

  return {
    desde: filtro.desde,
    hasta: filtro.hasta,
    cuenta: filtro.cuenta,
    completo,
    avisos,
    vendido,
    comision,
    envio,
    publicidadYOtros,
    costoMercaderia,
    gastosNegocio,
    queda,
    cuentas: filas,
    ventas: ventas.map((venta) => ({
      id: venta.id,
      fecha: venta.fecha,
      cuenta: venta.cuenta,
      producto: venta.producto,
      productoId: venta.productoId,
      origen: venta.origen,
      vendido: venta.vendido,
      comision: venta.comision,
      envio: venta.envio,
      neto: venta.comision == null || venta.envio == null ? null : venta.vendido - venta.comision - venta.envio,
      sinCargar: venta.sinCargar,
    })),
  };
}
