import { achicarImagen } from "./achicarImagen";

export type CuentaMl = "Alpodox" | "ALP";

export type OrigenProducto = "compra" | "fabricacion";

export type FilaDashboard = {
  productoId: string;
  nombre: string;
  detalle: string;
  proveedor: string;
  origen: OrigenProducto;
  imagen: string | null;
  numerosPublicacion: string;
  titulo: string;
  costoPorUnidad: number;
  costoPaqueteVenta: number;
  ganancia: number;
  relacion: number;
  faltaLeerAviso?: boolean;
  faltaPack?: boolean;
};

export type FilaCompraProveedor = {
  compraId: string;
  productoId: string;
  fecha: string;
  nombre: string;
  detalle: string;
  imagen: string | null;
  unidadesPorPaquete: number;
  cantidadPaquetes: number;
  costoPorPaquete: number;
  costoTotal: number;
  unidadesTotales: number;
  costoPorUnidad: number;
  paquetesPosibles: number | null;
  unidadesPorPaqueteVenta: number | null;
  costoBase: number | null;
  precioPublicado: number | null;
  totalRecibido: number | null;
  ganancia: number | null;
  origen: OrigenProducto;
  gastoFabricacion?: boolean;
  presentacionId?: string | null;
  baseEnvase?: boolean;
};

export type BloqueProveedor = {
  fecha: string;
  filas: FilaCompraProveedor[];
  envio: number;
  descuento: number;
  total: number;
  tieneFactura: boolean;
  nombreFactura: string | null;
  tieneCarrito: boolean;
  nombreCarrito: string | null;
};

export type VistaProveedor = {
  proveedor: string;
  bloques: BloqueProveedor[];
  cantidadCompras: number;
  totalInvertido: number;
};

export type CuentaResultado = CuentaMl | "Tienda Nube";

export type VentaResultado = {
  id: string;
  fecha: string;
  cuenta: CuentaResultado;
  producto: string;
  productoId: string | null;
  origen: OrigenProducto | null;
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

export type EstadoEnvioDia = "Pendiente" | "En camino" | "Entregado";
export type CuentaVentaDia = CuentaMl | "Tienda Nube";

export type VentaDia = {
  id: string;
  fecha: string;
  hora: string;
  cuenta: CuentaVentaDia;
  producto: string;
  productoId: string | null;
  origen: OrigenProducto | null;
  imagen: string | null;
  cantidad: number;
  envio: EstadoEnvioDia | null;
  full: boolean;
  sinCargar: boolean;
  etiqueta: string | null;
  claveEtiqueta: string | null;
};

export type FalloEtiquetaDia = {
  clave: string;
  motivo: string;
};

export type VentasDia = {
  fecha: string;
  avisos: string[];
  ventas: VentaDia[];
  cantidad: number;
  pendientes: number;
  enCaminoOEntregadas: number;
};

export type Estadisticas = {
  desde: string;
  hasta: string;
  cuenta: "todas" | CuentaResultado;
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

export type ResumenDashboard = {
  cantidadProductos: number;
  cantidadPublicaciones: number;
  cantidadPublicacionesAlpodox: number;
  cantidadPublicacionesAlp: number;
  totalInvertido: number;
  filas: FilaDashboard[];
  proveedores: string[];
  pagina: number;
  porPagina: number;
  totalFiltrado: number;
};

export type FilaCompra = {
  id: string;
  fecha: string;
  proveedor: string;
  unidadesPorPaquete: number;
  cantidadPaquetes: number;
  costoPorPaquete: number;
  costoTotal: number;
  unidadesTotales: number;
  costoPorUnidad: number;
};

export type FilaPublicacionDetalle = {
  id: string;
  cuenta: CuentaMl;
  numeroPublicacion: string | null;
  titulo: string;
  unidadesPorPaqueteVenta: number;
  precioPublicado: number;
  totalRecibido: number;
  ganancia: number;
  relacion: number;
  precioLeido?: number | null;
  stockAviso?: number | null;
  packsVendidos?: number | null;
  recibidoLeido?: number | null;
  permalinkLeido?: string | null;
  estadoLeido?: string | null;
};

export type DetalleProducto = {
  id: string;
  nombre: string;
  detalle: string;
  imagen: string | null;
  origen?: OrigenProducto;
  compras: FilaCompra[];
  publicaciones: FilaPublicacionDetalle[];
  unidadesTotales: number;
  totalInvertido: number;
  costoPaqueteVenta: number;
  paquetesAVender: number | null;
};

export type Presentacion = {
  id: string;
  nombre: string;
  cantidadDiscos: number;
};

export type CostoFabricacion = {
  id: string;
  presentacionId: string;
  concepto: string;
  costo: number;
  calculado?: boolean;
};

export type ModoConceptoFabricacion = "prorrateo" | "envase" | "pote";

export type ConceptoFabricacion = {
  id: string;
  nombre: string;
  modo: ModoConceptoFabricacion;
};

export type GastoFabricacion = {
  id: string;
  fecha: string;
  proveedor: string;
  conceptoId: string;
  concepto: string;
  cantidad: number;
  costoTotal: number;
  presentacionId: string | null;
  presentacionNombre: string | null;
  reparto: "unidad" | "prorrateo";
  baseEnvase: boolean;
  costoPorUnidad: number;
  tieneFactura: boolean;
  nombreFactura: string | null;
};

export type FacturaAdjunta = {
  id: string;
  clase: "compra" | "fabricacion";
  fecha: string;
  proveedor: string;
  detalle: string;
  total: number;
  aNombreDe: string | null;
  tieneFactura: boolean;
  nombreFactura: string | null;
  tieneCarrito: boolean;
  nombreCarrito: string | null;
};

export type DetalleFabricacion = {
  id: string;
  nombre: string;
  detalle: string;
  imagen: string | null;
  origen: "fabricacion";
  disco: boolean;
  grano: number | null;
  diametroMm: number | null;
  presentacion: Presentacion | null;
  costoFabricacion: number;
  costoPorUnidad: number;
  costos: CostoFabricacion[];
  gastos: GastoFabricacion[];
  publicaciones: FilaPublicacionDetalle[];
};

export type Gasto = {
  id: string;
  fecha: string;
  categoria: string;
  descripcion: string;
  cantidad: number;
  precio: number;
  pagadoPor: string;
  total: number;
  proveedorId: string | null;
  proveedor: string | null;
  deInsumo?: boolean;
  devuelto: number;
};

export type Devolucion = {
  id: string;
  fecha: string;
  monto: number;
  nota: string;
  cuenta: string | null;
};

export type DevolucionConsulta = Devolucion & {
  gastoId: string;
  fechaGasto: string;
  descripcion: string;
  pagadoPor: string;
  total: number;
};

export const DESDE_DEVOLUCION = "2026-12-10";

export const CAJAS_PAGADORAS = ["Alpodox", "ALP", "Tienda Nube"] as const;

export const SOCIOS_GANANCIA = ["Cecilia", "Ricardo", "Leandro"] as const;

export type Ganancia = {
  id: string;
  fecha: string;
  persona: string;
  monto: number;
  cuenta: string;
  nota: string;
};

export type GananciaForm = {
  fecha: string;
  persona: string;
  monto: string;
  cuenta: string;
  nota: string;
};

export function esCajaPagadora(nombre: string): boolean {
  const clave = nombre.trim();
  return CAJAS_PAGADORAS.some((caja) => caja === clave);
}

export function generaDeuda(gasto: Pick<Gasto, "fecha" | "pagadoPor">): boolean {
  return gasto.fecha >= DESDE_DEVOLUCION && !esCajaPagadora(gasto.pagadoPor);
}

export function pendienteDevolver(gasto: Pick<Gasto, "fecha" | "total" | "devuelto" | "pagadoPor">): number {
  if (!generaDeuda(gasto)) return 0;
  return Math.max(0, Number(gasto.total) - Number(gasto.devuelto));
}

export function yaPagado(gasto: Pick<Gasto, "fecha" | "total" | "devuelto" | "pagadoPor">): boolean {
  return generaDeuda(gasto) && pendienteDevolver(gasto) <= 0.009;
}

export function textoADevolver(gasto: Pick<Gasto, "fecha" | "total" | "devuelto" | "pagadoPor">): string {
  if (!generaDeuda(gasto)) return "";
  if (yaPagado(gasto)) return "Ya pagado";
  return moneda(pendienteDevolver(gasto));
}

export type Proveedor = {
  id: string;
  nombre: string;
  mail?: string | null;
  telefono?: string | null;
  whatsapp?: string | null;
  montoMinimo?: string | null;
  aceptaTarjeta?: boolean | null;
  tiempoEnvio?: string | null;
  zona?: string | null;
};

export type ContactoProveedor = {
  mail: string;
  telefono: string;
  whatsapp: string;
  montoMinimo: string;
  aceptaTarjeta: boolean | null;
  tiempoEnvio: string;
  zona: string;
};

export type ProveedorResumen = Proveedor & {
  cantidadCompras: number;
  totalInvertido: number;
};

export type ProductoParaCompra = {
  id: string;
  nombre: string;
  detalle: string;
  imagen: string | null;
  origen: OrigenProducto;
  compradoAqui: boolean;
  unidadesPorPaquete: number | null;
};

export type CompraForm = {
  fecha: string;
  proveedor: string;
  unidadesPorPaquete: string;
  cantidadPaquetes: string;
  costoPorPaquete: string;
};

export type PublicacionForm = {
  cuenta: CuentaMl;
  numeroPublicacion: string;
  unidadesPorPaqueteVenta: string;
};

const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 });
const numero = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

export const EVENTO_SESION_VENCIDA = "alpodox:sesion-vencida";

async function pedir(ruta: string, init?: RequestInit): Promise<Response> {
  let respuesta: Response;
  try {
    respuesta = await fetch(ruta, init);
  } catch {
    throw new Error("No se pudo conectar. Si es una foto, probá de nuevo; si es un PDF, tiene que pesar menos de 4 MB.");
  }
  if (respuesta.status === 401) window.dispatchEvent(new Event(EVENTO_SESION_VENCIDA));
  return respuesta;
}

const LIMITE_PDF = 4 * 1024 * 1024;

function esImagenFactura(archivo: File): boolean {
  if (archivo.type.startsWith("image/")) return true;
  return /\.(heic|heif)$/i.test(archivo.name);
}

async function archivoFactura(archivo: File): Promise<File> {
  if (esImagenFactura(archivo)) return achicarImagen(archivo);
  if (archivo.size > LIMITE_PDF) throw new Error("El PDF pesa más de 4 MB.");
  return archivo;
}

export async function haySesion(): Promise<boolean> {
  const respuesta = await fetch("/api/sesion");
  if (!respuesta.ok) return false;
  const cuerpo = (await respuesta.json()) as { activa?: boolean };
  return cuerpo.activa === true;
}

export async function iniciarSesion(clave: string): Promise<void> {
  const respuesta = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clave }),
  });
  let cuerpo: { error?: string } = {};
  try {
    cuerpo = (await respuesta.json()) as { error?: string };
  } catch {
    throw new Error("No se pudo iniciar sesión.");
  }
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo iniciar sesión.");
}

export async function cerrarSesion(): Promise<void> {
  await fetch("/api/logout", { method: "POST" });
}

export function moneda(valor: number): string {
  return pesos.format(valor);
}

function partesMonto(texto: string): { entero: string; decimales: string | null } {
  const limpio = texto.replace(/\$/g, "").replace(/[\s\u00a0]/g, "").replace(/\./g, "");
  const coma = limpio.indexOf(",");
  if (coma === -1) return { entero: limpio.replace(/\D/g, ""), decimales: null };
  return {
    entero: limpio.slice(0, coma).replace(/\D/g, ""),
    decimales: limpio.slice(coma + 1).replace(/\D/g, "").slice(0, 2),
  };
}

export function parsearMonto(texto: string): number | null {
  const limpio = texto.replace(/\$/g, "").replace(/[\s\u00a0]/g, "").trim();
  if (!limpio) return null;
  let normal = limpio;
  if (normal.includes(",")) normal = normal.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(normal)) normal = normal.replace(/\./g, "");
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}

export function formatearMontoEnCurso(texto: string): string {
  if (!texto.trim()) return "";
  const { entero, decimales } = partesMonto(texto);
  if (!entero && decimales == null) return "";
  const enteroNorm = (entero.replace(/^0+(?=\d)/, "") || "0");
  const miles = enteroNorm.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  if (decimales == null) return `$ ${miles}`;
  return `$ ${miles},${decimales}`;
}

export function formatearMontoFinal(texto: string): string {
  const n = parsearMonto(texto);
  if (n == null) return texto.trim() ? texto : "";
  return moneda(n);
}

export function cantidad(valor: number): string {
  return numero.format(valor);
}

export function claseRelacion(valor: number): "numero-positivo" | "numero-negativo" {
  return valor > 0 ? "numero-positivo" : "numero-negativo";
}

function normalizarFilaDashboard(fila: FilaDashboard): FilaDashboard {
  const proveedor = fila.proveedor?.trim() || "Sin asignar";
  const origen: OrigenProducto = fila.origen === "fabricacion" ? "fabricacion" : "compra";
  const costoPaqueteVenta =
    typeof fila.costoPaqueteVenta === "number" && Number.isFinite(fila.costoPaqueteVenta)
      ? fila.costoPaqueteVenta
      : fila.costoPorUnidad;
  return { ...fila, proveedor, origen, numerosPublicacion: fila.numerosPublicacion || "—", costoPaqueteVenta };
}

function normalizarDetalleFabricacion(cuerpo: DetalleFabricacion): DetalleFabricacion {
  if (!cuerpo.id || cuerpo.origen !== "fabricacion" || !Array.isArray(cuerpo.costos) || !Array.isArray(cuerpo.publicaciones)) {
    throw new Error("La API devolvió un producto incompleto. Reiniciá el servidor (npm run dev).");
  }
  return {
    ...cuerpo,
    gastos: Array.isArray(cuerpo.gastos) ? cuerpo.gastos : [],
    publicaciones: cuerpo.publicaciones.map((fila) => ({
      ...fila,
      cuenta: fila.cuenta === "ALP" ? "ALP" : "Alpodox",
    })),
  };
}

export async function obtenerVentasDia(): Promise<VentasDia> {
  const respuesta = await pedir("/api/ventas-dia");
  const cuerpo = (await respuesta.json()) as VentasDia & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudieron leer las ventas del día.");
  return {
    ...cuerpo,
    avisos: Array.isArray(cuerpo.avisos) ? cuerpo.avisos : [],
    ventas: Array.isArray(cuerpo.ventas) ? cuerpo.ventas : [],
  };
}

function fallosDe(valor: unknown): FalloEtiquetaDia[] {
  if (!Array.isArray(valor)) return [];
  return valor.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const fila = item as { clave?: unknown; motivo?: unknown };
    const clave = String(fila.clave ?? "");
    const motivo = String(fila.motivo ?? "");
    return clave && motivo ? [{ clave, motivo }] : [];
  });
}

export async function descargarEtiquetasDia(): Promise<{ avisos: string[]; fallos: FalloEtiquetaDia[]; cantidad: number }> {
  const respuesta = await pedir("/api/ventas-dia/etiquetas");
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json().catch(() => null)) as { error?: string; fallos?: unknown } | null;
    const error = new Error(cuerpo?.error ?? "No se pudieron bajar las etiquetas del día.") as Error & { fallos?: FalloEtiquetaDia[] };
    error.fallos = fallosDe(cuerpo?.fallos);
    throw error;
  }
  const blob = await respuesta.blob();
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  const fecha = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
  enlace.href = url;
  enlace.download = `etiquetas-${fecha}.pdf`;
  enlace.click();
  URL.revokeObjectURL(url);
  let avisos: string[] = [];
  let fallos: FalloEtiquetaDia[] = [];
  try {
    const crudo = respuesta.headers.get("X-Etiquetas-Avisos");
    const leidos = crudo ? JSON.parse(decodeURIComponent(crudo)) as unknown : [];
    if (Array.isArray(leidos)) avisos = leidos.map(String);
  } catch {
    avisos = [];
  }
  try {
    const crudo = respuesta.headers.get("X-Etiquetas-Fallos");
    fallos = fallosDe(crudo ? JSON.parse(decodeURIComponent(crudo)) as unknown : []);
  } catch {
    fallos = [];
  }
  return { avisos, fallos, cantidad: Number(respuesta.headers.get("X-Etiquetas-Cantidad") ?? 0) };
}

export async function obtenerEstadisticas(filtro: { desde: string; hasta: string; cuenta: Estadisticas["cuenta"] }): Promise<Estadisticas> {
  const query = new URLSearchParams({ desde: filtro.desde, hasta: filtro.hasta, cuenta: filtro.cuenta });
  const respuesta = await pedir(`/api/estadisticas?${query}`);
  const cuerpo = (await respuesta.json()) as Estadisticas & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo leer el resultado de las ventas.");
  return {
    ...cuerpo,
    avisos: Array.isArray(cuerpo.avisos) ? cuerpo.avisos : [],
    cuentas: Array.isArray(cuerpo.cuentas) ? cuerpo.cuentas : [],
    ventas: Array.isArray(cuerpo.ventas) ? cuerpo.ventas : [],
  };
}

export async function obtenerDashboard(opciones: { pagina?: number; nombre?: string; numero?: string; proveedor?: string; orden?: string; dir?: string } = {}): Promise<ResumenDashboard> {
  const query = new URLSearchParams({
    pagina: String(opciones.pagina && opciones.pagina > 0 ? opciones.pagina : 1),
    nombre: opciones.nombre ?? "",
    numero: opciones.numero ?? "",
    proveedor: opciones.proveedor ?? "",
    orden: opciones.orden ?? "",
    dir: opciones.dir ?? "",
  });
  const respuesta = await pedir(`/api/dashboard?${query}`);
  if (!respuesta.ok) throw new Error("No se pudo leer el tablero.");
  const cuerpo = (await respuesta.json()) as ResumenDashboard;
  const filas = Array.isArray(cuerpo.filas) ? cuerpo.filas.map(normalizarFilaDashboard) : [];
  return {
    ...cuerpo,
    filas,
    pagina: typeof cuerpo.pagina === "number" && cuerpo.pagina > 0 ? cuerpo.pagina : 1,
    porPagina: typeof cuerpo.porPagina === "number" && cuerpo.porPagina > 0 ? cuerpo.porPagina : 20,
    totalFiltrado: typeof cuerpo.totalFiltrado === "number" ? cuerpo.totalFiltrado : filas.length,
  };
}

function normalizarDetalleProducto(cuerpo: DetalleProducto): DetalleProducto {
  if (!cuerpo.id || !Array.isArray(cuerpo.compras) || !Array.isArray(cuerpo.publicaciones)) {
    throw new Error("La API devolvió un producto incompleto. Reiniciá el servidor (npm run dev).");
  }
  const paquetesAVender =
    typeof cuerpo.paquetesAVender === "number" && Number.isFinite(cuerpo.paquetesAVender)
      ? cuerpo.paquetesAVender
      : null;
  return {
    ...cuerpo,
    compras: cuerpo.compras,
    publicaciones: cuerpo.publicaciones.map((fila) => ({
      ...fila,
      cuenta: fila.cuenta === "ALP" ? "ALP" : "Alpodox",
    })),
    paquetesAVender,
  };
}

async function detalleDesdeRespuesta(
  respuesta: Response,
  mensajeError: string,
  productoIdFallback?: string,
): Promise<DetalleProducto> {
  const cuerpo = (await respuesta.json()) as DetalleProducto & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? mensajeError);
  try {
    return normalizarDetalleProducto(cuerpo);
  } catch {
    if (productoIdFallback) return obtenerProducto(productoIdFallback);
    throw new Error("La API devolvió un producto incompleto. Reiniciá el servidor (npm run dev).");
  }
}

export async function actualizarPublicacion(
  id: string,
  publicacion: PublicacionForm,
  productoId?: string,
): Promise<DetalleProducto> {
  const respuesta = await pedir(`/api/publicaciones/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(publicacion),
  });
  return detalleDesdeRespuesta(respuesta, "No se pudo guardar la publicación.", productoId);
}

export async function eliminarPublicacion(id: string, productoId?: string): Promise<DetalleProducto> {
  const respuesta = await pedir(`/api/publicaciones/${id}`, { method: "DELETE" });
  return detalleDesdeRespuesta(respuesta, "No se pudo eliminar la publicación.", productoId);
}

export async function obtenerProducto(id: string): Promise<DetalleProducto> {
  const respuesta = await pedir(`/api/productos/${id}`);
  const cuerpo = (await respuesta.json()) as DetalleProducto & { error?: string; origen?: string };
  if (!respuesta.ok) {
    if (cuerpo.origen === "fabricacion") {
      throw new Error("fabricacion");
    }
    throw new Error(cuerpo.error ?? "No se pudo leer el producto.");
  }
  return normalizarDetalleProducto(cuerpo);
}

export async function obtenerFabricacion(id: string): Promise<DetalleFabricacion> {
  const respuesta = await pedir(`/api/productos/${id}/fabricacion`);
  const cuerpo = (await respuesta.json()) as DetalleFabricacion & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo leer el producto.");
  return normalizarDetalleFabricacion(cuerpo);
}

export async function listarPresentaciones(): Promise<Presentacion[]> {
  const respuesta = await pedir("/api/presentaciones");
  if (!respuesta.ok) throw new Error("No se pudieron leer los envases.");
  const cuerpo = (await respuesta.json()) as { presentaciones: Presentacion[] };
  return cuerpo.presentaciones ?? [];
}

export async function crearPresentacion(nombre: string, cantidadDiscos: number): Promise<Presentacion> {
  const respuesta = await pedir("/api/presentaciones", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre, cantidadDiscos }),
  });
  const cuerpo = (await respuesta.json()) as Presentacion & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo dar de alta la presentación.");
  return cuerpo;
}

export async function actualizarPresentacion(id: string, nombre: string, cantidadDiscos: number): Promise<Presentacion> {
  const respuesta = await pedir(`/api/presentaciones/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre, cantidadDiscos }),
  });
  const cuerpo = (await respuesta.json()) as Presentacion & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar la presentación.");
  return cuerpo;
}

export async function eliminarPresentacion(id: string): Promise<void> {
  const respuesta = await pedir(`/api/presentaciones/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json()) as { error?: string };
    throw new Error(cuerpo.error ?? "No se pudo eliminar la presentación.");
  }
}

async function fabricacionDesdeRespuesta(
  respuesta: Response,
  mensajeError: string,
  productoIdFallback?: string,
): Promise<DetalleFabricacion> {
  const cuerpo = (await respuesta.json()) as DetalleFabricacion & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? mensajeError);
  try {
    return normalizarDetalleFabricacion(cuerpo);
  } catch {
    if (productoIdFallback) return obtenerFabricacion(productoIdFallback);
    throw new Error("La API devolvió un producto incompleto. Reiniciá el servidor (npm run dev).");
  }
}

export async function agregarPublicacionFabricacion(id: string, publicacion: PublicacionForm): Promise<DetalleFabricacion> {
  const respuesta = await pedir(`/api/productos/${id}/publicaciones`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(publicacion),
  });
  return fabricacionDesdeRespuesta(respuesta, "No se pudo guardar la publicación.", id);
}

export async function actualizarPublicacionFabricacion(
  id: string,
  publicacion: PublicacionForm,
  productoId?: string,
): Promise<DetalleFabricacion> {
  const respuesta = await pedir(`/api/publicaciones/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(publicacion),
  });
  return fabricacionDesdeRespuesta(respuesta, "No se pudo guardar la publicación.", productoId);
}

export async function eliminarPublicacionFabricacion(id: string, productoId?: string): Promise<DetalleFabricacion> {
  const respuesta = await pedir(`/api/publicaciones/${id}`, { method: "DELETE" });
  return fabricacionDesdeRespuesta(respuesta, "No se pudo eliminar la publicación.", productoId);
}

export async function crearCostoFabricacion(
  presentacionId: string,
  datos: { concepto: string; costo: string },
): Promise<void> {
  const respuesta = await pedir(`/api/presentaciones/${presentacionId}/costos-fabricacion`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  });
  const cuerpo = (await respuesta.json()) as { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar el concepto.");
}

export async function actualizarCostoFabricacion(
  id: string,
  datos: { concepto: string; costo: string },
): Promise<void> {
  const respuesta = await pedir(`/api/costos-fabricacion/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  });
  const cuerpo = (await respuesta.json()) as { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar el concepto.");
}

export async function eliminarCostoFabricacion(id: string): Promise<void> {
  const respuesta = await pedir(`/api/costos-fabricacion/${id}`, { method: "DELETE" });
  const cuerpo = (await respuesta.json()) as { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo eliminar el concepto.");
}

export async function listarProveedores(): Promise<ProveedorResumen[]> {
  const respuesta = await pedir("/api/proveedores");
  if (!respuesta.ok) throw new Error("No se pudo leer el catálogo de proveedores.");
  const cuerpo = (await respuesta.json()) as { proveedores: ProveedorResumen[] };
  return cuerpo.proveedores ?? [];
}

export type ItemCatalogo = { id: string; nombre: string };

export async function listarCategoriasGasto(): Promise<ItemCatalogo[]> {
  const respuesta = await pedir("/api/gastos/categorias");
  if (!respuesta.ok) throw new Error("No se pudo leer el catálogo de categorías.");
  const cuerpo = (await respuesta.json()) as { categorias: ItemCatalogo[] };
  return cuerpo.categorias ?? [];
}

export async function actualizarCategoriaGasto(id: string, nombre: string): Promise<ItemCatalogo> {
  const respuesta = await pedir(`/api/gastos/categorias/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre }),
  });
  const cuerpo = (await respuesta.json()) as ItemCatalogo & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar la categoría.");
  return cuerpo;
}

export async function eliminarCategoriaGasto(id: string): Promise<void> {
  const respuesta = await pedir(`/api/gastos/categorias/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json()) as { error?: string };
    throw new Error(cuerpo.error ?? "No se pudo eliminar la categoría.");
  }
}

export async function crearCategoriaGasto(nombre: string): Promise<ItemCatalogo> {
  const respuesta = await pedir("/api/gastos/categorias", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre }),
  });
  const cuerpo = (await respuesta.json()) as ItemCatalogo & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo dar de alta la categoría.");
  return cuerpo;
}

export async function listarPagadores(): Promise<ItemCatalogo[]> {
  const respuesta = await pedir("/api/gastos/pagadores");
  if (!respuesta.ok) throw new Error("No se pudo leer el catálogo de pagadores.");
  const cuerpo = (await respuesta.json()) as { pagadores: ItemCatalogo[] };
  return cuerpo.pagadores ?? [];
}

export async function actualizarPagador(id: string, nombre: string): Promise<ItemCatalogo> {
  const respuesta = await pedir(`/api/gastos/pagadores/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre }),
  });
  const cuerpo = (await respuesta.json()) as ItemCatalogo & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar el pagador.");
  return cuerpo;
}

export async function eliminarPagador(id: string): Promise<void> {
  const respuesta = await pedir(`/api/gastos/pagadores/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json()) as { error?: string };
    throw new Error(cuerpo.error ?? "No se pudo eliminar el pagador.");
  }
}

export async function crearPagador(nombre: string): Promise<ItemCatalogo> {
  const respuesta = await pedir("/api/gastos/pagadores", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre }),
  });
  const cuerpo = (await respuesta.json()) as ItemCatalogo & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo dar de alta el pagador.");
  return cuerpo;
}

export async function elegirCarpeta(carpeta: string): Promise<string> {
  const respuesta = await pedir("/api/sistema/elegir-carpeta", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ carpeta }),
  });
  const cuerpo = (await respuesta.json()) as { carpeta?: string; error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo abrir el explorador.");
  return cuerpo.carpeta ?? "";
}

export async function eliminarProveedor(id: string): Promise<void> {
  const respuesta = await pedir(`/api/proveedores/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json()) as { error?: string };
    throw new Error(cuerpo.error ?? "No se pudo eliminar el proveedor.");
  }
}

export async function renombrarProveedor(id: string, nombre: string): Promise<Proveedor> {
  const respuesta = await pedir(`/api/proveedores/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre }),
  });
  const cuerpo = (await respuesta.json()) as Proveedor & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar el proveedor.");
  return cuerpo;
}

export async function guardarContactoProveedor(id: string, contacto: ContactoProveedor): Promise<Proveedor> {
  const respuesta = await pedir(`/api/proveedores/${encodeURIComponent(id)}/contacto`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(contacto),
  });
  const cuerpo = (await respuesta.json()) as Proveedor & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar el contacto.");
  return cuerpo;
}

export async function crearProveedor(nombre: string): Promise<Proveedor> {
  const respuesta = await pedir("/api/proveedores", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre }),
  });
  const cuerpo = (await respuesta.json()) as Proveedor & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo dar de alta el proveedor.");
  return cuerpo;
}

export async function catalogoCompraProveedor(nombre: string): Promise<ProductoParaCompra[]> {
  const respuesta = await pedir(`/api/proveedores/${encodeURIComponent(nombre)}/productos`);
  const cuerpo = (await respuesta.json()) as { productos?: ProductoParaCompra[]; error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudieron leer los productos.");
  return cuerpo.productos ?? [];
}

export type GastoFabricacionForm = {
  fecha: string;
  proveedor: string;
  nombre: string;
  conceptoId?: string;
  cantidad: string;
  costoTotal: string;
  presentacionId: string;
  productoId?: string;
  baseEnvase: boolean;
};

export async function listarConceptosFabricacion(): Promise<ConceptoFabricacion[]> {
  const respuesta = await pedir("/api/conceptos-fabricacion");
  if (!respuesta.ok) throw new Error("No se pudo leer el catálogo de conceptos.");
  const cuerpo = (await respuesta.json()) as { conceptos: ConceptoFabricacion[] };
  return cuerpo.conceptos ?? [];
}

export async function crearConceptoFabricacion(nombre: string, modo: ModoConceptoFabricacion): Promise<ConceptoFabricacion> {
  const respuesta = await pedir("/api/conceptos-fabricacion", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre, modo }),
  });
  const cuerpo = (await respuesta.json()) as ConceptoFabricacion & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo dar de alta el concepto.");
  return cuerpo;
}

export async function actualizarConceptoFabricacion(id: string, nombre: string, modo: ModoConceptoFabricacion): Promise<ConceptoFabricacion> {
  const respuesta = await pedir(`/api/conceptos-fabricacion/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre, modo }),
  });
  const cuerpo = (await respuesta.json()) as ConceptoFabricacion & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar el concepto.");
  return cuerpo;
}

export async function eliminarConceptoFabricacion(id: string): Promise<void> {
  const respuesta = await pedir(`/api/conceptos-fabricacion/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json()) as { error?: string };
    throw new Error(cuerpo.error ?? "No se pudo eliminar el concepto.");
  }
}

async function guardarGastoFabricacion(ruta: string, method: "POST" | "PATCH", datos: GastoFabricacionForm): Promise<void> {
  const respuesta = await pedir(ruta, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...datos,
      reparto: datos.productoId || datos.presentacionId ? "unidad" : "prorrateo",
    }),
  });
  if (respuesta.status === 204) return;
  const cuerpo = (await respuesta.json()) as { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar el gasto.");
}

export async function crearGastoFabricacion(datos: GastoFabricacionForm): Promise<void> {
  await guardarGastoFabricacion("/api/gastos-fabricacion", "POST", datos);
}

export async function actualizarGastoFabricacion(id: string, datos: GastoFabricacionForm): Promise<void> {
  await guardarGastoFabricacion(`/api/gastos-fabricacion/${id}`, "PATCH", datos);
}

export async function eliminarGastoFabricacion(id: string): Promise<void> {
  const respuesta = await pedir(`/api/gastos-fabricacion/${id}`, { method: "DELETE" });
  if (respuesta.status === 204) return;
  const cuerpo = (await respuesta.json()) as { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo eliminar el gasto.");
}

export async function cambiarFechaCompraDia(nombre: string, fecha: string, fechaNueva: string): Promise<VistaProveedor> {
  const respuesta = await pedir(`/api/proveedores/${encodeURIComponent(nombre)}/compras`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fecha, fechaNueva }),
  });
  const cuerpo = (await respuesta.json()) as VistaProveedor & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo cambiar la fecha.");
  return cuerpo;
}

export async function eliminarDiaCompra(nombre: string, fecha: string): Promise<VistaProveedor> {
  const respuesta = await pedir(`/api/proveedores/${encodeURIComponent(nombre)}/compras?fecha=${encodeURIComponent(fecha)}`, { method: "DELETE" });
  const cuerpo = (await respuesta.json()) as VistaProveedor & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo eliminar la compra.");
  return cuerpo;
}

export async function obtenerProveedor(nombre: string): Promise<VistaProveedor> {
  const respuesta = await pedir(`/api/proveedores/${encodeURIComponent(nombre)}`);
  if (!respuesta.ok) throw new Error("No se pudieron leer las compras del proveedor.");
  return respuesta.json();
}

export async function guardarEnvioCompra(
  nombre: string,
  fecha: string,
  costo: string,
  descuento: string,
): Promise<VistaProveedor> {
  const respuesta = await pedir(`/api/proveedores/${encodeURIComponent(nombre)}/envios`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fecha, costo, descuento }),
  });
  const cuerpo = (await respuesta.json()) as VistaProveedor & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar el envío.");
  return cuerpo;
}

export async function actualizarCompra(id: string, compra: CompraForm, productoId?: string): Promise<DetalleProducto> {
  const respuesta = await pedir(`/api/compras/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(compra),
  });
  return detalleDesdeRespuesta(respuesta, "No se pudo guardar la compra.", productoId);
}

export async function eliminarCompra(id: string, productoId?: string): Promise<DetalleProducto> {
  const respuesta = await pedir(`/api/compras/${id}`, { method: "DELETE" });
  return detalleDesdeRespuesta(respuesta, "No se pudo eliminar la compra.", productoId);
}

export function urlCarritoDia(nombre: string, fecha: string): string {
  return `/api/proveedores/${encodeURIComponent(nombre)}/carrito?fecha=${encodeURIComponent(fecha)}`;
}

export async function subirCarritoDia(nombre: string, fecha: string, archivo: File): Promise<void> {
  const form = new FormData();
  form.set("fecha", fecha);
  form.set("carrito", await achicarImagen(archivo));
  const respuesta = await pedir(`/api/proveedores/${encodeURIComponent(nombre)}/carrito`, { method: "POST", body: form });
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json()) as { error?: string };
    throw new Error(cuerpo.error ?? "No se pudo guardar la foto del carrito.");
  }
}

export async function quitarCarritoDia(nombre: string, fecha: string): Promise<void> {
  const respuesta = await pedir(`/api/proveedores/${encodeURIComponent(nombre)}/carrito?fecha=${encodeURIComponent(fecha)}`, { method: "DELETE" });
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json()) as { error?: string };
    throw new Error(cuerpo.error ?? "No se pudo quitar la foto del carrito.");
  }
}

export function urlFacturaDia(nombre: string, fecha: string): string {
  return `/api/proveedores/${encodeURIComponent(nombre)}/facturas?fecha=${encodeURIComponent(fecha)}`;
}

export async function subirFacturaDia(nombre: string, fecha: string, archivo: File): Promise<void> {
  const form = new FormData();
  form.set("fecha", fecha);
  form.set("factura", await archivoFactura(archivo));
  const respuesta = await pedir(`/api/proveedores/${encodeURIComponent(nombre)}/facturas`, { method: "POST", body: form });
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json()) as { error?: string };
    throw new Error(cuerpo.error ?? "No se pudo guardar la factura.");
  }
}

export function urlFacturaGastoFabricacion(id: string): string {
  return `/api/gastos-fabricacion/${encodeURIComponent(id)}/factura`;
}

export async function subirFacturaGastoFabricacion(id: string, archivo: File): Promise<void> {
  const form = new FormData();
  form.set("factura", await archivoFactura(archivo));
  const respuesta = await pedir(`/api/gastos-fabricacion/${encodeURIComponent(id)}/factura`, { method: "POST", body: form });
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json()) as { error?: string };
    throw new Error(cuerpo.error ?? "No se pudo guardar la factura.");
  }
}

export async function quitarFacturaGastoFabricacion(id: string): Promise<void> {
  const respuesta = await pedir(`/api/gastos-fabricacion/${encodeURIComponent(id)}/factura`, { method: "DELETE" });
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json()) as { error?: string };
    throw new Error(cuerpo.error ?? "No se pudo quitar la factura.");
  }
}

export async function guardarNombreFactura(fila: Pick<FacturaAdjunta, "clase" | "id" | "proveedor" | "fecha">, aNombreDe: string): Promise<void> {
  const respuesta = await pedir("/api/facturas/nombre", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      clase: fila.clase,
      id: fila.id,
      proveedor: fila.proveedor,
      fecha: fila.fecha,
      aNombreDe,
    }),
  });
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json()) as { error?: string };
    throw new Error(cuerpo.error ?? "No se pudo guardar a nombre de quién es la factura.");
  }
}

export async function listarFacturas(): Promise<FacturaAdjunta[]> {
  const respuesta = await pedir("/api/facturas");
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json()) as { error?: string };
    throw new Error(cuerpo.error ?? "No se pudieron leer las facturas.");
  }
  return respuesta.json() as Promise<FacturaAdjunta[]>;
}

export async function quitarFacturaDia(nombre: string, fecha: string): Promise<void> {
  const respuesta = await pedir(`/api/proveedores/${encodeURIComponent(nombre)}/facturas?fecha=${encodeURIComponent(fecha)}`, { method: "DELETE" });
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json()) as { error?: string };
    throw new Error(cuerpo.error ?? "No se pudo quitar la factura.");
  }
}

export async function actualizarProducto(
  id: string,
  datos: { nombre: string; detalle: string; imagen?: File | null },
): Promise<void> {
  let cuerpoPeticion: BodyInit;
  const init: RequestInit = { method: "PATCH" };
  if (datos.imagen) {
    const form = new FormData();
    form.set("nombre", datos.nombre);
    form.set("detalle", datos.detalle);
    form.set("imagen", datos.imagen);
    cuerpoPeticion = form;
  } else {
    init.headers = { "Content-Type": "application/json" };
    cuerpoPeticion = JSON.stringify({ nombre: datos.nombre, detalle: datos.detalle });
  }
  const respuesta = await pedir(`/api/productos/${id}`, { ...init, body: cuerpoPeticion });
  const cuerpo = (await respuesta.json()) as { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar el producto.");
}

export async function eliminarProducto(id: string): Promise<void> {
  const respuesta = await pedir(`/api/productos/${id}`, { method: "DELETE" });
  const cuerpo = (await respuesta.json()) as { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo eliminar el producto.");
}

export async function agregarCompra(id: string, compra: CompraForm): Promise<DetalleProducto> {
  const respuesta = await pedir(`/api/productos/${id}/compras`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(compra),
  });
  return detalleDesdeRespuesta(respuesta, "No se pudo guardar la compra.", id);
}

export type ResumenGastos = {
  gastos: Gasto[];
  recuperadoVentas: number;
  devoluciones: DevolucionConsulta[];
};

export async function obtenerGastos(): Promise<ResumenGastos> {
  const respuesta = await pedir("/api/gastos");
  if (!respuesta.ok) throw new Error("No se pudieron leer los gastos.");
  return respuesta.json();
}

export async function crearGasto(gasto: Pick<Gasto, "fecha" | "categoria" | "descripcion" | "cantidad" | "precio" | "pagadoPor">): Promise<ResumenGastos> {
  const respuesta = await pedir("/api/gastos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(gasto),
  });
  const cuerpo = (await respuesta.json()) as ResumenGastos & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar el gasto.");
  return { gastos: cuerpo.gastos ?? [], recuperadoVentas: cuerpo.recuperadoVentas ?? 0, devoluciones: cuerpo.devoluciones ?? [] };
}

export async function actualizarGasto(id: string, gasto: Pick<Gasto, "fecha" | "categoria" | "descripcion" | "cantidad" | "precio" | "pagadoPor">): Promise<ResumenGastos> {
  const respuesta = await pedir(`/api/gastos/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(gasto),
  });
  const cuerpo = (await respuesta.json()) as ResumenGastos & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar el gasto.");
  return { gastos: cuerpo.gastos ?? [], recuperadoVentas: cuerpo.recuperadoVentas ?? 0, devoluciones: cuerpo.devoluciones ?? [] };
}

export type RespuestaDevoluciones = ResumenGastos & { devolucionesDelGasto: Devolucion[] };

export async function listarDevoluciones(gastoId: string): Promise<Devolucion[]> {
  const respuesta = await pedir(`/api/gastos/${encodeURIComponent(gastoId)}/devoluciones`);
  const cuerpo = (await respuesta.json()) as { devoluciones?: Devolucion[]; error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudieron leer las devoluciones.");
  return cuerpo.devoluciones ?? [];
}

export async function listarTodasDevoluciones(): Promise<DevolucionConsulta[]> {
  const respuesta = await pedir("/api/devoluciones");
  const cuerpo = (await respuesta.json()) as { devoluciones?: DevolucionConsulta[]; error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudieron leer las devoluciones.");
  return cuerpo.devoluciones ?? [];
}

export async function crearDevolucion(gastoId: string, datos: { fecha: string; monto: string; nota: string; cuenta: string }): Promise<RespuestaDevoluciones> {
  const respuesta = await pedir(`/api/gastos/${encodeURIComponent(gastoId)}/devoluciones`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  });
  const cuerpo = (await respuesta.json()) as RespuestaDevoluciones & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar la devolución.");
  return {
    gastos: cuerpo.gastos ?? [],
    recuperadoVentas: cuerpo.recuperadoVentas ?? 0,
    devoluciones: cuerpo.devoluciones ?? [],
    devolucionesDelGasto: cuerpo.devolucionesDelGasto ?? [],
  };
}

export async function actualizarDevolucion(
  gastoId: string,
  devolucionId: string,
  datos: { fecha: string; monto: string; nota: string; cuenta: string },
): Promise<RespuestaDevoluciones> {
  const respuesta = await pedir(`/api/gastos/${encodeURIComponent(gastoId)}/devoluciones/${encodeURIComponent(devolucionId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  });
  const cuerpo = (await respuesta.json()) as RespuestaDevoluciones & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar la devolución.");
  return {
    gastos: cuerpo.gastos ?? [],
    recuperadoVentas: cuerpo.recuperadoVentas ?? 0,
    devoluciones: cuerpo.devoluciones ?? [],
    devolucionesDelGasto: cuerpo.devolucionesDelGasto ?? [],
  };
}

export async function obtenerGanancias(): Promise<Ganancia[]> {
  const respuesta = await pedir("/api/ganancias");
  const cuerpo = (await respuesta.json()) as { ganancias?: Ganancia[]; error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudieron leer las ganancias.");
  return cuerpo.ganancias ?? [];
}

export async function crearGanancia(datos: GananciaForm): Promise<Ganancia[]> {
  const respuesta = await pedir("/api/ganancias", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  });
  const cuerpo = (await respuesta.json()) as { ganancias?: Ganancia[]; error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar la ganancia.");
  return cuerpo.ganancias ?? [];
}

export async function actualizarGanancia(id: string, datos: GananciaForm): Promise<Ganancia[]> {
  const respuesta = await pedir(`/api/ganancias/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  });
  const cuerpo = (await respuesta.json()) as { ganancias?: Ganancia[]; error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar la ganancia.");
  return cuerpo.ganancias ?? [];
}

export async function eliminarGasto(id: string): Promise<ResumenGastos> {
  const respuesta = await pedir(`/api/gastos/${id}`, { method: "DELETE" });
  const cuerpo = (await respuesta.json()) as ResumenGastos & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo eliminar el gasto.");
  return { gastos: cuerpo.gastos ?? [], recuperadoVentas: cuerpo.recuperadoVentas ?? 0, devoluciones: cuerpo.devoluciones ?? [] };
}

export async function crearProducto(form: FormData): Promise<string> {
  const respuesta = await pedir("/api/productos", { method: "POST", body: form });
  const cuerpo = (await respuesta.json()) as { id?: string; error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar.");
  if (!cuerpo.id) throw new Error("El producto se guardó, pero no se pudo seguir con la publicación.");
  return cuerpo.id;
}

export type ResultadoVideoCarpeta = {
  nombre: string;
  estado: "corregido" | "ya_servia" | "error";
  detalle: string;
};

export async function corregirCarpetaVideos(carpeta: string): Promise<ResultadoVideoCarpeta[]> {
  const respuesta = await pedir("/api/videos/corregir-carpeta", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ carpeta }),
  });
  const cuerpo = (await respuesta.json()) as { archivos?: ResultadoVideoCarpeta[]; error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo corregir la carpeta.");
  return cuerpo.archivos ?? [];
}

export async function corregirVideo(archivo: File): Promise<{ estado: "ya_servia" } | { estado: "corregido"; blob: Blob }> {
  const form = new FormData();
  form.append("video", archivo, archivo.name);
  const respuesta = await pedir("/api/videos/corregir", { method: "POST", body: form });
  const tipo = respuesta.headers.get("content-type") ?? "";
  if (!respuesta.ok || tipo.includes("application/json")) {
    const texto = await respuesta.text();
    let mensaje = texto.trim().slice(0, 300);
    try {
      const cuerpo = JSON.parse(texto) as { error?: string };
      if (cuerpo.error) mensaje = cuerpo.error;
    } catch {
      // el cuerpo no es JSON; se muestra el texto o el estado.
    }
    if (!respuesta.ok) throw new Error(mensaje || `No se pudo corregir el video (${respuesta.status}).`);
    return { estado: "ya_servia" };
  }
  return { estado: "corregido", blob: await respuesta.blob() };
}

export async function recortarCarpetaEtiquetas(carpeta: string): Promise<ResultadoVideoCarpeta[]> {
  const respuesta = await pedir("/api/etiquetas/recortar-carpeta", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ carpeta }),
  });
  const cuerpo = (await respuesta.json()) as { archivos?: ResultadoVideoCarpeta[]; error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo recortar la carpeta.");
  return cuerpo.archivos ?? [];
}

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

export async function obtenerTiendanube(): Promise<LecturaTiendanube> {
  const respuesta = await pedir("/api/tiendanube");
  const cuerpo = await respuesta.json() as LecturaTiendanube & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo leer la tienda.");
  return cuerpo;
}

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

export async function obtenerTableroTienda(): Promise<TableroTienda> {
  const respuesta = await pedir("/api/tiendanube/tablero");
  const cuerpo = await respuesta.json() as TableroTienda & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo leer el tablero de Tienda Nube.");
  return {
    ...cuerpo,
    permisosFaltantes: Array.isArray(cuerpo.permisosFaltantes) ? cuerpo.permisosFaltantes : [],
    publicados: Array.isArray(cuerpo.publicados) ? cuerpo.publicados : [],
    pendientes: Array.isArray(cuerpo.pendientes) ? cuerpo.pendientes : [],
  };
}

export async function publicarEnTienda(productoId: string): Promise<PublicacionTiendaDetalle> {
  const respuesta = await pedir(`/api/tiendanube/publicar/${productoId}`, { method: "POST" });
  const cuerpo = await respuesta.json() as PublicacionTiendaDetalle & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo publicar en Tienda Nube.");
  return cuerpo;
}

export async function obtenerPublicacionTienda(productoId: string): Promise<PublicacionTiendaDetalle | null> {
  const respuesta = await pedir(`/api/productos/${productoId}/tiendanube`);
  const cuerpo = await respuesta.json() as { publicacion?: PublicacionTiendaDetalle | null; error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo leer la publicación de Tienda Nube.");
  return cuerpo.publicacion ?? null;
}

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

export async function obtenerMercadolibre(): Promise<LecturaMercadolibre> {
  const respuesta = await pedir("/api/mercadolibre");
  const cuerpo = await respuesta.json() as LecturaMercadolibre & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo leer Mercado Libre.");
  return {
    ...cuerpo,
    cuentas: (Array.isArray(cuerpo.cuentas) ? cuerpo.cuentas : []).map((fila) => ({
      ...fila,
      permisosFaltantes: Array.isArray(fila.permisosFaltantes) ? fila.permisosFaltantes : [],
    })),
  };
}

export async function obtenerPublicacionesMl(cuenta: CuentaMl): Promise<LecturaPublicacionesMl> {
  const respuesta = await pedir(`/api/mercadolibre/publicaciones?cuenta=${encodeURIComponent(cuenta)}`);
  const cuerpo = await respuesta.json() as LecturaPublicacionesMl & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudieron leer las publicaciones.");
  return cuerpo;
}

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

export type LecturaInventario = {
  productos: FilaInventario[];
};

export async function obtenerInventario(): Promise<LecturaInventario> {
  const respuesta = await pedir("/api/inventario");
  const cuerpo = await respuesta.json() as LecturaInventario & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo leer el stock.");
  return cuerpo;
}

export type EstadoVerificacion = "coincide" | "de-mas" | "de-menos" | "falta-pack" | "falta-leer";

export type FilaVerificacion = {
  productoId: string;
  nombre: string;
  comprado: number;
  stockUnidades: number | null;
  vendido: number | null;
  stockMasVendido: number | null;
  diferencia: number | null;
  estado: EstadoVerificacion;
  motivo: string | null;
};

export type LecturaVerificacion = {
  productos: FilaVerificacion[];
};

export async function obtenerVerificacion(): Promise<LecturaVerificacion> {
  const respuesta = await pedir("/api/verificar");
  const cuerpo = await respuesta.json() as LecturaVerificacion & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo verificar el stock.");
  return cuerpo;
}

export function hoy(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function agregarPublicacion(id: string, publicacion: PublicacionForm): Promise<DetalleProducto> {
  const respuesta = await pedir(`/api/productos/${id}/publicaciones`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(publicacion),
  });
  return detalleDesdeRespuesta(respuesta, "No se pudo guardar la publicación.", id);
}

export function compraVacia(): CompraForm {
  return { fecha: hoy(), proveedor: "", unidadesPorPaquete: "", cantidadPaquetes: "", costoPorPaquete: "" };
}

export function publicacionVacia(cuenta: CuentaMl = "Alpodox"): PublicacionForm {
  return {
    cuenta,
    numeroPublicacion: "",
    unidadesPorPaqueteVenta: "",
  };
}

export type EstadoRelevamiento = "En curso" | "Vendió" | "Revisar" | "Revisar de nuevo" | "Revisada" | "Falta leer";

export type FilaRelevamiento = {
  publicacionId: string;
  productoId: string;
  producto: string;
  origen: OrigenProducto;
  imagen: string | null;
  cuenta: CuentaMl;
  numero: string;
  titulo: string;
  permalink: string | null;
  estadoAviso: string | null;
  fechaPublicacion: string | null;
  dias: number | null;
  visitas: number | null;
  visitasParciales: boolean;
  visitasTotales: number | null;
  vendidos: number | null;
  estado: EstadoRelevamiento;
  notaLectura: string | null;
  hito: 30 | 45 | null;
  revisadaEn: string | null;
  notaRevision: string;
};

export type Relevamiento = {
  avisos: string[];
  filas: FilaRelevamiento[];
  paraRevisar: number;
  vendieron: number;
  revisadas: number;
};

export async function obtenerRelevamiento(): Promise<Relevamiento> {
  const respuesta = await pedir("/api/relevamiento");
  const cuerpo = (await respuesta.json()) as Relevamiento & { error?: string };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo leer el relevamiento.");
  return {
    avisos: Array.isArray(cuerpo.avisos) ? cuerpo.avisos : [],
    filas: Array.isArray(cuerpo.filas) ? cuerpo.filas : [],
    paraRevisar: Number(cuerpo.paraRevisar) || 0,
    vendieron: Number(cuerpo.vendieron) || 0,
    revisadas: Number(cuerpo.revisadas) || 0,
  };
}

export async function marcarRelevamiento(publicacionId: string, hito: 30 | 45, nota: string): Promise<{
  publicacionId: string;
  hito: 30 | 45;
  revisadoEn: string;
  nota: string;
}> {
  const respuesta = await pedir(`/api/relevamiento/${encodeURIComponent(publicacionId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hito, nota }),
  });
  const cuerpo = (await respuesta.json()) as {
    publicacionId?: string;
    hito?: number;
    revisadoEn?: string;
    nota?: string;
    error?: string;
  };
  if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo marcar la publicación como revisada.");
  if (cuerpo.hito !== 30 && cuerpo.hito !== 45) throw new Error("No se pudo marcar la publicación como revisada.");
  return {
    publicacionId: String(cuerpo.publicacionId ?? publicacionId),
    hito: cuerpo.hito,
    revisadoEn: String(cuerpo.revisadoEn ?? ""),
    nota: String(cuerpo.nota ?? ""),
  };
}
