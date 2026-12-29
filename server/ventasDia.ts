import { PDFDocument } from "pdf-lib";
import { sql } from "./conexion.js";
import { pedirMlArchivo, pedirMlDeCuenta, tokenDeCuenta } from "./mercadolibre.js";
import { recortarPdf } from "./recortarEtiqueta.js";
import { conexionActual, pedirApiEstado, pedirApiPostEstado, permisosFaltantesTienda } from "./tiendanube.js";
import type { CuentaMl } from "./types.js";

export type EstadoEnvio = "Pendiente" | "En camino" | "Entregado";
export type CuentaVentaDia = CuentaMl | "Tienda Nube";

export type VentaDia = {
  id: string;
  fecha: string;
  hora: string;
  cuenta: CuentaVentaDia;
  producto: string;
  productoId: string | null;
  origen: "compra" | "fabricacion" | null;
  imagen: string | null;
  cantidad: number;
  envio: EstadoEnvio | null;
  full: boolean;
  sinCargar: boolean;
  etiqueta: string | null;
  claveEtiqueta: string | null;
};

export type LecturaVentasDia = {
  fecha: string;
  avisos: string[];
  ventas: VentaDia[];
  cantidad: number;
  pendientes: number;
  enCaminoOEntregadas: number;
};

type Cruce = {
  productoId: string;
  nombre: string;
  origen: "compra" | "fabricacion";
  imagen: string | null;
  cuenta: string;
  numero: string;
};

type EtiquetaLista = {
  cuenta: CuentaVentaDia;
  clave: string;
  pdf: Uint8Array;
};

export type FalloEtiqueta = {
  clave: string;
  motivo: string;
};

function hoyArgentina(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
}

function fechaDe(valor: unknown): string {
  const fecha = new Date(String(valor ?? ""));
  if (Number.isNaN(fecha.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(fecha);
}

function diasAtras(fecha: string, dias: number): string {
  const base = new Date(`${fecha}T12:00:00-03:00`);
  base.setUTCDate(base.getUTCDate() - dias);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(base);
}

function horaDe(valor: unknown): string {
  const fecha = new Date(String(valor ?? ""));
  if (Number.isNaN(fecha.getTime())) return "";
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(fecha);
}

function normalizarPublicacion(valor: string): string {
  return valor.trim().replace(/^#/, "").replace(/^mla/i, "");
}

function estadoMl(status: string, substatus: string): EstadoEnvio {
  if (status === "delivered") return "Entregado";
  if (status === "shipped" || status === "not_delivered") return "En camino";
  if (status === "ready_to_ship" && ["dropped_off", "picked_up", "in_hub", "in_packing_list", "waiting_for_withdrawal"].includes(substatus)) {
    return "En camino";
  }
  return "Pendiente";
}

function etiquetaMlLista(status: string, substatus: string): boolean {
  return status === "ready_to_ship" && (substatus === "" || substatus === "ready_to_print" || substatus === "printed");
}

function estadoTienda(status: string): EstadoEnvio {
  const texto = status.trim().toUpperCase();
  if (texto === "DELIVERED" || texto === "ENTREGADO") return "Entregado";
  if (["DISPATCHED", "SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY"].includes(texto)) return "En camino";
  return "Pendiente";
}

async function cruces(): Promise<Cruce[]> {
  const publicaciones = await sql<{ productoId: string; nombre: string; origen: "compra" | "fabricacion"; imagen: string | null; cuenta: string; numero: string | null }[]>`
    SELECT p.id AS "productoId", p.nombre, p.origen, p.imagen,
      pub.cuenta, pub.numero_publicacion AS numero
    FROM publicaciones pub
    JOIN productos p ON p.id = pub.producto_id
    WHERE NOT p.eliminado`;
  const vinculos = await sql<{ productoId: string; nombre: string; origen: "compra" | "fabricacion"; imagen: string | null; productId: string }[]>`
    SELECT p.id AS "productoId", p.nombre, p.origen, p.imagen,
      v.product_id AS "productId"
    FROM tiendanube_vinculo v
    JOIN productos p ON p.id = v.producto_id
    WHERE NOT p.eliminado`;
  return [
    ...publicaciones
      .filter((fila) => fila.numero)
      .map((fila) => ({
        ...fila,
        origen: fila.origen === "fabricacion" ? "fabricacion" as const : "compra" as const,
        imagen: fila.imagen,
        numero: normalizarPublicacion(String(fila.numero)),
      })),
    ...vinculos.map((fila) => ({
      productoId: fila.productoId,
      nombre: fila.nombre,
      origen: fila.origen === "fabricacion" ? "fabricacion" as const : "compra" as const,
      imagen: fila.imagen,
      cuenta: "Tienda Nube",
      numero: String(fila.productId),
    })),
  ];
}

async function pedidosMl(cuenta: CuentaMl, desde: string, hasta: string): Promise<{ pedidos: Record<string, unknown>[]; motivo: string | null }> {
  const sesion = await tokenDeCuenta(cuenta);
  if (!sesion) return { pedidos: [], motivo: `${cuenta} no está conectada.` };
  const pedidos: Record<string, unknown>[] = [];
  let offset = 0;
  for (;;) {
    const ruta = `/orders/search?seller=${encodeURIComponent(sesion.userId)}&order.status=paid`
      + `&order.date_created.from=${encodeURIComponent(`${desde}T00:00:00.000-03:00`)}`
      + `&order.date_created.to=${encodeURIComponent(`${hasta}T23:59:59.999-03:00`)}`
      + `&sort=date_desc&limit=50&offset=${offset}`;
    const lectura = await pedirMlDeCuenta(cuenta, ruta);
    if (!lectura.ok) {
      const motivo = lectura.status === 401 || lectura.status === 403
        ? `${cuenta} no tiene permiso de ventas y envíos. Hay que reconectar la cuenta.`
        : `No se pudieron leer las ventas de ${cuenta}.`;
      return { pedidos: [], motivo };
    }
    const cuerpo = lectura.cuerpo as { results?: Record<string, unknown>[]; paging?: { total?: number } };
    const pagina = Array.isArray(cuerpo.results) ? cuerpo.results : [];
    pedidos.push(...pagina);
    offset += pagina.length;
    const total = Number(cuerpo.paging?.total ?? pedidos.length);
    if (pagina.length === 0 || offset >= total || offset >= 1000) break;
  }
  return { pedidos, motivo: null };
}

async function enviosMl(cuenta: CuentaMl, shipmentIds: string[]): Promise<Map<string, { status: string; substatus: string; full: boolean } | null>> {
  const cache = new Map<string, { status: string; substatus: string; full: boolean } | null>();
  const ids = [...new Set(shipmentIds.filter(Boolean))];
  let indice = 0;
  async function worker() {
    for (;;) {
      const actual = indice;
      indice += 1;
      const shipmentId = ids[actual];
      if (!shipmentId) return;
      cache.set(shipmentId, await envioMl(cuenta, shipmentId));
    }
  }
  await Promise.all(Array.from({ length: Math.min(8, ids.length) }, () => worker()));
  return cache;
}

async function envioMl(cuenta: CuentaMl, shipmentId: string): Promise<{ status: string; substatus: string; full: boolean } | null> {
  const lectura = await pedirMlDeCuenta(cuenta, `/shipments/${encodeURIComponent(shipmentId)}`, { "x-format-new": "true" });
  if (!lectura.ok || !lectura.cuerpo || typeof lectura.cuerpo !== "object") return null;
  const cuerpo = lectura.cuerpo as { status?: unknown; substatus?: unknown; logistic_type?: unknown; logistic?: { type?: unknown } };
  const tipo = String(cuerpo.logistic_type ?? cuerpo.logistic?.type ?? "");
  return {
    status: String(cuerpo.status ?? ""),
    substatus: String(cuerpo.substatus ?? ""),
    full: tipo === "fulfillment",
  };
}

async function pedidosTienda(filtro: { desde?: string; hasta?: string; shippingStatus?: string }): Promise<{ pedidos: Record<string, unknown>[]; motivo: string | null; faltaDespacho: boolean }> {
  const conexion = await conexionActual();
  if (!conexion) return { pedidos: [], motivo: "Tienda Nube no está conectada.", faltaDespacho: true };
  const faltan = permisosFaltantesTienda(conexion.scope);
  if (faltan.includes("lectura de pedidos")) {
    return { pedidos: [], motivo: "Tienda Nube no tiene permiso de lectura de pedidos. Hay que volver a autorizar la tienda.", faltaDespacho: true };
  }
  let faltaDespacho = faltan.includes("lectura de despachos");
  const pedidos: Record<string, unknown>[] = [];
  let pagina = 1;
  for (;;) {
    const agregados = faltaDespacho ? "" : "&aggregates=fulfillment_orders";
    const fechas = filtro.desde && filtro.hasta
      ? `&created_at_min=${encodeURIComponent(`${filtro.desde}T00:00:00-03:00`)}&created_at_max=${encodeURIComponent(`${filtro.hasta}T23:59:59-03:00`)}`
      : "";
    const envio = filtro.shippingStatus ? `&shipping_status=${encodeURIComponent(filtro.shippingStatus)}` : "";
    const ruta = `/orders?payment_status=paid${fechas}${envio}&per_page=50&page=${pagina}${agregados}`;
    let lectura = await pedirApiEstado(conexion.storeId, conexion.accessToken, ruta);
    if (!lectura.ok && !faltaDespacho && (lectura.status === 401 || lectura.status === 403)) {
      faltaDespacho = true;
      lectura = await pedirApiEstado(conexion.storeId, conexion.accessToken, ruta.replace("&aggregates=fulfillment_orders", ""));
    }
    if (!lectura.ok && lectura.status === 404) break;
    if (!lectura.ok && filtro.shippingStatus && lectura.status === 400) {
      return { pedidos: [], motivo: "No se pudieron leer los pedidos pendientes de Tienda Nube.", faltaDespacho };
    }
    if (!lectura.ok) {
      return { pedidos: [], motivo: "No se pudieron leer los pedidos de Tienda Nube.", faltaDespacho: true };
    }
    const cuerpo = Array.isArray(lectura.cuerpo) ? lectura.cuerpo as Record<string, unknown>[] : [];
    pedidos.push(...cuerpo);
    if (cuerpo.length < 50) break;
    pagina += 1;
    if (pagina > 20) break;
  }
  return {
    pedidos,
    faltaDespacho,
    motivo: faltaDespacho ? "Tienda Nube no tiene permiso de lectura de despachos. El envío y la etiqueta de la tienda no se pueden leer." : null,
  };
}

function despachosDe(pedido: Record<string, unknown>): Record<string, unknown>[] {
  const lista = pedido.fulfillments ?? pedido.fulfillment_orders;
  return Array.isArray(lista) ? lista as Record<string, unknown>[] : [];
}

const DIAS_PENDIENTES = 90;

async function pedidosMlDelDiaYPendientes(cuenta: CuentaMl, fecha: string): Promise<{ pedidos: Record<string, unknown>[]; motivo: string | null }> {
  const hoy = await pedidosMl(cuenta, fecha, fecha);
  if (hoy.motivo) return hoy;
  const anteriores = await pedidosMl(cuenta, diasAtras(fecha, DIAS_PENDIENTES), diasAtras(fecha, 1));
  const vistos = new Set(hoy.pedidos.map((pedido) => String(pedido.id ?? "")));
  return {
    pedidos: [...hoy.pedidos, ...anteriores.pedidos.filter((pedido) => !vistos.has(String(pedido.id ?? "")))],
    motivo: anteriores.motivo,
  };
}

async function pedidosTiendaDelDiaYPendientes(fecha: string): Promise<{ pedidos: Record<string, unknown>[]; motivo: string | null; faltaDespacho: boolean }> {
  const hoy = await pedidosTienda({ desde: fecha, hasta: fecha });
  if (hoy.motivo && hoy.pedidos.length === 0 && hoy.faltaDespacho) return hoy;
  const unfulfilled = await pedidosTienda({ shippingStatus: "unfulfilled" });
  const unpacked = await pedidosTienda({ shippingStatus: "unpacked" });
  const filtroFallo = Boolean(unfulfilled.motivo || unpacked.motivo);
  const recientes = filtroFallo
    ? await pedidosTienda({ desde: diasAtras(fecha, DIAS_PENDIENTES), hasta: diasAtras(fecha, 1) })
    : { pedidos: [] as Record<string, unknown>[], motivo: null, faltaDespacho: false };
  const vistos = new Set(hoy.pedidos.map((pedido) => String(pedido.id ?? "")));
  const pendientes = [...unfulfilled.pedidos, ...unpacked.pedidos, ...recientes.pedidos].filter((pedido) => {
    const id = String(pedido.id ?? "");
    if (!id || vistos.has(id)) return false;
    vistos.add(id);
    return true;
  });
  return {
    pedidos: [...hoy.pedidos, ...pendientes],
    faltaDespacho: hoy.faltaDespacho || unfulfilled.faltaDespacho || unpacked.faltaDespacho || recientes.faltaDespacho,
    motivo: hoy.motivo || (filtroFallo ? recientes.motivo : null),
  };
}

export async function leerVentasDia(): Promise<LecturaVentasDia> {
  const fecha = hoyArgentina();
  const crucesDia = await cruces();
  const avisos: string[] = [];
  const ventas: VentaDia[] = [];

  for (const cuenta of ["Alpodox", "ALP"] as CuentaMl[]) {
    const lectura = await pedidosMlDelDiaYPendientes(cuenta, fecha);
    if (lectura.motivo) avisos.push(lectura.motivo);
    if (lectura.pedidos.length === 0) continue;
    const cache = await enviosMl(cuenta, lectura.pedidos.map((pedido) => {
      const shipping = pedido.shipping as { id?: unknown } | undefined;
      return shipping?.id == null ? "" : String(shipping.id);
    }));
    for (const pedido of lectura.pedidos) {
      const shipping = pedido.shipping as { id?: unknown } | undefined;
      const shipmentId = shipping?.id == null ? "" : String(shipping.id);
      const envio = shipmentId ? cache.get(shipmentId) : null;
      if (shipmentId && !envio) avisos.push(`${cuenta} no pudo leer el envío de una venta.`);
      const fechaVenta = fechaDe(pedido.date_created ?? pedido.date_closed);
      const estado = envio ? estadoMl(envio.status, envio.substatus) : null;
      if (fechaVenta && fechaVenta !== fecha && estado !== "Pendiente") continue;
      const items = Array.isArray(pedido.order_items) ? pedido.order_items as Record<string, unknown>[] : [];
      for (const item of items) {
        const publicacion = item.item as { id?: unknown; title?: unknown } | undefined;
        const numero = normalizarPublicacion(String(publicacion?.id ?? ""));
        const cruce = crucesDia.find((fila) => fila.cuenta === cuenta && fila.numero === numero);
        const full = Boolean(envio?.full);
        ventas.push({
          id: `${cuenta}-${pedido.id}-${numero || ventas.length}`,
          fecha: fechaVenta,
          hora: horaDe(pedido.date_created ?? pedido.date_closed),
          cuenta,
          producto: cruce?.nombre || String(publicacion?.title ?? "Publicación sin cargar"),
          productoId: cruce?.productoId ?? null,
          origen: cruce?.origen ?? null,
          imagen: cruce?.imagen ?? null,
          cantidad: Number(item.quantity) || 1,
          envio: estado,
          full,
          sinCargar: !cruce,
          etiqueta: full
            ? "Full: Mercado Libre despacha y no hay etiqueta para imprimir."
            : estado === "Pendiente" && envio && !etiquetaMlLista(envio.status, envio.substatus)
              ? "La etiqueta todavía no está lista."
              : null,
          claveEtiqueta: shipmentId || null,
        });
      }
    }
  }

  const tienda = await pedidosTiendaDelDiaYPendientes(fecha);
  if (tienda.motivo) avisos.push(tienda.motivo);
  const apiEtiquetas = !tienda.faltaDespacho && tienda.pedidos.length > 0 ? await tieneApiEtiquetasTienda() : false;
  if (!tienda.faltaDespacho && tienda.pedidos.length > 0 && !apiEtiquetas) {
    avisos.push("Esta tienda no tiene la API de etiquetas. La etiqueta de Tienda Nube se baja desde la tienda.");
  }
  for (const pedido of tienda.pedidos) {
    const despachos = despachosDe(pedido);
    const estadoTexto = String(despachos[0]?.status ?? pedido.shipping_status ?? "");
    const estado = tienda.faltaDespacho && !pedido.shipping_status ? null : estadoTienda(estadoTexto || "UNPACKED");
    const fechaVenta = fechaDe(pedido.created_at);
    if (fechaVenta && fechaVenta !== fecha && estado !== "Pendiente") continue;
    const productos = Array.isArray(pedido.products) ? pedido.products as Record<string, unknown>[] : [];
    const lineas = productos.length > 0 ? productos : [{ name: "Pedido", quantity: 1 }];
    for (const linea of lineas) {
      const productId = String(linea.product_id ?? "");
      const cruce = crucesDia.find((fila) => fila.cuenta === "Tienda Nube" && fila.numero === productId);
      ventas.push({
        id: `TN-${pedido.id}-${productId || ventas.length}-${linea.variant_id ?? "x"}`,
        fecha: fechaVenta,
        hora: horaDe(pedido.created_at),
        cuenta: "Tienda Nube",
        producto: cruce?.nombre || String(linea.name ?? "Producto sin cargar"),
        productoId: cruce?.productoId ?? null,
        origen: cruce?.origen ?? null,
        imagen: cruce?.imagen ?? null,
        cantidad: Number(linea.quantity) || 1,
        envio: estado,
        full: false,
        sinCargar: !cruce,
        etiqueta: tienda.faltaDespacho
          ? "Falta el permiso de lectura de despachos."
          : !apiEtiquetas
            ? "La etiqueta se baja desde Tienda Nube."
            : null,
        claveEtiqueta: pedido.id == null ? null : String(pedido.id),
      });
    }
  }

  ventas.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.hora.localeCompare(a.hora) || a.cuenta.localeCompare(b.cuenta, "es"));
  const unicos = [...new Set(avisos)];
  return {
    fecha,
    avisos: unicos,
    ventas,
    cantidad: ventas.length,
    pendientes: ventas.filter((venta) => venta.envio === "Pendiente").length,
    enCaminoOEntregadas: ventas.filter((venta) => venta.envio === "En camino" || venta.envio === "Entregado").length,
  };
}

async function etiquetaMl(cuenta: CuentaMl, shipmentId: string): Promise<Uint8Array> {
  const lectura = await pedirMlArchivo(
    cuenta,
    `/shipment_labels?shipment_ids=${encodeURIComponent(shipmentId)}&response_type=pdf`,
  );
  if (!lectura.ok || !lectura.bytes) throw new Error(lectura.detalle || "No se pudo bajar la etiqueta.");
  return recortarPdf(lectura.bytes);
}

async function tieneApiEtiquetasTienda(): Promise<boolean> {
  const conexion = await conexionActual();
  if (!conexion) return false;
  const tienda = await pedirApiEstado(conexion.storeId, conexion.accessToken, "/store");
  const features = tienda.ok && tienda.cuerpo && typeof tienda.cuerpo === "object"
    ? (tienda.cuerpo as { features?: unknown }).features
    : null;
  return Array.isArray(features) && features.map(String).includes("fulfillment_order_label_api");
}

async function despachosDelPedido(pedido: Record<string, unknown>): Promise<Record<string, unknown>[]> {
  const actuales = despachosDe(pedido);
  if (actuales.some((item) => Array.isArray(item.labels))) return actuales;
  const conexion = await conexionActual();
  if (!conexion || pedido.id == null) return actuales;
  const lectura = await pedirApiEstado(
    conexion.storeId,
    conexion.accessToken,
    `/orders/${encodeURIComponent(String(pedido.id))}/fulfillment-orders`,
  );
  return lectura.ok && Array.isArray(lectura.cuerpo) ? lectura.cuerpo as Record<string, unknown>[] : actuales;
}

async function etiquetasTienda(fecha: string): Promise<{ listas: EtiquetaLista[]; avisos: string[]; fallos: FalloEtiqueta[] }> {
  const conexion = await conexionActual();
  if (!conexion) return { listas: [], avisos: ["Tienda Nube no está conectada."], fallos: [] };
  if (permisosFaltantesTienda(conexion.scope).includes("lectura de despachos")) {
    return { listas: [], avisos: ["Tienda Nube no tiene permiso de lectura de despachos. La etiqueta se baja desde Tienda Nube."], fallos: [] };
  }

  const lectura = await pedidosTiendaDelDiaYPendientes(hoyArgentina());
  if (lectura.pedidos.length === 0) return { listas: [], avisos: lectura.motivo ? [lectura.motivo] : [], fallos: [] };
  if (!(await tieneApiEtiquetasTienda())) {
    return { listas: [], avisos: ["Esta tienda no tiene la API de etiquetas. La etiqueta de Tienda Nube se baja desde la tienda."], fallos: [] };
  }
  const listas: EtiquetaLista[] = [];
  const avisos: string[] = [];
  const fallos: FalloEtiqueta[] = [];
  for (const pedido of lectura.pedidos) {
    const clave = String(pedido.id ?? "");
    for (const despacho of await despachosDelPedido(pedido)) {
      const estado = estadoTienda(String(despacho.status ?? ""));
      if (estado !== "Pendiente") continue;
      const fulfillmentId = String(despacho.id ?? "");
      const labels = Array.isArray(despacho.labels) ? despacho.labels as Record<string, unknown>[] : [];
      const label = labels.find((item) => ["READY_TO_USE", "DOWNLOADED"].includes(String(item.status ?? "")));
      if (!fulfillmentId || !label?.id) {
        const motivo = "La etiqueta todavía no está lista.";
        avisos.push(motivo);
        if (clave) fallos.push({ clave, motivo });
        continue;
      }
      const bajada = await pedirApiPostEstado(
        conexion.storeId,
        conexion.accessToken,
        `/fulfillment-orders/${encodeURIComponent(fulfillmentId)}/labels/${encodeURIComponent(String(label.id))}/download?format=PDF`,
      );
      const documentos = Array.isArray(bajada.cuerpo) ? bajada.cuerpo as { url?: unknown; type?: unknown }[] : [];
      const url = String(documentos.find((item) => String(item.type ?? "LABEL") === "LABEL")?.url ?? documentos[0]?.url ?? "");
      if (!bajada.ok || !url) {
        const motivo = "No se pudo bajar la etiqueta.";
        avisos.push(motivo);
        if (clave) fallos.push({ clave, motivo });
        continue;
      }
      const archivo = await fetch(url);
      if (!archivo.ok) {
        const motivo = "No se pudo bajar la etiqueta.";
        avisos.push(motivo);
        if (clave) fallos.push({ clave, motivo });
        continue;
      }
      listas.push({ cuenta: "Tienda Nube", clave, pdf: new Uint8Array(await archivo.arrayBuffer()) });
    }
  }
  return { listas, avisos, fallos };
}

async function unirPdfs(partes: Uint8Array[]): Promise<Uint8Array> {
  const salida = await PDFDocument.create();
  for (const parte of partes) {
    const pdf = await PDFDocument.load(parte);
    const paginas = await salida.copyPages(pdf, pdf.getPageIndices());
    for (const pagina of paginas) salida.addPage(pagina);
  }
  return salida.save();
}

export async function etiquetasDelDia(): Promise<{ fecha: string; pdf: Uint8Array; avisos: string[]; fallos: FalloEtiqueta[]; cantidad: number }> {
  const fecha = hoyArgentina();
  const partes: Uint8Array[] = [];
  const avisos: string[] = [];
  const fallos: FalloEtiqueta[] = [];

  for (const cuenta of ["Alpodox", "ALP"] as CuentaMl[]) {
    const lectura = await pedidosMlDelDiaYPendientes(cuenta, fecha);
    if (lectura.motivo) avisos.push(lectura.motivo);
    if (lectura.pedidos.length === 0) continue;
    const vistos = new Set<string>();
    const cache = await enviosMl(cuenta, lectura.pedidos.map((pedido) => {
      const shipping = pedido.shipping as { id?: unknown } | undefined;
      return shipping?.id == null ? "" : String(shipping.id);
    }));
    for (const pedido of lectura.pedidos) {
      const shipping = pedido.shipping as { id?: unknown } | undefined;
      const shipmentId = shipping?.id == null ? "" : String(shipping.id);
      if (!shipmentId || vistos.has(shipmentId)) continue;
      vistos.add(shipmentId);
      const envio = cache.get(shipmentId) ?? null;
      if (!envio) {
        const motivo = `${cuenta} no pudo leer el envío de una venta.`;
        avisos.push(motivo);
        fallos.push({ clave: shipmentId, motivo });
        continue;
      }
      if (envio.full) continue;
      if (!etiquetaMlLista(envio.status, envio.substatus)) continue;
      try {
        partes.push(await etiquetaMl(cuenta, shipmentId));
      } catch (error) {
        const motivo = error instanceof Error ? error.message : "No se pudo bajar una etiqueta.";
        avisos.push(`${cuenta}: ${motivo}`);
        fallos.push({ clave: shipmentId, motivo });
      }
    }
  }

  const tienda = await etiquetasTienda(fecha);
  avisos.push(...tienda.avisos);
  fallos.push(...tienda.fallos);
  partes.push(...tienda.listas.map((item) => item.pdf));

  if (partes.length === 0) {
    const error = new Error(avisos.length > 0 ? avisos.join(" ") : "No hay etiquetas listas para imprimir.") as Error & { fallos?: FalloEtiqueta[] };
    error.fallos = fallos;
    throw error;
  }
  return { fecha, pdf: await unirPdfs(partes), avisos: [...new Set(avisos)], fallos, cantidad: partes.length };
}
