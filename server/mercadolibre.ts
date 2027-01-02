import crypto from "node:crypto";
import { sql } from "./conexion.js";
import { urlHttps } from "./seguridad.js";
import type { CuentaMl } from "./types.js";

const APP_ID_POR_DEFECTO = "8670331430831937";
const REDIRECT_POR_DEFECTO = "https://alpodox.vercel.app/api/mercadolibre/callback";
const AUTH_URL = "https://auth.mercadolibre.com.ar/authorization";
const TOKEN_URL = "https://api.mercadolibre.com/oauth/token";
const API = "https://api.mercadolibre.com";
const CUENTAS: CuentaMl[] = ["Alpodox", "ALP"];

export const PERMISOS_LECTURA_ML = ["Ventas y envíos", "Facturación", "Publicidad"] as const;

export type EstadoCuentaMl = {
  cuenta: CuentaMl;
  conectada: boolean;
  nickname: string | null;
  userId: string | null;
  conectadoEn: string | null;
  reconectar: boolean;
  permisosFaltantes: string[];
};

export type LecturaMercadolibre = {
  operativa: boolean;
  motivo: string | null;
  cuentas: EstadoCuentaMl[];
};

export type PublicacionLeidaMl = {
  id: string;
  titulo: string;
  estado: string;
  logistica: string;
  full: boolean;
  stock: number | null;
  stockFull: number | null;
  permalink: string | null;
  enAlpodox: boolean;
  productoId: string | null;
  productoNombre: string | null;
  packAlpodox: number | null;
};

export type LecturaPublicacionesMl = {
  cuenta: CuentaMl;
  nickname: string | null;
  publicaciones: PublicacionLeidaMl[];
};

type ConexionMl = {
  cuenta: CuentaMl;
  userId: string;
  nickname: string;
  accessToken: string;
  refreshToken: string;
  tokenVenceEn: Date;
  scope: string;
  conectadoEn: Date;
};

function variable(nombre: string): string {
  const valor = process.env[nombre]?.trim();
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}.`);
  return valor;
}

function appId(): string {
  return process.env.MERCADOLIBRE_APP_ID?.trim() || APP_ID_POR_DEFECTO;
}

function secretoApp(): string | null {
  return process.env.MERCADOLIBRE_CLIENT_SECRET?.trim() || null;
}

function redirectUri(): string {
  return process.env.MERCADOLIBRE_REDIRECT_URI?.trim() || REDIRECT_POR_DEFECTO;
}

function usaPkce(): boolean {
  return process.env.MERCADOLIBRE_PKCE?.trim() !== "0";
}

export function appOperativa(): { operativa: boolean; motivo: string | null } {
  if (!secretoApp()) {
    return {
      operativa: false,
      motivo: "La aplicación de Mercado Libre todavía no está operativa. Cuando la autoricen, hay que cargar el secreto en el servidor.",
    };
  }
  return { operativa: true, motivo: null };
}

export function esCuentaMl(valor: string): valor is CuentaMl {
  return valor === "Alpodox" || valor === "ALP";
}

function textoFecha(valor: Date | string): string {
  return valor instanceof Date ? valor.toISOString() : String(valor);
}

function comoFecha(valor: Date | string): Date {
  return valor instanceof Date ? valor : new Date(valor);
}

function base64Url(buffer: Buffer): string {
  return buffer.toString("base64url");
}

function nuevoPkce(): { verifier: string; challenge: string } {
  const verifier = base64Url(crypto.randomBytes(32));
  const challenge = base64Url(crypto.createHash("sha256").update(verifier).digest());
  return { verifier, challenge };
}

async function pedirMl(token: string, ruta: string, encabezados: Record<string, string> = {}): Promise<unknown> {
  const lectura = await pedirMlEstado(token, ruta, encabezados);
  if (!lectura.ok) {
    throw new Error(`Mercado Libre respondió ${lectura.status} al leer ${ruta}.`);
  }
  return lectura.cuerpo;
}

export async function pedirMlEstado(
  token: string,
  ruta: string,
  encabezados: Record<string, string> = {},
): Promise<{ ok: boolean; status: number; cuerpo: unknown }> {
  const respuesta = await fetch(`${API}${ruta}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...encabezados },
  });
  const cuerpo = await respuesta.json().catch(() => null);
  return { ok: respuesta.ok, status: respuesta.status, cuerpo };
}

export async function pedirMlArchivo(
  cuenta: CuentaMl,
  ruta: string,
): Promise<{ ok: boolean; status: number; bytes: Buffer | null; detalle: string | null }> {
  const sesion = await tokenDeCuenta(cuenta);
  if (!sesion) return { ok: false, status: 0, bytes: null, detalle: `${cuenta} no está conectada.` };
  const respuesta = await fetch(`${API}${ruta}`, {
    headers: { Authorization: `Bearer ${sesion.token}`, Accept: "application/pdf" },
  });
  const bytes = Buffer.from(await respuesta.arrayBuffer());
  if (!respuesta.ok) {
    let detalle = `Mercado Libre respondió ${respuesta.status}.`;
    try {
      const json = JSON.parse(bytes.toString("utf8")) as { message?: unknown; failed_shipments?: { message?: unknown }[] };
      const fallo = json.failed_shipments?.[0]?.message;
      detalle = String(fallo || json.message || detalle);
    } catch {
      const texto = bytes.toString("utf8").trim();
      if (texto) detalle = texto.slice(0, 240);
    }
    return { ok: false, status: respuesta.status, bytes: null, detalle };
  }
  return { ok: true, status: respuesta.status, bytes, detalle: null };
}

export async function pedirMlDeCuenta(
  cuenta: CuentaMl,
  ruta: string,
  encabezados: Record<string, string> = {},
): Promise<{ ok: boolean; status: number; cuerpo: unknown }> {
  const sesion = await tokenDeCuenta(cuenta);
  if (!sesion) return { ok: false, status: 0, cuerpo: null };
  return pedirMlEstado(sesion.token, ruta, encabezados);
}

async function faltaPermiso(token: string, ruta: string): Promise<boolean> {
  const lectura = await pedirMlEstado(token, ruta);
  return lectura.status === 401 || lectura.status === 403;
}

async function permisosFaltantesDeCuenta(cuenta: CuentaMl, userId: string): Promise<string[]> {
  try {
    const sesion = await tokenDeCuenta(cuenta);
    if (!sesion) return [...PERMISOS_LECTURA_ML];
    const faltan: string[] = [];
    if (await faltaPermiso(sesion.token, `/orders/search?seller=${encodeURIComponent(userId)}&order.status=paid&limit=1`)) {
      faltan.push("Ventas y envíos");
    }
    if (await faltaPermiso(sesion.token, "/billing/integration/monthly/periods?group=ML&document_type=BILL&limit=1")) {
      faltan.push("Facturación");
    }
    if (await faltaPermiso(sesion.token, "/advertising/advertisers?product_id=PADS")) {
      faltan.push("Publicidad");
    }
    return faltan;
  } catch {
    return [...PERMISOS_LECTURA_ML];
  }
}

async function filasConexion(): Promise<ConexionMl[]> {
  const filas = await sql<ConexionMl[]>`
    SELECT cuenta, user_id, nickname, access_token, refresh_token, token_vence_en, scope, conectado_en
    FROM mercadolibre_conexion`;
  return filas;
}

const cacheConexion = new Map<CuentaMl, ConexionMl>();
const lecturaConexion = new Map<CuentaMl, Promise<ConexionMl | null>>();

function tokenSigueVigente(conexion: ConexionMl): boolean {
  return comoFecha(conexion.tokenVenceEn).getTime() > Date.now() + 60_000;
}

function recordarConexion(conexion: ConexionMl): void {
  cacheConexion.set(conexion.cuenta, conexion);
}

async function guardarConexion(cuenta: CuentaMl, datos: {
  userId: string;
  nickname: string;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  scope: string;
}): Promise<void> {
  const vence = new Date(Date.now() + Math.max(60, datos.expiresIn - 120) * 1000);
  await sql`
    INSERT INTO mercadolibre_conexion (
      cuenta, user_id, nickname, access_token, refresh_token, token_vence_en, scope, conectado_en
    ) VALUES (
      ${cuenta}, ${datos.userId}, ${datos.nickname}, ${datos.accessToken}, ${datos.refreshToken},
      ${vence.toISOString()}, ${datos.scope}, now()
    )
    ON CONFLICT (cuenta) DO UPDATE SET
      user_id = EXCLUDED.user_id,
      nickname = EXCLUDED.nickname,
      access_token = EXCLUDED.access_token,
      refresh_token = EXCLUDED.refresh_token,
      token_vence_en = EXCLUDED.token_vence_en,
      scope = EXCLUDED.scope,
      conectado_en = now()`;
  recordarConexion({
    cuenta,
    userId: datos.userId,
    nickname: datos.nickname,
    accessToken: datos.accessToken,
    refreshToken: datos.refreshToken,
    tokenVenceEn: vence,
    scope: datos.scope,
    conectadoEn: new Date(),
  });
}

async function renovarSiHaceFalta(conexion: ConexionMl): Promise<ConexionMl> {
  if (tokenSigueVigente(conexion)) return conexion;
  const secreto = secretoApp();
  if (!secreto) throw new Error("Falta el secreto de la aplicación de Mercado Libre.");
  const cuerpo = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: appId(),
    client_secret: secreto,
    refresh_token: conexion.refreshToken,
  });
  const respuesta = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: cuerpo,
  });
  const json = await respuesta.json() as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error?: string;
    error_description?: string;
  };
  if (!respuesta.ok || !json.access_token || !json.refresh_token) {
    throw new Error(json.error_description || json.error || "Hay que volver a conectar esta cuenta de Mercado Libre.");
  }
  await guardarConexion(conexion.cuenta, {
    userId: conexion.userId,
    nickname: conexion.nickname,
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresIn: Number(json.expires_in ?? 21600),
    scope: String(json.scope ?? conexion.scope),
  });
  return {
    ...conexion,
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    tokenVenceEn: new Date(Date.now() + Math.max(60, Number(json.expires_in ?? 21600) - 120) * 1000),
    scope: String(json.scope ?? conexion.scope),
  };
}

async function leerYRecordarConexion(cuenta: CuentaMl): Promise<ConexionMl | null> {
  const [fila] = await sql<ConexionMl[]>`
    SELECT cuenta, user_id, nickname, access_token, refresh_token, token_vence_en, scope, conectado_en
    FROM mercadolibre_conexion
    WHERE cuenta = ${cuenta}`;
  if (!fila) {
    cacheConexion.delete(cuenta);
    return null;
  }
  try {
    const vigente = await renovarSiHaceFalta(fila);
    recordarConexion(vigente);
    return vigente;
  } catch {
    return fila;
  }
}

export async function conexionDeCuenta(cuenta: CuentaMl): Promise<ConexionMl | null> {
  const cached = cacheConexion.get(cuenta);
  if (cached && tokenSigueVigente(cached)) return cached;
  const enCurso = lecturaConexion.get(cuenta);
  if (enCurso) return enCurso;
  const lectura = Promise.resolve()
    .then(() => leerYRecordarConexion(cuenta))
    .finally(() => {
      lecturaConexion.delete(cuenta);
    });
  lecturaConexion.set(cuenta, lectura);
  return lectura;
}

export async function conexionPorUserId(userId: string): Promise<ConexionMl | null> {
  const [fila] = await sql<ConexionMl[]>`
    SELECT cuenta, user_id, nickname, access_token, refresh_token, token_vence_en, scope, conectado_en
    FROM mercadolibre_conexion
    WHERE user_id = ${userId}`;
  if (!fila) return null;
  return conexionDeCuenta(fila.cuenta);
}

export async function tokenDeCuenta(cuenta: CuentaMl): Promise<{ token: string; userId: string } | null> {
  const conexion = await conexionDeCuenta(cuenta);
  if (!conexion) return null;
  const vigente = await renovarSiHaceFalta(conexion);
  return { token: vigente.accessToken, userId: vigente.userId };
}

export async function leerEstado(): Promise<LecturaMercadolibre> {
  const estadoApp = appOperativa();
  let filas: ConexionMl[] = [];
  try {
    filas = await filasConexion();
  } catch {
    filas = [];
  }
  const porCuenta = new Map(filas.map((fila) => [fila.cuenta, fila]));
  const cuentas: EstadoCuentaMl[] = [];
  for (const cuenta of CUENTAS) {
    const fila = porCuenta.get(cuenta);
    const vencida = fila ? comoFecha(fila.tokenVenceEn).getTime() <= Date.now() : false;
    const permisosFaltantes = fila
      ? await permisosFaltantesDeCuenta(cuenta, fila.userId)
      : [...PERMISOS_LECTURA_ML];
    cuentas.push({
      cuenta,
      conectada: Boolean(fila),
      nickname: fila?.nickname || null,
      userId: fila?.userId || null,
      conectadoEn: fila ? textoFecha(fila.conectadoEn) : null,
      reconectar: Boolean(fila && (vencida || permisosFaltantes.length > 0)),
      permisosFaltantes,
    });
  }
  return {
    operativa: estadoApp.operativa,
    motivo: estadoApp.motivo,
    cuentas,
  };
}

export async function urlAutorizacion(cuenta: CuentaMl): Promise<string> {
  const estado = appOperativa();
  if (!estado.operativa) throw new Error(estado.motivo ?? "La aplicación de Mercado Libre todavía no está operativa.");
  await sql`DELETE FROM mercadolibre_oauth WHERE creado_en < now() - interval '30 minutes'`;
  const state = base64Url(crypto.randomBytes(24));
  const pkce = nuevoPkce();
  await sql`
    INSERT INTO mercadolibre_oauth (state, cuenta, code_verifier)
    VALUES (${state}, ${cuenta}, ${pkce.verifier})`;
  const url = new URL(AUTH_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", appId());
  url.searchParams.set("redirect_uri", redirectUri());
  url.searchParams.set("state", state);
  if (usaPkce()) {
    url.searchParams.set("code_challenge", pkce.challenge);
    url.searchParams.set("code_challenge_method", "S256");
  }
  return url.toString();
}

export async function canjearCodigo(code: string, state: string): Promise<CuentaMl> {
  const secreto = secretoApp();
  if (!secreto) throw new Error("Falta el secreto de la aplicación de Mercado Libre.");
  const [intento] = await sql<{ cuenta: CuentaMl; codeVerifier: string }[]>`
    SELECT cuenta, code_verifier FROM mercadolibre_oauth WHERE state = ${state}`;
  if (!intento) throw new Error("La autorización venció o no empezó en Alpodox. Volvé a conectar la cuenta.");
  await sql`DELETE FROM mercadolibre_oauth WHERE state = ${state}`;

  const cuerpo = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: appId(),
    client_secret: secreto,
    code,
    redirect_uri: redirectUri(),
  });
  if (usaPkce()) cuerpo.set("code_verifier", intento.codeVerifier);

  const respuesta = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: cuerpo,
  });
  const json = await respuesta.json() as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    user_id?: number | string;
    error?: string;
    error_description?: string;
  };
  if (!respuesta.ok || !json.access_token || !json.refresh_token || json.user_id == null) {
    throw new Error(json.error_description || json.error || "Mercado Libre no entregó el permiso de la cuenta.");
  }

  const yo = await pedirMl(json.access_token, "/users/me") as { id?: number | string; nickname?: string };
  const userId = String(yo.id ?? json.user_id);
  const [ocupada] = await sql<{ cuenta: CuentaMl }[]>`
    SELECT cuenta FROM mercadolibre_conexion WHERE user_id = ${userId} AND cuenta <> ${intento.cuenta}`;
  if (ocupada) {
    throw new Error(`Esa cuenta de Mercado Libre ya está conectada como ${ocupada.cuenta}.`);
  }
  await guardarConexion(intento.cuenta, {
    userId,
    nickname: String(yo.nickname ?? ""),
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresIn: Number(json.expires_in ?? 21600),
    scope: String(json.scope ?? ""),
  });
  return intento.cuenta;
}

export async function registrarAviso(aviso: { topic?: unknown; resource?: unknown; user_id?: unknown }): Promise<void> {
  const id = crypto.randomUUID();
  await sql`
    INSERT INTO mercadolibre_aviso (id, topic, resource, user_id)
    VALUES (
      ${id},
      ${String(aviso.topic ?? "")},
      ${String(aviso.resource ?? "")},
      ${String(aviso.user_id ?? "")}
    )`;
}

function normalizarIdPublicacion(valor: string): string {
  return valor.trim().replace(/^#/, "").replace(/^mla/i, "");
}

async function idsDeCuenta(userId: string, token: string): Promise<string[]> {
  const ids: string[] = [];
  const primera = await pedirMl(token, `/users/${userId}/items/search?limit=50&offset=0`) as {
    results?: string[];
    paging?: { total?: number };
  };
  const total = Number(primera.paging?.total ?? 0);
  if (total > 1000) {
    let scroll = "";
    for (;;) {
      const ruta = scroll
        ? `/users/${userId}/items/search?search_type=scan&scroll_id=${encodeURIComponent(scroll)}`
        : `/users/${userId}/items/search?search_type=scan`;
      const pagina = await pedirMl(token, ruta) as { results?: string[]; scroll_id?: string };
      const lote = pagina.results ?? [];
      ids.push(...lote);
      if (!pagina.scroll_id || lote.length === 0) break;
      scroll = pagina.scroll_id;
    }
    return ids;
  }
  ids.push(...(primera.results ?? []));
  let offset = 50;
  while (offset < total) {
    const pagina = await pedirMl(token, `/users/${userId}/items/search?limit=50&offset=${offset}`) as { results?: string[] };
    ids.push(...(pagina.results ?? []));
    offset += 50;
  }
  return ids;
}

type ItemMl = {
  id?: string;
  title?: string;
  status?: string;
  price?: number;
  available_quantity?: number;
  sold_quantity?: number;
  inventory_id?: string;
  permalink?: string;
  category_id?: string;
  listing_type_id?: string;
  currency_id?: string;
  condition?: string;
  tags?: string[];
  shipping?: {
    logistic_type?: string;
    mode?: string;
    free_shipping?: boolean;
    dimensions?: string | null;
  };
  pictures?: { secure_url?: string; url?: string }[];
  attributes?: { id?: string; value_name?: string | null }[];
  seller_custom_field?: string | null;
  date_created?: string;
  variations?: { available_quantity?: number; sold_quantity?: number; inventory_id?: string; price?: number }[];
};

export type AvisoMl = {
  titulo: string | null;
  precio: number | null;
  stock: number | null;
  vendidos: number | null;
  recibido: number | null;
  permalink: string | null;
  estado: string | null;
};

export type AvisoRelevamientoMl = {
  titulo: string | null;
  estado: string | null;
  vendidos: number | null;
  permalink: string | null;
  fechaPublicacion: string | null;
};

export type FichaAvisoMl = {
  id: string;
  titulo: string | null;
  precio: number | null;
  stock: number | null;
  estado: string | null;
  descripcion: string;
  imagenes: string[];
  marca: string | null;
  sku: string | null;
  pesoKg: string | null;
  altoCm: string | null;
  anchoCm: string | null;
  profundidadCm: string | null;
};

function stockDeItem(item: ItemMl): number | null {
  const variaciones = Array.isArray(item.variations) ? item.variations : [];
  const stockVariaciones = variaciones
    .map((variacion) => variacion.available_quantity)
    .filter((valor): valor is number => typeof valor === "number");
  if (typeof item.available_quantity === "number") return item.available_quantity;
  if (stockVariaciones.length > 0) return stockVariaciones.reduce((suma, valor) => suma + valor, 0);
  return null;
}

function vendidosDeItem(item: ItemMl): number | null {
  if (typeof item.sold_quantity === "number") return item.sold_quantity;
  const variaciones = Array.isArray(item.variations) ? item.variations : [];
  const vendidos = variaciones
    .map((variacion) => variacion.sold_quantity)
    .filter((valor): valor is number => typeof valor === "number");
  if (vendidos.length > 0) return vendidos.reduce((suma, valor) => suma + valor, 0);
  return null;
}

export async function leerStocksCuenta(cuenta: CuentaMl): Promise<Map<string, number | null> | null> {
  const lectura = await leerStockYVendidosCuenta(cuenta);
  if (!lectura) return null;
  const stocks = new Map<string, number | null>();
  for (const [id, fila] of lectura) stocks.set(id, fila.stock);
  return stocks;
}

export async function leerStockYVendidosCuenta(
  cuenta: CuentaMl,
): Promise<Map<string, { stock: number | null; vendidos: number | null; estado: string | null; titulo: string | null }> | null> {
  const conexion = await conexionDeCuenta(cuenta);
  if (!conexion) return null;
  try {
    const vigente = await renovarSiHaceFalta(conexion);
    const ids = await idsDeCuenta(vigente.userId, vigente.accessToken);
    const items = await itemsPorIds(vigente.accessToken, ids);
    const leidos = new Map<string, { stock: number | null; vendidos: number | null; estado: string | null; titulo: string | null }>();
    const guardar = (item: ItemMl) => {
      const id = normalizarIdPublicacion(String(item.id ?? ""));
      if (!id) return;
      const estado = typeof item.status === "string" && item.status.trim() ? item.status.trim() : null;
      const titulo = typeof item.title === "string" && item.title.trim() ? item.title.trim() : null;
      leidos.set(id, { stock: stockDeItem(item), vendidos: vendidosDeItem(item), estado, titulo });
    };
    for (const item of items) guardar(item);
    try {
      const locales = await sql<{ numeroPublicacion: string | null }[]>`
        SELECT numero_publicacion
        FROM publicaciones
        WHERE cuenta = ${cuenta}
          AND numero_publicacion IS NOT NULL
          AND btrim(numero_publicacion) <> ''`;
      const faltan = [...new Set(
        locales
          .map((fila) => normalizarIdPublicacion(fila.numeroPublicacion ?? ""))
          .filter((numero) => numero && !leidos.has(numero) && idAvisoValido(idAviso(numero))),
      )];
      if (faltan.length > 0) {
        const extra = await itemsPorIds(vigente.accessToken, faltan.map((numero) => idAviso(numero)));
        for (const item of extra) guardar(item);
      }
    } catch {
      // Un número que no vino en la búsqueda y tampoco se pudo pedir por ID queda como falta leer.
    }
    return leidos;
  } catch {
    return null;
  }
}

function idAviso(numero: string): string {
  const limpio = numero.trim().replace(/^#/, "");
  return limpio.toUpperCase().startsWith("MLA") ? limpio.toUpperCase() : `MLA${limpio}`;
}

function idAvisoValido(id: string): boolean {
  return /^MLA\d{6,12}$/.test(id);
}

function numeroFinito(valor: unknown): number | null {
  const n = typeof valor === "number" ? valor : Number(valor);
  return Number.isFinite(n) ? n : null;
}

function comisionDeListado(cuerpo: unknown): number | null {
  const filas = Array.isArray(cuerpo) ? cuerpo : cuerpo && typeof cuerpo === "object" ? [cuerpo] : [];
  for (const fila of filas) {
    if (!fila || typeof fila !== "object") continue;
    const monto = numeroFinito((fila as { sale_fee_amount?: unknown }).sale_fee_amount);
    if (monto != null) return monto;
  }
  return null;
}

function envioVendedor(cuerpo: unknown): { costo: number | null; peso: number | null } {
  if (!cuerpo || typeof cuerpo !== "object") return { costo: null, peso: null };
  const cobertura = (cuerpo as { coverage?: { all_country?: { list_cost?: unknown; billable_weight?: unknown } } }).coverage;
  return {
    costo: numeroFinito(cobertura?.all_country?.list_cost),
    peso: numeroFinito(cobertura?.all_country?.billable_weight),
  };
}

async function recibidoDeAviso(cuenta: CuentaMl, item: ItemMl, precio: number): Promise<number | null> {
  const conexion = await conexionDeCuenta(cuenta);
  if (!conexion) return null;
  const id = String(item.id ?? "");
  if (!id) return null;
  const shipping = item.shipping ?? {};
  try {
    const envio = envioVendedor(await pedirConToken(
      cuenta,
      `/users/${conexion.userId}/shipping_options/free?item_id=${encodeURIComponent(id)}&verbose=true&item_price=${precio}&listing_type_id=${encodeURIComponent(String(item.listing_type_id ?? ""))}&mode=${encodeURIComponent(String(shipping.mode ?? "me2"))}&condition=${encodeURIComponent(String(item.condition ?? "new"))}&logistic_type=${encodeURIComponent(String(shipping.logistic_type ?? ""))}&free_shipping=${shipping.free_shipping ? "true" : "false"}`,
    ));
    if (envio.costo == null) return null;
    const params = new URLSearchParams({
      price: String(precio),
      currency_id: String(item.currency_id ?? "ARS"),
      category_id: String(item.category_id ?? ""),
      listing_type_id: String(item.listing_type_id ?? ""),
      logistic_type: String(shipping.logistic_type ?? ""),
      shipping_mode: String(shipping.mode ?? ""),
    });
    if (envio.peso != null) params.set("billable_weight", String(envio.peso));
    const tags = Array.isArray(item.tags) ? item.tags.filter((tag) => tag.startsWith("ahora-")) : [];
    if (tags[0]) params.set("tags", tags[0]);
    const comision = comisionDeListado(await pedirConToken(cuenta, `/sites/MLA/listing_prices?${params}`));
    if (comision == null) return null;
    return precio - comision - envio.costo;
  } catch {
    return null;
  }
}

async function avisoDesdeItem(cuenta: CuentaMl, item: ItemMl): Promise<AvisoMl> {
  const precio = typeof item.price === "number" ? item.price : null;
  const titulo = typeof item.title === "string" && item.title.trim() ? item.title.trim() : null;
  const recibido = precio != null ? await recibidoDeAviso(cuenta, item, precio) : null;
  const permalink = urlHttps(typeof item.permalink === "string" ? item.permalink : null);
  const estado = typeof item.status === "string" && item.status.trim() ? item.status.trim() : null;
  return { titulo, precio, stock: stockDeItem(item), vendidos: vendidosDeItem(item), recibido, permalink, estado };
}

function fechaPublicacionDe(valor: unknown): string | null {
  const texto = String(valor ?? "").trim();
  if (!texto) return null;
  const fecha = new Date(texto);
  if (Number.isNaN(fecha.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(fecha);
}

export async function leerAvisosRelevamiento(cuenta: CuentaMl, numeros: string[]): Promise<Map<string, AvisoRelevamientoMl> | null> {
  const conexion = await conexionDeCuenta(cuenta);
  if (!conexion) return null;
  const leidos = new Map<string, AvisoRelevamientoMl>();
  try {
    const vigente = await renovarSiHaceFalta(conexion);
    const ids = [...new Set(numeros.map((numero) => idAviso(numero)).filter(idAvisoValido))];
    const items = await itemsPorIds(vigente.accessToken, ids);
    for (const item of items) {
      const id = normalizarIdPublicacion(String(item.id ?? ""));
      if (!id) continue;
      const titulo = typeof item.title === "string" && item.title.trim() ? item.title.trim() : null;
      const estado = typeof item.status === "string" && item.status.trim() ? item.status.trim() : null;
      const permalink = urlHttps(typeof item.permalink === "string" ? item.permalink : null);
      leidos.set(id, {
        titulo,
        estado,
        vendidos: vendidosDeItem(item),
        permalink,
        fechaPublicacion: fechaPublicacionDe(item.date_created),
      });
    }
    return leidos;
  } catch {
    return leidos;
  }
}

function visitasDeCuerpo(cuerpo: unknown, id: string): number | null {
  if (typeof cuerpo === "number" && Number.isFinite(cuerpo)) return cuerpo;
  if (!cuerpo || typeof cuerpo !== "object") return null;
  if (Array.isArray(cuerpo)) {
    for (const fila of cuerpo) {
      const visitas = visitasDeCuerpo(fila, id);
      if (visitas != null) return visitas;
    }
    return null;
  }
  const registro = cuerpo as { item_id?: unknown; total_visits?: unknown; [clave: string]: unknown };
  if (registro.item_id != null && normalizarIdPublicacion(String(registro.item_id)) !== normalizarIdPublicacion(id) && String(registro.item_id) !== id) {
    return null;
  }
  if (typeof registro.total_visits === "number" && Number.isFinite(registro.total_visits)) return registro.total_visits;
  const directo = registro[id] ?? registro[idAviso(id)];
  if (typeof directo === "number" && Number.isFinite(directo)) return directo;
  return null;
}

function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pedirConReintento(
  token: string,
  ruta: string,
): Promise<{ ok: boolean; status: number; cuerpo: unknown }> {
  let lectura = await pedirMlEstado(token, ruta);
  for (let intento = 0; lectura.status === 429 && intento < 5; intento += 1) {
    await esperar(400 * 2 ** intento);
    lectura = await pedirMlEstado(token, ruta);
  }
  return lectura;
}

async function pedirVisitasAviso(
  token: string,
  id: string,
  desde: string,
  hasta: string,
): Promise<{ ok: boolean; status: number; cuerpo: unknown }> {
  return pedirConReintento(
    token,
    `/items/visits?ids=${encodeURIComponent(id)}&date_from=${encodeURIComponent(desde)}&date_to=${encodeURIComponent(hasta)}`,
  );
}

async function pedirVisitasTotalesAviso(
  token: string,
  id: string,
): Promise<{ ok: boolean; status: number; cuerpo: unknown }> {
  return pedirConReintento(token, `/visits/items?ids=${encodeURIComponent(id)}`);
}

export async function leerVisitasAvisos(
  cuenta: CuentaMl,
  pedidos: { numero: string; desde: string; hasta: string }[],
): Promise<{ visitas: Map<string, number | null>; faltaPermiso: boolean; incompletas: boolean }> {
  const visitas = new Map<string, number | null>();
  const conexion = await conexionDeCuenta(cuenta);
  if (!conexion) return { visitas, faltaPermiso: false, incompletas: false };
  let faltaPermiso = false;
  let incompletas = false;
  const vigente = await renovarSiHaceFalta(conexion);
  let indice = 0;
  async function worker() {
    for (;;) {
      const actual = indice;
      indice += 1;
      const pedido = pedidos[actual];
      if (!pedido) return;
      const id = idAviso(pedido.numero);
      const clave = normalizarIdPublicacion(pedido.numero);
      if (!idAvisoValido(id) || !pedido.desde || !pedido.hasta) {
        visitas.set(clave, null);
        incompletas = true;
        continue;
      }
      const lectura = await pedirVisitasAviso(vigente.accessToken, id, pedido.desde, pedido.hasta);
      if (lectura.status === 401 || lectura.status === 403) {
        faltaPermiso = true;
        visitas.set(clave, null);
        continue;
      }
      const valor = lectura.ok ? visitasDeCuerpo(lectura.cuerpo, id) : null;
      if (valor == null) incompletas = true;
      visitas.set(clave, valor);
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, pedidos.length) }, () => worker()));
  return { visitas, faltaPermiso, incompletas };
}

export async function leerVisitasTotalesAvisos(
  cuenta: CuentaMl,
  numeros: string[],
): Promise<{ visitas: Map<string, number | null>; faltaPermiso: boolean; incompletas: boolean }> {
  const visitas = new Map<string, number | null>();
  const conexion = await conexionDeCuenta(cuenta);
  if (!conexion) return { visitas, faltaPermiso: false, incompletas: false };
  let faltaPermiso = false;
  let incompletas = false;
  const vigente = await renovarSiHaceFalta(conexion);
  const pedidos = [...new Set(numeros.map((numero) => normalizarIdPublicacion(numero)).filter(Boolean))];
  let indice = 0;
  async function worker() {
    for (;;) {
      const actual = indice;
      indice += 1;
      const numero = pedidos[actual];
      if (!numero) return;
      const id = idAviso(numero);
      if (!idAvisoValido(id)) {
        visitas.set(numero, null);
        incompletas = true;
        continue;
      }
      const lectura = await pedirVisitasTotalesAviso(vigente.accessToken, id);
      if (lectura.status === 401 || lectura.status === 403) {
        faltaPermiso = true;
        visitas.set(numero, null);
        continue;
      }
      const valor = lectura.ok ? visitasDeCuerpo(lectura.cuerpo, id) : null;
      if (valor == null) incompletas = true;
      visitas.set(numero, valor);
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, pedidos.length) }, () => worker()));
  return { visitas, faltaPermiso, incompletas };
}

export async function leerAvisoMl(cuenta: CuentaMl, numero: string): Promise<AvisoMl | null> {
  const conexion = await conexionDeCuenta(cuenta);
  if (!conexion) return null;
  try {
    const item = await pedirConToken(cuenta, `/items/${idAviso(numero)}`) as ItemMl;
    return avisoDesdeItem(cuenta, item);
  } catch {
    return null;
  }
}

function atributoDeItem(item: ItemMl, id: string): string | null {
  const fila = (item.attributes ?? []).find((atributo) => atributo.id === id);
  const valor = String(fila?.value_name ?? "").trim();
  return valor || null;
}

function numeroDeMedida(texto: string | null): number | null {
  if (!texto) return null;
  const match = texto.replace(",", ".").match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const valor = Number(match[0]);
  return Number.isFinite(valor) ? valor : null;
}

function centimetrosDeAtributo(item: ItemMl, id: string): string | null {
  const valor = numeroDeMedida(atributoDeItem(item, id));
  if (valor == null || valor <= 0) return null;
  return valor.toFixed(2);
}

function pesoKgDeItem(item: ItemMl): string | null {
  const texto = atributoDeItem(item, "SELLER_PACKAGE_WEIGHT") ?? atributoDeItem(item, "PACKAGE_WEIGHT");
  const valor = numeroDeMedida(texto);
  if (valor == null || valor <= 0 || !texto) return null;
  const kilos = /kg/i.test(texto) ? valor : valor / 1000;
  return kilos.toFixed(3);
}

function imagenesDeItem(item: ItemMl): string[] {
  const urls: string[] = [];
  for (const foto of item.pictures ?? []) {
    const url = String(foto.secure_url ?? foto.url ?? "").trim();
    if (url && !urls.includes(url)) urls.push(url);
  }
  return urls;
}

async function descripcionDeAviso(cuenta: CuentaMl, numero: string): Promise<string> {
  try {
    const cuerpo = await pedirConToken(cuenta, `/items/${idAviso(numero)}/description`) as { plain_text?: unknown; text?: unknown };
    const plano = String(cuerpo.plain_text ?? "").trim();
    if (plano) return plano;
    return String(cuerpo.text ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  } catch {
    return "";
  }
}

export async function leerFichaAvisoMl(cuenta: CuentaMl, numero: string): Promise<FichaAvisoMl | null> {
  const conexion = await conexionDeCuenta(cuenta);
  if (!conexion) return null;
  try {
    const item = await pedirConToken(cuenta, `/items/${idAviso(numero)}`) as ItemMl;
    const sku = String(item.seller_custom_field ?? "").trim() || atributoDeItem(item, "SELLER_SKU");
    return {
      id: normalizarIdPublicacion(String(item.id ?? numero)),
      titulo: typeof item.title === "string" && item.title.trim() ? item.title.trim() : null,
      precio: typeof item.price === "number" ? item.price : null,
      stock: stockDeItem(item),
      estado: typeof item.status === "string" && item.status.trim() ? item.status.trim() : null,
      descripcion: await descripcionDeAviso(cuenta, numero),
      imagenes: imagenesDeItem(item),
      marca: atributoDeItem(item, "BRAND"),
      sku,
      pesoKg: pesoKgDeItem(item),
      altoCm: centimetrosDeAtributo(item, "SELLER_PACKAGE_HEIGHT") ?? centimetrosDeAtributo(item, "PACKAGE_HEIGHT"),
      anchoCm: centimetrosDeAtributo(item, "SELLER_PACKAGE_WIDTH") ?? centimetrosDeAtributo(item, "PACKAGE_WIDTH"),
      profundidadCm: centimetrosDeAtributo(item, "SELLER_PACKAGE_LENGTH") ?? centimetrosDeAtributo(item, "PACKAGE_LENGTH"),
    };
  } catch {
    return null;
  }
}

export async function leerAvisosMl(cuenta: CuentaMl, numeros: string[]): Promise<Map<string, AvisoMl>> {
  const avisos = new Map<string, AvisoMl>();
  const unicos = [...new Set(numeros.map((numero) => normalizarIdPublicacion(numero)).filter((numero) => idAvisoValido(idAviso(numero))))];
  if (unicos.length === 0) return avisos;
  const conexion = await conexionDeCuenta(cuenta);
  if (!conexion) return avisos;
  try {
    const vigente = await renovarSiHaceFalta(conexion);
    const items = await itemsPorIds(vigente.accessToken, unicos.map((numero) => idAviso(numero)));
    for (let i = 0; i < items.length; i += 4) {
      const lote = items.slice(i, i + 4);
      const leidos = await Promise.all(lote.map(async (item) => {
        const id = normalizarIdPublicacion(String(item.id ?? ""));
        if (!id) return null;
        return { id, aviso: await avisoDesdeItem(cuenta, item) };
      }));
      for (const fila of leidos) {
        if (fila) avisos.set(fila.id, fila.aviso);
      }
    }
  } catch {
    return avisos;
  }
  return avisos;
}

function itemDeBulk(fila: unknown): ItemMl | null {
  if (!fila || typeof fila !== "object") return null;
  const registro = fila as { body?: ItemMl; id?: string; status_code?: number; code?: number };
  const cuerpo = registro.body ?? (registro as ItemMl);
  return cuerpo?.id ? cuerpo : null;
}

async function itemsPorIds(token: string, ids: string[]): Promise<ItemMl[]> {
  const items: ItemMl[] = [];
  const validos = ids.filter(idAvisoValido);
  for (let i = 0; i < validos.length; i += 20) {
    const lote = validos.slice(i, i + 20);
    try {
      const crudo = await pedirMl(token, `/items/bulk?ids=${lote.join(",")}`) as unknown;
      const filas = Array.isArray(crudo) ? crudo : [];
      for (const fila of filas) {
        const item = itemDeBulk(fila);
        if (item) items.push(item);
      }
    } catch {
      for (const id of lote) {
        try {
          const item = await pedirMl(token, `/items/${id}`) as ItemMl;
          if (item?.id) items.push(item);
        } catch {
          // Un número inválido no puede tumbar el resto de la lectura.
        }
      }
    }
  }
  return items;
}

async function stockFull(token: string, inventoryId: string): Promise<number | null> {
  try {
    const datos = await pedirMl(token, `/inventories/${inventoryId}/stock/fulfillment`) as { available_quantity?: number };
    return typeof datos.available_quantity === "number" ? datos.available_quantity : null;
  } catch {
    return null;
  }
}

export async function leerPublicaciones(cuenta: CuentaMl): Promise<LecturaPublicacionesMl> {
  const conexion = await conexionDeCuenta(cuenta);
  if (!conexion) throw new Error(`La cuenta ${cuenta} todavía no está conectada.`);
  const vigente = await renovarSiHaceFalta(conexion);
  const ids = await idsDeCuenta(vigente.userId, vigente.accessToken);
  const items = await itemsPorIds(vigente.accessToken, ids);
  const locales = await sql<{
    productoId: string;
    nombre: string;
    numeroPublicacion: string | null;
    unidadesPorPaqueteVenta: number;
  }[]>`
    SELECT p.producto_id, pr.nombre, p.numero_publicacion, p.unidades_por_paquete_venta
    FROM publicaciones p
    JOIN productos pr ON pr.id = p.producto_id
    WHERE p.cuenta = ${cuenta} AND pr.eliminado = false`;
  const porNumero = new Map(
    locales
      .filter((fila) => fila.numeroPublicacion)
      .map((fila) => [normalizarIdPublicacion(fila.numeroPublicacion ?? ""), fila]),
  );

  const publicaciones: PublicacionLeidaMl[] = [];
  for (const item of items) {
    const id = String(item.id ?? "");
    const logistica = String(item.shipping?.logistic_type ?? "");
    const full = logistica === "fulfillment";
    let stockFullValor: number | null = null;
    if (full && item.inventory_id) stockFullValor = await stockFull(vigente.accessToken, item.inventory_id);
    const local = porNumero.get(normalizarIdPublicacion(id));
    publicaciones.push({
      id,
      titulo: String(item.title ?? id),
      estado: String(item.status ?? ""),
      logistica: logistica || "sin dato",
      full,
      stock: typeof item.available_quantity === "number" ? item.available_quantity : null,
      stockFull: stockFullValor,
      permalink: urlHttps(item.permalink),
      enAlpodox: Boolean(local),
      productoId: local?.productoId ?? null,
      productoNombre: local?.nombre ?? null,
      packAlpodox: local ? Number(local.unidadesPorPaqueteVenta) : null,
    });
  }
  publicaciones.sort((a, b) => a.titulo.localeCompare(b.titulo, "es"));
  return { cuenta, nickname: vigente.nickname || null, publicaciones };
}

export async function pedirConToken(cuenta: CuentaMl, ruta: string): Promise<unknown> {
  const vigente = await tokenDeCuenta(cuenta);
  if (!vigente) throw new Error(`La cuenta ${cuenta} todavía no está conectada.`);
  return pedirMl(vigente.token, ruta);
}

export async function enviarConToken(cuenta: CuentaMl, ruta: string, cuerpo: unknown, metodo = "PUT"): Promise<unknown> {
  const vigente = await tokenDeCuenta(cuenta);
  if (!vigente) throw new Error(`La cuenta ${cuenta} todavía no está conectada.`);
  const respuesta = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${vigente.token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(cuerpo),
  });
  if (!respuesta.ok) {
    throw new Error(`Mercado Libre respondió ${respuesta.status} al actualizar ${ruta}.`);
  }
  if (respuesta.status === 204) return null;
  return respuesta.json();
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
      <p><a href="/mercadolibre">Ver la conexión en Alpodox</a></p>
    </main>
  </body>
</html>`;
}
