import express from "express";
import { readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import multer from "multer";
import { corregirCarpeta, corregirResolucion } from "./corregirVideo.js";
import { elegirCarpeta } from "./elegirCarpeta.js";
import { recortarCarpeta } from "./recortarEtiqueta.js";
import { actualizarCategoriaGasto, actualizarCompra, actualizarCostoFabricacion, actualizarGanancia, actualizarGasto, actualizarPagador, actualizarPresentacion, actualizarProducto, actualizarPublicacion, agregarCompra, agregarPublicacion, borrarImagen, crearCategoriaGasto, crearCostoFabricacion, crearGanancia, crearGasto, crearPagador, crearPresentacion, crearProveedor, crearProducto, crearProductoFabricacion, detalleFabricacion, detalleProducto, eliminarCategoriaGasto, eliminarCompra, eliminarCostoFabricacion, eliminarGasto, eliminarPagador, eliminarPresentacion, eliminarProducto, eliminarProveedor, eliminarPublicacion, cambiarFechaCompraDia, catalogoCompraProveedor, crearGastoFabricacion, actualizarGastoFabricacion, eliminarGastoFabricacion, listarConceptosFabricacion, crearConceptoFabricacion, actualizarConceptoFabricacion, eliminarConceptoFabricacion, eliminarDiaCompra, extensionFactura, guardarEnvioCompra, guardarFacturaDia, guardarCarritoDia, guardarFacturaGastoFabricacion, leerFacturaDia, leerCarritoDia, leerFacturaGastoFabricacion, listarFacturas, guardarNombreFacturaCompra, guardarNombreFacturaFabricacion, quitarFacturaGastoFabricacion, listarCategoriasGasto, listarGanancias, listarGastos, listarDevoluciones, listarTodasDevoluciones, crearDevolucion, actualizarDevolucion, listarPagadores, listarPresentaciones, guardarContactoProveedor, listarProveedoresResumen, origenDeProducto, quitarFacturaDia, quitarCarritoDia, recuperadoEnVentas, renombrarProveedor, resumen, subirImagen, urlImagen, vistaProveedor } from "./db.js";
import { soltarConexion } from "./conexion.js";
import { abrirSesion, cerrarSesion, claveCorrecta, exigirSesion, haySesion } from "./sesion.js";
import { cabecerasSeguridad, corsRestringido, loginCorrecto, loginLimitado, mensajePublico, textoConTope, urlHttps } from "./seguridad.js";
import { borrarConexion, canjearCodigo, firmaWebhookValida, leerTiendaYProductos, paginaConexion } from "./tiendanube.js";
import { leerTableroTienda, publicacionTiendaDeProducto, publicarProductoTienda } from "./publicacionesTienda.js";
import { canjearCodigo as canjearCodigoMl, conexionPorUserId, esCuentaMl, leerAvisoMl, leerAvisosMl, leerEstado, leerPublicaciones as leerPublicacionesMl, paginaConexion as paginaConexionMl, registrarAviso, urlAutorizacion } from "./mercadolibre.js";
import { ganancia, relacionGanancia } from "./calculos.js";
import { listarInventario, procesarAvisoMl, procesarPedidoTienda } from "./inventario.js";
import { listarVerificacion } from "./verificar.js";
import { leerResultadoVentas, type CuentaResultado } from "./resultadoVentas.js";
import { etiquetasDelDia, leerVentasDia } from "./ventasDia.js";
import { leerRelevamiento, marcarRelevamiento } from "./relevamiento.js";
import { filtrarFilasDashboard } from "../client/src/filtrarDashboard.js";
import { ordenPedido } from "../client/src/ordenar.js";
import { CAMPOS_ORDEN_DASHBOARD_AVISO, esCampoOrdenDashboard, ordenarFilasDashboard } from "../client/src/ordenarDashboard.js";
import type { CompraInput, ContactoProveedor, CostoFabricacionInput, CuentaMl, DetalleFabricacion, DetalleProducto, FilaDashboard, GananciaInput, GastoInput, InsumoCompraInput, NuevoProducto, NuevoProductoFabricacion, PublicacionInput } from "./types.js";

export const app = express();
app.disable("x-powered-by");
// Vercel termina HTTPS en su proxy: así req.secure refleja el protocolo real.
app.set("trust proxy", true);
app.use(cabecerasSeguridad);
app.use(corsRestringido);
let pedidosEnCurso = 0;
app.use((_req, res, next) => {
  if (!process.env.VERCEL_ENV) {
    next();
    return;
  }
  pedidosEnCurso += 1;
  let cerrado = false;
  const terminar = () => {
    if (cerrado) return;
    cerrado = true;
    pedidosEnCurso -= 1;
    if (pedidosEnCurso === 0) void soltarConexion();
  };
  res.once("finish", terminar);
  res.once("close", terminar);
  next();
});
app.use(express.json({
  limit: "1mb",
  verify: (req, _res, buf) => {
    (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
  },
}));

// Vercel corta los requests de más de 4,5 MB; la foto se achica en el navegador antes de subirla.
const LIMITE_ARCHIVO = 4 * 1024 * 1024;

const imagenes = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LIMITE_ARCHIVO },
  fileFilter: (_req, file, cb) => {
    cb(null, file.mimetype.startsWith("image/"));
  },
});

const facturasUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LIMITE_ARCHIVO },
  fileFilter: (_req, file, cb) => {
    cb(null, Boolean(extensionFactura(file)));
  },
});

const LIMITE_VIDEO = 280 * 1024 * 1024;

const videosUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, tmpdir()),
    filename: (_req, _file, cb) => cb(null, `alpodox-in-${Date.now()}-${Math.random().toString(16).slice(2)}.mp4`),
  }),
  limits: { fileSize: LIMITE_VIDEO },
  fileFilter: (_req, file, cb) => {
    const mp4 = file.mimetype === "video/mp4" || file.originalname.toLowerCase().endsWith(".mp4");
    cb(null, mp4);
  },
});

function subirVideo(req: express.Request, res: express.Response, next: express.NextFunction) {
  videosUpload.single("video")(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      res.status(400).json({ error: "El video pesa más de 280 MB." });
      return;
    }
    next(error);
  });
}

function fechaValida(valor: unknown, nombre: string): string {
  const texto = String(valor ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) throw new Error(`${nombre} tiene que ser una fecha.`);
  return texto;
}

function numeroNoNegativo(valor: unknown, nombre: string): number {
  let texto = String(valor ?? "").replace(/\$/g, "").replace(/[\s\u00a0]/g, "").trim();
  if (!texto) throw new Error(`${nombre} tiene que ser un número mayor o igual a 0.`);
  if (texto.includes(",")) {
    texto = texto.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+(\.\d+)?$/.test(texto)) {
    texto = texto.replace(/\./g, "");
  }
  const n = Number(texto);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${nombre} tiene que ser un número mayor o igual a 0.`);
  return n;
}

function packOpcional(valor: unknown, nombre: string): number {
  if (!String(valor ?? "").trim()) return 0;
  return numero(valor, nombre);
}

function numero(valor: unknown, nombre: string): number {
  let texto = String(valor ?? "").replace(/\$/g, "").replace(/[\s\u00a0]/g, "").trim();
  if (!texto) throw new Error(`${nombre} tiene que ser un número mayor a 0.`);
  if (texto.includes(",")) {
    texto = texto.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+(\.\d+)?$/.test(texto)) {
    texto = texto.replace(/\./g, "");
  }
  const n = Number(texto);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error(`${nombre} tiene que ser un número mayor a 0.`);
  }
  return n;
}

function mensajeDeError(error: unknown, porDefecto: string): string {
  return mensajePublico(error, porDefecto);
}

function normalizarNumeroAviso(valor: string): string {
  return valor.trim().replace(/^#/, "").replace(/^mla/i, "");
}

function permalinkDePublicacion(permalink: string | null | undefined, numero: string): string | null {
  const leido = urlHttps(permalink);
  if (leido) return leido;
  const id = normalizarNumeroAviso(numero);
  if (!id) return null;
  return `https://articulo.mercadolibre.com.ar/MLA-${id}`;
}

async function completarPublicacion(publicacion: PublicacionInput): Promise<PublicacionInput> {
  const aviso = publicacion.numeroPublicacion ? await leerAvisoMl(publicacion.cuenta, publicacion.numeroPublicacion) : null;
  return {
    ...publicacion,
    titulo: aviso?.titulo ?? "",
    precioPublicado: aviso?.precio ?? 0,
    totalRecibido: aviso?.recibido ?? 0,
  };
}

async function enriquecerPublicaciones(publicaciones: DetalleProducto["publicaciones"]): Promise<DetalleProducto["publicaciones"]> {
  const porCuenta: Record<CuentaMl, string[]> = { Alpodox: [], ALP: [] };
  for (const fila of publicaciones) {
    if (fila.numeroPublicacion) porCuenta[fila.cuenta].push(fila.numeroPublicacion);
  }
  const [alpodox, alp] = await Promise.all([
    leerAvisosMl("Alpodox", porCuenta.Alpodox),
    leerAvisosMl("ALP", porCuenta.ALP),
  ]);
  return publicaciones.map((fila) => {
    if (!fila.numeroPublicacion) {
      return { ...fila, titulo: "", precioLeido: null, stockAviso: null, packsVendidos: null, recibidoLeido: null, permalinkLeido: null, estadoLeido: null, ganancia: 0, relacion: 0 };
    }
    const aviso = (fila.cuenta === "ALP" ? alp : alpodox).get(normalizarNumeroAviso(fila.numeroPublicacion)) ?? null;
    const permalinkLeido = permalinkDePublicacion(aviso?.permalink, fila.numeroPublicacion);
    if (!aviso) {
      return { ...fila, titulo: "", precioLeido: null, stockAviso: null, packsVendidos: null, recibidoLeido: null, permalinkLeido, estadoLeido: null, ganancia: 0, relacion: 0 };
    }
    const base = fila.totalRecibido - fila.ganancia;
    const recibido = aviso.recibido;
    const gananciaLeida = recibido == null ? 0 : ganancia(recibido, base);
    return {
      ...fila,
      titulo: aviso.titulo ?? "",
      precioLeido: aviso.precio,
      stockAviso: aviso.stock,
      packsVendidos: aviso.vendidos,
      recibidoLeido: recibido,
      permalinkLeido,
      estadoLeido: aviso.estado,
      totalRecibido: recibido ?? 0,
      ganancia: gananciaLeida,
      relacion: recibido == null ? 0 : relacionGanancia(gananciaLeida, base),
    };
  });
}

const PRODUCTOS_POR_PAGINA = 20;

function paginaPedida(valor: unknown): number {
  const n = Number(valor);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.floor(n);
}

async function enriquecerFilasDashboard(filas: FilaDashboard[]): Promise<FilaDashboard[]> {
  const porCuenta: Record<"Alpodox" | "ALP", string[]> = { Alpodox: [], ALP: [] };
  for (const fila of filas) {
    if (fila.cuentaPrincipal && fila.numeroPrincipal) porCuenta[fila.cuentaPrincipal].push(fila.numeroPrincipal);
  }
  const [alpodox, alp] = await Promise.all([
    leerAvisosMl("Alpodox", porCuenta.Alpodox),
    leerAvisosMl("ALP", porCuenta.ALP),
  ]);
  return filas.map((fila) => {
    if (!fila.numeroPrincipal || !fila.cuentaPrincipal) {
      return { ...fila, titulo: "—", ganancia: 0, relacion: 0, faltaLeerAviso: false };
    }
    const aviso = (fila.cuentaPrincipal === "ALP" ? alp : alpodox).get(normalizarNumeroAviso(fila.numeroPrincipal));
    if (!aviso) {
      return { ...fila, titulo: "Falta leer", ganancia: 0, relacion: 0, faltaLeerAviso: true };
    }
    if (aviso.recibido == null) {
      return { ...fila, titulo: aviso.titulo || "Falta leer", ganancia: 0, relacion: 0, faltaLeerAviso: true };
    }
    const gananciaLeida = ganancia(aviso.recibido, fila.costoPaqueteVenta);
    return {
      ...fila,
      titulo: aviso.titulo || "Falta leer",
      ganancia: gananciaLeida,
      relacion: relacionGanancia(gananciaLeida, fila.costoPaqueteVenta),
      faltaLeerAviso: false,
    };
  });
}

async function resumenConAvisos(opciones: { pagina: number; nombre: string; numero: string; proveedor: string; orden: string; dir: string }) {
  const datos = await resumen();
  const filtradas = filtrarFilasDashboard(datos.filas, {
    nombre: opciones.nombre,
    numero: opciones.numero,
    proveedor: opciones.proveedor,
  });
  const pedido = ordenPedido(opciones.orden, opciones.dir);
  const orden = pedido && esCampoOrdenDashboard(pedido.campo) ? pedido : null;
  const totalFiltrado = filtradas.length;
  const paginas = Math.max(1, Math.ceil(totalFiltrado / PRODUCTOS_POR_PAGINA));
  const pagina = Math.min(opciones.pagina, paginas);
  const desde = (pagina - 1) * PRODUCTOS_POR_PAGINA;

  if (orden && CAMPOS_ORDEN_DASHBOARD_AVISO.has(orden.campo)) {
    const enriquecidas = await enriquecerFilasDashboard(filtradas);
    const ordenadas = ordenarFilasDashboard(enriquecidas, orden);
    return {
      ...datos,
      pagina,
      porPagina: PRODUCTOS_POR_PAGINA,
      totalFiltrado,
      filas: ordenadas.slice(desde, desde + PRODUCTOS_POR_PAGINA),
    };
  }

  const base = orden ? ordenarFilasDashboard(filtradas, orden) : filtradas;
  const paginaFilas = base.slice(desde, desde + PRODUCTOS_POR_PAGINA);
  return {
    ...datos,
    pagina,
    porPagina: PRODUCTOS_POR_PAGINA,
    totalFiltrado,
    filas: await enriquecerFilasDashboard(paginaFilas),
  };
}

async function enviarDetalleProducto(res: express.Response, productoId: string, status = 200): Promise<void> {
  const detalle: DetalleProducto | null = await detalleProducto(productoId);
  if (!detalle) {
    await enviarDetalleFabricacion(res, productoId, status);
    return;
  }
  res.status(status).json({ ...detalle, publicaciones: await enriquecerPublicaciones(detalle.publicaciones) });
}

async function enviarDetalleFabricacion(res: express.Response, productoId: string, status = 200): Promise<void> {
  const detalle: DetalleFabricacion | null = await detalleFabricacion(productoId);
  if (!detalle) {
    res.status(404).json({ error: "No se encontró el producto." });
    return;
  }
  res.status(status).json({ ...detalle, publicaciones: await enriquecerPublicaciones(detalle.publicaciones) });
}

function cuentaMl(valor: unknown, indice: number): CuentaMl {
  const texto = String(valor ?? "").trim();
  if (texto === "ALP") return "ALP";
  if (texto === "Alpodox") return "Alpodox";
  throw new Error(`Elegí la cuenta Alpodox o ALP en la publicación ${indice + 1}.`);
}

function leerPublicaciones(body: Record<string, unknown>): PublicacionInput[] {
  const crudo = JSON.parse(String(body.publicaciones ?? "[]")) as PublicacionInput[];
  if (!Array.isArray(crudo)) {
    throw new Error("Las publicaciones no tienen un formato válido.");
  }
  if (crudo.length === 0) return [];
  const publicaciones = crudo.map((item, indice) => {
    const numeroPublicacion = String(item.numeroPublicacion ?? "").trim();
    if (!numeroPublicacion) throw new Error(`Escribí el número de publicación (${indice + 1}).`);
    return {
      cuenta: cuentaMl(item.cuenta, indice + 1),
      numeroPublicacion,
      titulo: "",
      unidadesPorPaqueteVenta: packOpcional(item.unidadesPorPaqueteVenta, `Unidades por paquete de venta (${indice + 1})`),
      precioPublicado: 0,
      totalRecibido: 0,
    };
  });
  return publicaciones;
}

function leerProductoCompra(body: Record<string, unknown>): NuevoProducto {
  const nombre = textoConTope(body.nombre, 120, "El nombre");
  const detalle = textoConTope(body.detalle, 500, "El detalle");
  if (!nombre) throw new Error("El nombre del producto es obligatorio.");
  if (!detalle) throw new Error("El detalle es obligatorio.");

  let compras: CompraInput[];
  let publicaciones: PublicacionInput[];
  try {
    const crudo = JSON.parse(String(body.compras ?? "[]")) as CompraInput[];
    if (!Array.isArray(crudo)) throw new Error("Las compras no tienen un formato válido.");
    compras = crudo.map((item, indice) => {
      const proveedor = String(item.proveedor ?? "").trim();
      if (!proveedor) throw new Error(`Elegí el proveedor de la compra ${indice + 1}.`);
      return {
        fecha: fechaValida(item.fecha, `Fecha de la compra ${indice + 1}`),
        proveedor,
        unidadesPorPaquete: numero(item.unidadesPorPaquete, `Unidades por paquete (${indice + 1})`),
        cantidadPaquetes: numero(item.cantidadPaquetes, `Cantidad de paquetes (${indice + 1})`),
        costoPorPaquete: numero(item.costoPorPaquete, `Costo por paquete (${indice + 1})`),
      };
    });
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("Las compras no tienen un formato válido.");
    throw error;
  }

  try {
    publicaciones = leerPublicaciones(body);
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("Las publicaciones no tienen un formato válido.");
    throw error;
  }

  return { nombre, detalle, compras, publicaciones };
}

function leerProductoFabricacion(body: Record<string, unknown>): NuevoProductoFabricacion {
  const nombre = textoConTope(body.nombre, 120, "El nombre");
  const detalle = textoConTope(body.detalle, 500, "El detalle");
  if (!nombre) throw new Error("El nombre del producto es obligatorio.");
  if (!detalle) throw new Error("El detalle es obligatorio.");
  const disco = String(body.disco ?? "1").trim() !== "0";
  let publicaciones: PublicacionInput[];
  try {
    publicaciones = leerPublicaciones(body);
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("Las publicaciones no tienen un formato válido.");
    throw error;
  }
  if (!disco) {
    return { nombre, detalle, disco: false, grano: 0, diametroMm: 0, presentacionId: "", publicaciones };
  }
  const presentacionId = String(body.presentacionId ?? "").trim();
  if (!presentacionId) throw new Error("Elegí el envase.");
  const grano = numero(body.grano, "Grano");
  const diametroMm = numero(body.diametroMm, "Diámetro");
  return { nombre, detalle, disco: true, grano, diametroMm, presentacionId, publicaciones };
}

function costoFabricacionDesdeCuerpo(cuerpo: CostoFabricacionInput): CostoFabricacionInput {
  return {
    concepto: String(cuerpo.concepto ?? ""),
    costo: numeroNoNegativo(cuerpo.costo, "Costo"),
  };
}

app.post("/api/login", (req, res) => {
  if (loginLimitado(req, res)) return;
  const cuerpo = req.body && typeof req.body === "object" ? req.body as { clave?: unknown } : {};
  const clave = String(cuerpo.clave ?? "");
  if (!claveCorrecta(clave)) {
    res.status(401).json({ error: "La contraseña no es correcta." });
    return;
  }
  loginCorrecto(req);
  abrirSesion(req, res);
  res.json({ ok: true });
});

app.get("/api/sesion", (req, res) => {
  res.json({ activa: haySesion(req) });
});

app.post("/api/logout", (_req, res) => {
  cerrarSesion(res);
  res.json({ ok: true });
});

function cuerpoCrudo(req: express.Request): Buffer {
  return (req as express.Request & { rawBody?: Buffer }).rawBody ?? Buffer.alloc(0);
}

function webhookAutorizado(req: express.Request): boolean {
  const firma = req.header("x-linkedstore-hmac-sha256") ?? undefined;
  try {
    return firmaWebhookValida(cuerpoCrudo(req), firma);
  } catch {
    return false;
  }
}

app.get("/api/tiendanube/callback", async (req, res) => {
  const code = String(req.query.code ?? "").trim();
  if (!code) {
    res.status(400).type("html").send(paginaConexion(
      "No se pudo conectar Tienda Nube",
      "Tienda Nube no mandó el código de autorización. Volvé a autorizar la app desde la tienda.",
    ));
    return;
  }
  try {
    await canjearCodigo(code);
    res.type("html").send(paginaConexion(
      "Tienda Nube conectada",
      "Alpodox ya tiene el permiso de la tienda. El stock y los pedidos se cargan en un paso siguiente.",
    ));
  } catch (error) {
    res.status(400).type("html").send(paginaConexion(
      "No se pudo conectar Tienda Nube",
      mensajeDeError(error, "No se pudo guardar el permiso de la tienda."),
    ));
  }
});

app.post("/api/tiendanube/webhooks/tienda", async (req, res) => {
  if (!webhookAutorizado(req)) {
    res.status(401).json({ error: "El aviso de Tienda Nube no es válido." });
    return;
  }
  const storeId = String((req.body as { store_id?: unknown }).store_id ?? "").trim();
  if (storeId) await borrarConexion(storeId);
  res.status(200).json({ ok: true });
});

app.post("/api/tiendanube/webhooks/clientes-redactar", (req, res) => {
  if (!webhookAutorizado(req)) {
    res.status(401).json({ error: "El aviso de Tienda Nube no es válido." });
    return;
  }
  // Todavía no se guardan clientes ni pedidos de la tienda.
  res.status(200).json({ ok: true });
});

app.post("/api/tiendanube/webhooks/clientes-datos", (req, res) => {
  if (!webhookAutorizado(req)) {
    res.status(401).json({ error: "El aviso de Tienda Nube no es válido." });
    return;
  }
  // Todavía no se guardan datos de compradores para informar.
  res.status(200).json({ ok: true });
});

app.get("/api/mercadolibre/callback", async (req, res) => {
  const code = String(req.query.code ?? "").trim();
  const state = String(req.query.state ?? "").trim();
  if (!code || !state) {
    res.status(400).type("html").send(paginaConexionMl(
      "No se pudo conectar Mercado Libre",
      "Mercado Libre no mandó el código de autorización. Volvé a conectar la cuenta desde Alpodox.",
    ));
    return;
  }
  try {
    const cuenta = await canjearCodigoMl(code, state);
    res.type("html").send(paginaConexionMl(
      "Mercado Libre conectada",
      `Alpodox ya tiene el permiso de la cuenta ${cuenta}. El stock de cada aviso se lee en Stock.`,
    ));
  } catch (error) {
    res.status(400).type("html").send(paginaConexionMl(
      "No se pudo conectar Mercado Libre",
      mensajeDeError(error, "No se pudo guardar el permiso de la cuenta."),
    ));
  }
});

app.get("/api/mercadolibre/notificaciones", (_req, res) => {
  res.status(200).json({ ok: true });
});

app.post("/api/mercadolibre/notificaciones", async (req, res) => {
  const aviso = (req.body ?? {}) as { topic?: unknown; resource?: unknown; user_id?: unknown };
  try {
    const userId = String(aviso.user_id ?? "").trim();
    if (userId && await conexionPorUserId(userId)) {
      await registrarAviso({
        topic: String(aviso.topic ?? "").slice(0, 80),
        resource: String(aviso.resource ?? "").slice(0, 200),
        user_id: userId.slice(0, 40),
      });
      await procesarAvisoMl(aviso);
    }
  } catch (error) {
    console.error(error);
  }
  res.status(200).json({ ok: true });
});

app.post("/api/tiendanube/webhooks/pedidos", async (req, res) => {
  if (!webhookAutorizado(req)) {
    res.status(401).json({ error: "El aviso de Tienda Nube no es válido." });
    return;
  }
  const cuerpo = req.body as { id?: unknown; order_id?: unknown };
  const pedidoId = String(cuerpo.id ?? cuerpo.order_id ?? "").trim();
  if (pedidoId) {
    try {
      await procesarPedidoTienda(pedidoId);
    } catch (error) {
      console.error(error);
    }
  }
  res.status(200).json({ ok: true });
});

app.use(["/api", "/imagenes"], exigirSesion);

app.get("/api/mercadolibre", async (_req, res) => {
  try {
    res.json(await leerEstado());
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo leer la conexión con Mercado Libre.") });
  }
});

app.get("/api/mercadolibre/autorizar", async (req, res) => {
  const cuenta = String(req.query.cuenta ?? "").trim();
  if (!esCuentaMl(cuenta)) {
    res.status(400).json({ error: "La cuenta tiene que ser Alpodox o ALP." });
    return;
  }
  try {
    res.redirect(await urlAutorizacion(cuenta));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo empezar la conexión con Mercado Libre.") });
  }
});

app.get("/api/inventario", async (_req, res) => {
  try {
    res.json({ productos: await listarInventario() });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo leer el stock.") });
  }
});

app.get("/api/verificar", async (_req, res) => {
  try {
    res.json({ productos: await listarVerificacion() });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo verificar el stock.") });
  }
});

app.get("/api/mercadolibre/publicaciones", async (req, res) => {
  const cuenta = String(req.query.cuenta ?? "").trim();
  if (!esCuentaMl(cuenta)) {
    res.status(400).json({ error: "La cuenta tiene que ser Alpodox o ALP." });
    return;
  }
  try {
    res.json(await leerPublicacionesMl(cuenta));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudieron leer las publicaciones.") });
  }
});

app.get("/api/tiendanube", async (_req, res) => {
  try {
    res.json(await leerTiendaYProductos());
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo leer la tienda.") });
  }
});

app.get("/api/tiendanube/tablero", async (_req, res) => {
  try {
    res.json(await leerTableroTienda());
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo leer el tablero de Tienda Nube.") });
  }
});

app.post("/api/tiendanube/publicar/:productoId", async (req, res) => {
  try {
    res.status(201).json(await publicarProductoTienda(req.params.productoId));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo publicar en Tienda Nube.") });
  }
});

app.get("/api/productos/:id/tiendanube", async (req, res) => {
  try {
    res.json({ publicacion: await publicacionTiendaDeProducto(req.params.id) });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo leer la publicación de Tienda Nube.") });
  }
});

app.get("/imagenes/:archivo", (req, res) => {
  res.redirect(302, urlImagen(req.params.archivo));
});

app.get("/api/dashboard", async (req, res) => {
  try {
    res.json(await resumenConAvisos({
      pagina: paginaPedida(req.query.pagina),
      nombre: String(req.query.nombre ?? ""),
      numero: String(req.query.numero ?? ""),
      proveedor: String(req.query.proveedor ?? ""),
      orden: String(req.query.orden ?? ""),
      dir: String(req.query.dir ?? ""),
    }));
  } catch (error) {
    res.status(500).json({ error: mensajeDeError(error, "No se pudo leer el tablero.") });
  }
});

app.get("/api/ventas-dia", async (_req, res) => {
  try {
    res.json(await leerVentasDia());
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudieron leer las ventas del día.") });
  }
});

app.get("/api/ventas-dia/etiquetas", async (_req, res) => {
  try {
    const resultado = await etiquetasDelDia();
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="etiquetas-${resultado.fecha}.pdf"`);
    res.setHeader("Access-Control-Expose-Headers", "X-Etiquetas-Avisos, X-Etiquetas-Cantidad, X-Etiquetas-Fallos, Content-Disposition");
    res.setHeader("X-Etiquetas-Avisos", encodeURIComponent(JSON.stringify(resultado.avisos)));
    res.setHeader("X-Etiquetas-Fallos", encodeURIComponent(JSON.stringify(resultado.fallos)));
    res.setHeader("X-Etiquetas-Cantidad", String(resultado.cantidad));
    res.send(Buffer.from(resultado.pdf));
  } catch (error) {
    const fallos = error && typeof error === "object" && "fallos" in error ? (error as { fallos?: unknown }).fallos : [];
    res.status(400).json({
      error: mensajeDeError(error, "No se pudieron bajar las etiquetas del día."),
      fallos: Array.isArray(fallos) ? fallos : [],
    });
  }
});

app.get("/api/relevamiento", async (_req, res) => {
  try {
    res.json(await leerRelevamiento());
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo leer el relevamiento.") });
  }
});

app.post("/api/relevamiento/:id", async (req, res) => {
  try {
    const cuerpo = req.body as { hito?: unknown; nota?: unknown };
    res.json(await marcarRelevamiento(req.params.id, Number(cuerpo.hito), textoConTope(cuerpo.nota, 300, "La nota")));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo marcar la publicación como revisada.") });
  }
});

app.get("/api/estadisticas", async (req, res) => {
  const desde = String(req.query.desde ?? "").trim();
  const hasta = String(req.query.hasta ?? "").trim();
  const cuenta = String(req.query.cuenta ?? "todas").trim();
  const cuentas: Array<"todas" | CuentaResultado> = ["todas", "Alpodox", "ALP", "Tienda Nube"];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta) || desde > hasta) {
    res.status(400).json({ error: "El período tiene que ser un rango de fechas." });
    return;
  }
  if (!cuentas.includes(cuenta as "todas" | CuentaResultado)) {
    res.status(400).json({ error: "La cuenta tiene que ser Alpodox, ALP, Tienda Nube o las tres." });
    return;
  }
  try {
    res.json(await leerResultadoVentas({ desde, hasta, cuenta: cuenta as "todas" | CuentaResultado }));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo leer el resultado de las ventas.") });
  }
});

app.post("/api/productos", imagenes.single("imagen"), async (req, res) => {
  let imagen: string | null = null;
  try {
    const cuerpo = req.body as Record<string, unknown>;
    const origen = String(cuerpo.origen ?? "compra").trim();
    const producto = origen === "fabricacion" ? leerProductoFabricacion(cuerpo) : leerProductoCompra(cuerpo);
    producto.publicaciones = await Promise.all(producto.publicaciones.map((fila) => completarPublicacion(fila)));
    imagen = req.file ? await subirImagen(req.file) : null;
    const id = origen === "fabricacion"
      ? await crearProductoFabricacion(producto as NuevoProductoFabricacion, imagen)
      : await crearProducto(producto as NuevoProducto, imagen);
    res.status(201).json({ ok: true, id });
  } catch (error) {
    if (imagen) await borrarImagen(imagen).catch(() => undefined);
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar el producto.") });
  }
});

app.get("/api/conceptos-fabricacion", async (_req, res) => {
  res.json({ conceptos: await listarConceptosFabricacion() });
});

app.post("/api/conceptos-fabricacion", async (req, res) => {
  try {
    const cuerpo = req.body as { nombre?: string; modo?: string };
    res.status(201).json(await crearConceptoFabricacion(textoConTope(cuerpo.nombre, 80, "El nombre"), String(cuerpo.modo ?? "")));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo dar de alta el concepto.") });
  }
});

app.patch("/api/conceptos-fabricacion/:id", async (req, res) => {
  try {
    const cuerpo = req.body as { nombre?: string; modo?: string };
    res.json(await actualizarConceptoFabricacion(req.params.id, textoConTope(cuerpo.nombre, 80, "El nombre"), String(cuerpo.modo ?? "")));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar el concepto.") });
  }
});

app.delete("/api/conceptos-fabricacion/:id", async (req, res) => {
  try {
    await eliminarConceptoFabricacion(req.params.id);
    res.status(204).end();
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo eliminar el concepto.") });
  }
});

app.get("/api/presentaciones", async (_req, res) => {
  res.json({ presentaciones: await listarPresentaciones() });
});

app.post("/api/presentaciones", async (req, res) => {
  try {
    const cuerpo = req.body as { nombre?: string; cantidadDiscos?: number };
    res.status(201).json(await crearPresentacion(textoConTope(cuerpo.nombre, 80, "El nombre"), Number(cuerpo.cantidadDiscos)));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo dar de alta la presentación.") });
  }
});

app.patch("/api/presentaciones/:id", async (req, res) => {
  try {
    const cuerpo = req.body as { nombre?: string; cantidadDiscos?: number };
    res.json(await actualizarPresentacion(req.params.id, textoConTope(cuerpo.nombre, 80, "El nombre"), Number(cuerpo.cantidadDiscos)));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar la presentación.") });
  }
});

app.delete("/api/presentaciones/:id", async (req, res) => {
  try {
    await eliminarPresentacion(req.params.id);
    res.status(204).end();
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo eliminar la presentación.") });
  }
});

app.get("/api/productos/:id/fabricacion", async (req, res) => {
  await enviarDetalleFabricacion(res, req.params.id);
});

app.get("/api/productos/:id", async (req, res) => {
  const detalle = await detalleProducto(req.params.id);
  if (detalle) {
    res.json({ ...detalle, publicaciones: await enriquecerPublicaciones(detalle.publicaciones) });
    return;
  }
  if ((await origenDeProducto(req.params.id)) === "fabricacion") {
    res.status(404).json({ error: "Este producto es de fabricación propia.", origen: "fabricacion" });
    return;
  }
  res.status(404).json({ error: "No se encontró el producto." });
});

app.post("/api/presentaciones/:presentacionId/costos-fabricacion", async (req, res) => {
  try {
    await crearCostoFabricacion(req.params.presentacionId, costoFabricacionDesdeCuerpo(req.body as CostoFabricacionInput));
    res.status(201).json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar el concepto.") });
  }
});

app.patch("/api/costos-fabricacion/:id", async (req, res) => {
  try {
    await actualizarCostoFabricacion(req.params.id, costoFabricacionDesdeCuerpo(req.body as CostoFabricacionInput));
    res.json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar el concepto.") });
  }
});

app.delete("/api/costos-fabricacion/:id", async (req, res) => {
  try {
    await eliminarCostoFabricacion(req.params.id);
    res.json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo eliminar el concepto.") });
  }
});

app.patch("/api/productos/:id", (req, res, next) => {
  const tipo = String(req.headers["content-type"] ?? "");
  if (tipo.includes("multipart/form-data")) {
    imagenes.single("imagen")(req, res, next);
    return;
  }
  next();
}, async (req, res) => {
  let imagenNueva: string | null = null;
  try {
    const cuerpo = req.body as { nombre?: unknown; detalle?: unknown };
    if (req.file) imagenNueva = await subirImagen(req.file);
    const anterior = await actualizarProducto(req.params.id, {
      nombre: textoConTope(cuerpo.nombre, 120, "El nombre"),
      detalle: textoConTope(cuerpo.detalle, 500, "El detalle"),
      imagen: imagenNueva,
    });
    if (anterior && imagenNueva && anterior !== imagenNueva) await borrarImagen(anterior).catch(() => undefined);
    res.json({ ok: true });
  } catch (error) {
    if (imagenNueva) await borrarImagen(imagenNueva).catch(() => undefined);
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar el producto.") });
  }
});

app.post("/api/sistema/elegir-carpeta", async (req, res) => {
  const host = req.hostname;
  if (host !== "localhost" && host !== "127.0.0.1") {
    res.status(400).json({ error: "El explorador solo se abre con Alpodox en esta PC." });
    return;
  }
  try {
    const inicial = String((req.body as { carpeta?: unknown }).carpeta ?? "");
    const carpeta = await elegirCarpeta(inicial);
    res.json({ carpeta });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo abrir el explorador.") });
  }
});

app.delete("/api/productos/:id", async (req, res) => {
  try {
    const imagen = await eliminarProducto(req.params.id);
    if (imagen) await borrarImagen(imagen).catch(() => undefined);
    res.json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo eliminar el producto.") });
  }
});

function compraDesdeCuerpo(cuerpo: CompraInput): CompraInput {
  return {
    fecha: fechaValida(cuerpo.fecha, "Fecha"),
    proveedor: String(cuerpo.proveedor ?? "").trim(),
    unidadesPorPaquete: numero(cuerpo.unidadesPorPaquete, "Unidades por paquete"),
    cantidadPaquetes: numero(cuerpo.cantidadPaquetes, "Cantidad de paquetes"),
    costoPorPaquete: numero(cuerpo.costoPorPaquete, "Costo por paquete"),
  };
}

app.get("/api/gastos/categorias", async (_req, res) => {
  res.json({ categorias: await listarCategoriasGasto() });
});

app.post("/api/gastos/categorias", async (req, res) => {
  try {
    const nombre = textoConTope((req.body as { nombre?: string }).nombre, 80, "El nombre");
    res.status(201).json(await crearCategoriaGasto(nombre));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo dar de alta la categoría.") });
  }
});

app.patch("/api/gastos/categorias/:id", async (req, res) => {
  try {
    const nombre = textoConTope((req.body as { nombre?: string }).nombre, 80, "El nombre");
    res.json(await actualizarCategoriaGasto(req.params.id, nombre));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar la categoría.") });
  }
});

app.delete("/api/gastos/categorias/:id", async (req, res) => {
  try {
    await eliminarCategoriaGasto(req.params.id);
    res.status(204).end();
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo eliminar la categoría.") });
  }
});

app.get("/api/gastos/pagadores", async (_req, res) => {
  res.json({ pagadores: await listarPagadores() });
});

app.post("/api/gastos/pagadores", async (req, res) => {
  try {
    const nombre = textoConTope((req.body as { nombre?: string }).nombre, 80, "El nombre");
    res.status(201).json(await crearPagador(nombre));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo dar de alta el pagador.") });
  }
});

app.patch("/api/gastos/pagadores/:id", async (req, res) => {
  try {
    const nombre = textoConTope((req.body as { nombre?: string }).nombre, 80, "El nombre");
    res.json(await actualizarPagador(req.params.id, nombre));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar el pagador.") });
  }
});

app.delete("/api/gastos/pagadores/:id", async (req, res) => {
  try {
    await eliminarPagador(req.params.id);
    res.status(204).end();
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo eliminar el pagador.") });
  }
});

app.get("/api/proveedores", async (_req, res) => {
  res.json({ proveedores: await listarProveedoresResumen() });
});

app.delete("/api/proveedores/:id", async (req, res) => {
  try {
    await eliminarProveedor(req.params.id);
    res.status(204).end();
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo eliminar el proveedor.") });
  }
});

app.patch("/api/proveedores/:id/contacto", async (req, res) => {
  try {
    const cuerpo = req.body as Partial<ContactoProveedor>;
    res.json(await guardarContactoProveedor(req.params.id, {
      mail: textoConTope(cuerpo.mail, 200, "El mail") || null,
      telefono: textoConTope(cuerpo.telefono, 80, "El teléfono") || null,
      whatsapp: textoConTope(cuerpo.whatsapp, 80, "El WhatsApp") || null,
      montoMinimo: textoConTope(cuerpo.montoMinimo, 40, "El monto mínimo") || null,
      aceptaTarjeta: cuerpo.aceptaTarjeta ?? null,
      tiempoEnvio: textoConTope(cuerpo.tiempoEnvio, 80, "El tiempo de envío") || null,
      zona: textoConTope(cuerpo.zona, 120, "La zona") || null,
    }));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar el contacto.") });
  }
});

app.patch("/api/proveedores/:id", async (req, res) => {
  try {
    const nombre = textoConTope((req.body as { nombre?: string }).nombre, 80, "El nombre");
    res.json(await renombrarProveedor(req.params.id, nombre));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar el proveedor.") });
  }
});

app.post("/api/proveedores", async (req, res) => {
  try {
    const nombre = textoConTope((req.body as { nombre?: string }).nombre, 80, "El nombre");
    const proveedor = await crearProveedor(nombre);
    res.status(201).json(proveedor);
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo dar de alta el proveedor.") });
  }
});

app.get("/api/proveedores/:nombre", async (req, res) => {
  res.json(await vistaProveedor(decodeURIComponent(req.params.nombre)));
});

app.get("/api/proveedores/:nombre/productos", async (req, res) => {
  try {
    const productos = await catalogoCompraProveedor(decodeURIComponent(req.params.nombre));
    res.json({ productos });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudieron leer los productos.") });
  }
});

app.patch("/api/proveedores/:nombre/compras", async (req, res) => {
  try {
    const nombre = decodeURIComponent(req.params.nombre);
    const cuerpo = req.body as { fecha?: unknown; fechaNueva?: unknown };
    const fecha = fechaValida(cuerpo.fecha, "Fecha");
    const fechaNueva = fechaValida(cuerpo.fechaNueva, "Fecha nueva");
    await cambiarFechaCompraDia(nombre, fecha, fechaNueva);
    res.json(await vistaProveedor(nombre));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo cambiar la fecha.") });
  }
});

app.delete("/api/proveedores/:nombre/compras", async (req, res) => {
  try {
    const nombre = decodeURIComponent(req.params.nombre);
    const fecha = fechaValida(req.query.fecha, "Fecha");
    await eliminarDiaCompra(nombre, fecha);
    res.json(await vistaProveedor(nombre));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo eliminar la compra.") });
  }
});

app.patch("/api/proveedores/:nombre/envios", async (req, res) => {
  try {
    const nombre = decodeURIComponent(req.params.nombre);
    const cuerpo = req.body as { fecha?: unknown; costo?: unknown; descuento?: unknown };
    const fecha = fechaValida(cuerpo.fecha, "Fecha");
    const textoCosto = String(cuerpo.costo ?? "").trim();
    const textoDescuento = String(cuerpo.descuento ?? "").trim();
    const costo = textoCosto ? numeroNoNegativo(cuerpo.costo, "Envío") : 0;
    const descuento = textoDescuento ? numeroNoNegativo(cuerpo.descuento, "Descuento") : 0;
    await guardarEnvioCompra(nombre, fecha, costo, descuento);
    res.json(await vistaProveedor(nombre));
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar el envío.") });
  }
});

app.post("/api/proveedores/:nombre/facturas", facturasUpload.single("factura"), async (req, res) => {
  try {
    const nombre = decodeURIComponent(String(req.params.nombre));
    const fecha = fechaValida((req.body as { fecha?: unknown }).fecha, "Fecha");
    if (!req.file) throw new Error("Elegí un PDF o una imagen de la factura.");
    await guardarFacturaDia(nombre, fecha, req.file);
    res.status(204).end();
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar la factura.") });
  }
});

app.get("/api/proveedores/:nombre/facturas", async (req, res) => {
  try {
    const nombre = decodeURIComponent(String(req.params.nombre));
    const fecha = fechaValida(req.query.fecha, "Fecha");
    const factura = await leerFacturaDia(nombre, fecha);
    res.setHeader("Content-Type", factura.tipo);
    res.setHeader("Content-Disposition", `inline; filename="${factura.nombre.replace(/"/g, "")}"`);
    res.send(factura.datos);
  } catch (error) {
    res.status(404).json({ error: mensajeDeError(error, "No se pudo abrir la factura.") });
  }
});

app.post("/api/proveedores/:nombre/carrito", facturasUpload.single("carrito"), async (req, res) => {
  try {
    const nombre = decodeURIComponent(String(req.params.nombre));
    const fecha = fechaValida((req.body as { fecha?: unknown }).fecha, "Fecha");
    if (!req.file) throw new Error("Elegí una imagen del carrito.");
    await guardarCarritoDia(nombre, fecha, req.file);
    res.status(204).end();
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar la foto del carrito.") });
  }
});

app.get("/api/proveedores/:nombre/carrito", async (req, res) => {
  try {
    const nombre = decodeURIComponent(String(req.params.nombre));
    const fecha = fechaValida(req.query.fecha, "Fecha");
    const carrito = await leerCarritoDia(nombre, fecha);
    res.setHeader("Content-Type", carrito.tipo);
    res.setHeader("Content-Disposition", `inline; filename="${carrito.nombre.replace(/"/g, "")}"`);
    res.send(carrito.datos);
  } catch (error) {
    res.status(404).json({ error: mensajeDeError(error, "No se pudo abrir la foto del carrito.") });
  }
});

app.delete("/api/proveedores/:nombre/carrito", async (req, res) => {
  try {
    const nombre = decodeURIComponent(String(req.params.nombre));
    const fecha = fechaValida(req.query.fecha, "Fecha");
    await quitarCarritoDia(nombre, fecha);
    res.status(204).end();
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo quitar la foto del carrito.") });
  }
});

app.delete("/api/proveedores/:nombre/facturas", async (req, res) => {
  try {
    const nombre = decodeURIComponent(String(req.params.nombre));
    const fecha = fechaValida(req.query.fecha, "Fecha");
    await quitarFacturaDia(nombre, fecha);
    res.status(204).end();
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo quitar la factura.") });
  }
});

function gastoFabricacionDesdeCuerpo(cuerpo: InsumoCompraInput): InsumoCompraInput {
  const reparto = cuerpo.reparto === "prorrateo" ? "prorrateo" : "unidad";
  return {
    fecha: fechaValida(cuerpo.fecha, "Fecha"),
    proveedor: String(cuerpo.proveedor ?? "").trim(),
    nombre: String(cuerpo.nombre ?? ""),
    conceptoId: String(cuerpo.conceptoId ?? "").trim(),
    cantidad: numero(cuerpo.cantidad, "Cantidad"),
    costoTotal: numeroNoNegativo(cuerpo.costoTotal, "Costo total"),
    presentacionId: reparto === "unidad" ? String(cuerpo.presentacionId ?? "").trim() : null,
    productoId: String(cuerpo.productoId ?? "").trim() || null,
    reparto,
    baseEnvase: Boolean(cuerpo.baseEnvase),
  };
}

app.post("/api/gastos-fabricacion", async (req, res) => {
  try {
    await crearGastoFabricacion(gastoFabricacionDesdeCuerpo(req.body as InsumoCompraInput));
    res.status(201).json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar el gasto.") });
  }
});

app.patch("/api/gastos-fabricacion/:id", async (req, res) => {
  try {
    await actualizarGastoFabricacion(req.params.id, gastoFabricacionDesdeCuerpo(req.body as InsumoCompraInput));
    res.json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar el gasto.") });
  }
});

app.get("/api/facturas", async (_req, res) => {
  try {
    res.json(await listarFacturas());
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudieron leer las facturas.") });
  }
});

app.patch("/api/facturas/nombre", async (req, res) => {
  try {
    const cuerpo = req.body as { clase?: unknown; proveedor?: unknown; fecha?: unknown; id?: unknown; aNombreDe?: unknown };
    if (cuerpo.clase === "compra") {
      await guardarNombreFacturaCompra(String(cuerpo.proveedor ?? ""), String(cuerpo.fecha ?? ""), cuerpo.aNombreDe);
    } else if (cuerpo.clase === "fabricacion") {
      await guardarNombreFacturaFabricacion(String(cuerpo.id ?? ""), cuerpo.aNombreDe);
    } else {
      throw new Error("No se encontró la factura.");
    }
    res.json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar a nombre de quién es la factura.") });
  }
});

app.post("/api/gastos-fabricacion/:id/factura", facturasUpload.single("factura"), async (req, res) => {
  try {
    if (!req.file) throw new Error("Elegí un PDF o una imagen de la factura.");
    await guardarFacturaGastoFabricacion(String(req.params.id), req.file);
    res.status(204).end();
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar la factura.") });
  }
});

app.get("/api/gastos-fabricacion/:id/factura", async (req, res) => {
  try {
    const factura = await leerFacturaGastoFabricacion(String(req.params.id));
    res.setHeader("Content-Type", factura.tipo);
    res.setHeader("Content-Disposition", `inline; filename="${factura.nombre.replace(/"/g, "")}"`);
    res.send(factura.datos);
  } catch (error) {
    res.status(404).json({ error: mensajeDeError(error, "No se pudo abrir la factura.") });
  }
});

app.delete("/api/gastos-fabricacion/:id/factura", async (req, res) => {
  try {
    await quitarFacturaGastoFabricacion(String(req.params.id));
    res.status(204).end();
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo quitar la factura.") });
  }
});

app.delete("/api/gastos-fabricacion/:id", async (req, res) => {
  try {
    await eliminarGastoFabricacion(req.params.id);
    res.status(204).end();
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo eliminar el gasto.") });
  }
});

app.patch("/api/compras/:id", async (req, res) => {
  try {
    const productoId = await actualizarCompra(req.params.id, compraDesdeCuerpo(req.body as CompraInput));
    await enviarDetalleProducto(res, productoId);
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar la compra.") });
  }
});

app.delete("/api/compras/:id", async (req, res) => {
  try {
    const productoId = await eliminarCompra(req.params.id);
    await enviarDetalleProducto(res, productoId);
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo eliminar la compra.") });
  }
});

app.post("/api/productos/:id/compras", async (req, res) => {
  try {
    await agregarCompra(req.params.id, compraDesdeCuerpo(req.body as CompraInput));
    await enviarDetalleProducto(res, req.params.id, 201);
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar la compra.") });
  }
});

async function respuestaGastos() {
  const [gastos, recuperadoVentas, devoluciones] = await Promise.all([listarGastos(), recuperadoEnVentas(), listarTodasDevoluciones()]);
  return { gastos, recuperadoVentas, devoluciones };
}

function gastoDesdeCuerpo(cuerpo: GastoInput): GastoInput {
  const categoria = textoConTope(cuerpo.categoria, 80, "La categoría");
  const descripcion = textoConTope(cuerpo.descripcion, 300, "La descripción");
  if (!categoria) throw new Error("La categoría es obligatoria.");
  if (!descripcion) throw new Error("La descripción es obligatoria.");
  return {
    fecha: fechaValida(cuerpo.fecha, "Fecha"),
    categoria,
    descripcion,
    cantidad: numero(cuerpo.cantidad, "Cantidad"),
    precio: numero(cuerpo.precio, "Precio"),
    pagadoPor: String(cuerpo.pagadoPor ?? "").trim(),
  };
}

function publicacionDesdeCuerpo(cuerpo: PublicacionInput): PublicacionInput {
  const numeroPublicacion = String(cuerpo.numeroPublicacion ?? "").trim();
  if (!numeroPublicacion) throw new Error("Escribí el número de publicación.");
  return {
    cuenta: cuentaMl(cuerpo.cuenta, 0),
    numeroPublicacion,
    titulo: "",
    unidadesPorPaqueteVenta: packOpcional(cuerpo.unidadesPorPaqueteVenta, "Unidades por paquete de venta"),
    precioPublicado: 0,
    totalRecibido: 0,
  };
}

app.get("/api/gastos", async (_req, res) => {
  res.json(await respuestaGastos());
});

app.get("/api/devoluciones", async (_req, res) => {
  try {
    res.json({ devoluciones: await listarTodasDevoluciones() });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudieron leer las devoluciones.") });
  }
});

app.get("/api/gastos/:id/devoluciones", async (req, res) => {
  try {
    res.json({ devoluciones: await listarDevoluciones(req.params.id) });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudieron leer las devoluciones.") });
  }
});

function devolucionDesdeCuerpo(cuerpo: { fecha?: unknown; monto?: unknown; nota?: unknown; cuenta?: unknown }) {
  return {
    fecha: fechaValida(cuerpo.fecha, "Fecha"),
    monto: numeroNoNegativo(cuerpo.monto, "Monto"),
    nota: textoConTope(cuerpo.nota, 300, "La nota"),
    cuenta: String(cuerpo.cuenta ?? "").trim(),
  };
}

app.post("/api/gastos/:id/devoluciones", async (req, res) => {
  try {
    const datos = devolucionDesdeCuerpo(req.body as { fecha?: unknown; monto?: unknown; nota?: unknown });
    await crearDevolucion(req.params.id, datos.fecha, datos.monto, datos.nota, datos.cuenta);
    res.status(201).json({ ...(await respuestaGastos()), devolucionesDelGasto: await listarDevoluciones(req.params.id) });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar la devolución.") });
  }
});

app.patch("/api/gastos/:id/devoluciones/:devolucionId", async (req, res) => {
  try {
    const datos = devolucionDesdeCuerpo(req.body as { fecha?: unknown; monto?: unknown; nota?: unknown });
    await actualizarDevolucion(req.params.id, req.params.devolucionId, datos.fecha, datos.monto, datos.nota, datos.cuenta);
    res.json({ ...(await respuestaGastos()), devolucionesDelGasto: await listarDevoluciones(req.params.id) });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar la devolución.") });
  }
});

function gananciaDesdeCuerpo(cuerpo: { fecha?: unknown; persona?: unknown; monto?: unknown; cuenta?: unknown; nota?: unknown }): GananciaInput {
  return {
    fecha: fechaValida(cuerpo.fecha, "Fecha"),
    persona: String(cuerpo.persona ?? "").trim(),
    monto: numero(cuerpo.monto, "Monto"),
    cuenta: String(cuerpo.cuenta ?? "").trim(),
    nota: textoConTope(cuerpo.nota, 300, "La nota"),
  };
}

app.get("/api/ganancias", async (_req, res) => {
  try {
    res.json({ ganancias: await listarGanancias() });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudieron leer las ganancias.") });
  }
});

app.post("/api/ganancias", async (req, res) => {
  try {
    await crearGanancia(gananciaDesdeCuerpo(req.body as GananciaInput));
    res.status(201).json({ ganancias: await listarGanancias() });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar la ganancia.") });
  }
});

app.patch("/api/ganancias/:id", async (req, res) => {
  try {
    await actualizarGanancia(req.params.id, gananciaDesdeCuerpo(req.body as GananciaInput));
    res.json({ ganancias: await listarGanancias() });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar la ganancia.") });
  }
});

app.post("/api/gastos", async (req, res) => {
  try {
    await crearGasto(gastoDesdeCuerpo(req.body as GastoInput));
    res.status(201).json(await respuestaGastos());
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar el gasto.") });
  }
});

app.patch("/api/gastos/:id", async (req, res) => {
  try {
    await actualizarGasto(req.params.id, gastoDesdeCuerpo(req.body as GastoInput));
    res.json(await respuestaGastos());
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar el gasto.") });
  }
});

app.delete("/api/gastos/:id", async (req, res) => {
  try {
    await eliminarGasto(req.params.id);
    res.json(await respuestaGastos());
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo eliminar el gasto.") });
  }
});

app.post("/api/productos/:id/publicaciones", async (req, res) => {
  try {
    await agregarPublicacion(req.params.id, await completarPublicacion(publicacionDesdeCuerpo(req.body as PublicacionInput)));
    await enviarDetalleProducto(res, req.params.id, 201);
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar la publicación.") });
  }
});

app.patch("/api/publicaciones/:id", async (req, res) => {
  try {
    const productoId = await actualizarPublicacion(req.params.id, await completarPublicacion(publicacionDesdeCuerpo(req.body as PublicacionInput)));
    await enviarDetalleProducto(res, productoId);
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo guardar la publicación.") });
  }
});

app.delete("/api/publicaciones/:id", async (req, res) => {
  try {
    const productoId = await eliminarPublicacion(req.params.id);
    await enviarDetalleProducto(res, productoId);
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo eliminar la publicación.") });
  }
});

app.post("/api/etiquetas/recortar-carpeta", async (req, res) => {
  try {
    const archivos = await recortarCarpeta(String(req.body?.carpeta ?? ""));
    res.json({ archivos });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo recortar la carpeta.") });
  }
});

app.post("/api/videos/corregir-carpeta", async (req, res) => {
  try {
    const archivos = await corregirCarpeta(String(req.body?.carpeta ?? ""));
    res.json({ archivos });
  } catch (error) {
    res.status(400).json({ error: mensajeDeError(error, "No se pudo corregir la carpeta.") });
  }
});

app.post("/api/videos/corregir", subirVideo, async (req, res) => {
  const archivo = req.file;
  if (!archivo) {
    res.status(400).json({ error: "Elegí un video mp4." });
    return;
  }
  try {
    const resultado = await corregirResolucion(archivo.path);
    if (resultado.estado === "ya_servia") {
      rmSync(archivo.path, { force: true });
      res.json({ estado: "ya_servia" });
      return;
    }
    const contenido = readFileSync(resultado.temporal);
    rmSync(archivo.path, { force: true });
    rmSync(resultado.temporal, { force: true });
    res.setHeader("X-Alpodox-Video", "corregido");
    res.type("video/mp4");
    res.send(contenido);
  } catch (error) {
    rmSync(archivo.path, { force: true });
    res.status(400).json({ error: mensajeDeError(error, "No se pudo corregir el video.") });
  }
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
    res.status(400).json({ error: "El archivo pesa más de 4 MB." });
    return;
  }
  if (error instanceof SyntaxError) {
    res.status(400).json({ error: "El pedido no tiene un formato válido." });
    return;
  }
  console.error(error);
  res.status(500).json({ error: "Error inesperado en el servidor." });
});
