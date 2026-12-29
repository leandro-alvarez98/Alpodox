export type CuentaMl = "Alpodox" | "ALP";

export type OrigenProducto = "compra" | "fabricacion";

export type Proveedor = {
  id: string;
  nombre: string;
  eliminado?: boolean;
  mail?: string | null;
  telefono?: string | null;
  whatsapp?: string | null;
  montoMinimo?: string | null;
  aceptaTarjeta?: boolean | null;
  tiempoEnvio?: string | null;
  zona?: string | null;
};

export type ContactoProveedor = {
  mail: string | null;
  telefono: string | null;
  whatsapp: string | null;
  montoMinimo: string | null;
  aceptaTarjeta: boolean | null;
  tiempoEnvio: string | null;
  zona: string | null;
};

export type ProveedorResumen = Proveedor & {
  cantidadCompras: number;
  totalInvertido: number;
};

export type Producto = {
  id: string;
  proveedor: string;
  nombre: string;
  detalle: string;
  imagen: string | null;
  origen: OrigenProducto;
};

export type Publicacion = {
  id: string;
  productoId: string;
  cuenta: CuentaMl;
  numeroPublicacion: string | null;
  titulo: string;
  unidadesPorPaqueteVenta: number;
  precioPublicado: number;
  totalRecibido: number;
};

export type Compra = {
  id: string;
  productoId: string;
  fecha: string;
  proveedor: string;
  unidadesPorPaquete: number;
  cantidadPaquetes: number;
  costoPorPaquete: number;
};

export type CompraInput = {
  fecha: string;
  proveedor: string;
  unidadesPorPaquete: number;
  cantidadPaquetes: number;
  costoPorPaquete: number;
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

export type RepartoInsumo = "unidad" | "prorrateo";

export type ModoConceptoFabricacion = "prorrateo" | "envase" | "pote";

export type ConceptoFabricacion = {
  id: string;
  nombre: string;
  modo: ModoConceptoFabricacion;
};

export type InsumoCompraInput = {
  fecha: string;
  proveedor: string;
  nombre: string;
  conceptoId?: string;
  cantidad: number;
  costoTotal: number;
  presentacionId: string | null;
  productoId?: string | null;
  reparto: RepartoInsumo;
  baseEnvase: boolean;
};

export type PublicacionInput = {
  cuenta: CuentaMl;
  numeroPublicacion: string;
  titulo: string;
  unidadesPorPaqueteVenta: number;
  precioPublicado: number;
  totalRecibido: number;
};

export type NuevoProducto = {
  nombre: string;
  detalle: string;
  compras: CompraInput[];
  publicaciones: PublicacionInput[];
};

export type NuevoProductoFabricacion = {
  nombre: string;
  detalle: string;
  disco: boolean;
  grano: number;
  diametroMm: number;
  presentacionId: string;
  publicaciones: PublicacionInput[];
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
  /** Sale de un gasto de fabricación. No se edita en la tabla de costos. */
  calculado?: boolean;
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
  reparto: RepartoInsumo;
  baseEnvase: boolean;
  /** Lo que suma este gasto al costo de un pote. */
  costoPorUnidad: number;
  tieneFactura: boolean;
  nombreFactura: string | null;
};

export type FacturaAdjunta = {
  id: string;
  clase: "compra" | "fabricacion";
  fecha: string;
  /** Vacío cuando el gasto de fabricación no tiene vendedor. */
  proveedor: string;
  detalle: string;
  total: number;
  aNombreDe: string | null;
  tieneFactura: boolean;
  nombreFactura: string | null;
  tieneCarrito: boolean;
  nombreCarrito: string | null;
};

export type CostoFabricacionInput = {
  concepto: string;
  costo: number;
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

export type FilaCompra = CompraInput & {
  id: string;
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
  precioLeido: number | null;
  stockAviso: number | null;
  packsVendidos: number | null;
  recibidoLeido: number | null;
  permalinkLeido: string | null;
  estadoLeido: string | null;
};

export type DetalleProducto = {
  id: string;
  nombre: string;
  detalle: string;
  imagen: string | null;
  origen: OrigenProducto;
  compras: FilaCompra[];
  publicaciones: FilaPublicacionDetalle[];
  unidadesTotales: number;
  totalInvertido: number;
  costoPaqueteVenta: number;
  /** Unidades totales / pack de la publicación principal. Null si no hay pack. */
  paquetesAVender: number | null;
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
  /** Si viene de una compra a proveedor, el monto lo calcula esa compra. */
  proveedorId: string | null;
  /** Nombre del proveedor cuando el gasto sale de una compra. */
  proveedor: string | null;
  /** Si viene de un insumo de fabricación, no se borra desde Gastos. */
  deInsumo: boolean;
  /** Suma de las devoluciones anotadas en este gasto. */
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

export type Ganancia = {
  id: string;
  fecha: string;
  persona: string;
  monto: number;
  cuenta: string;
  nota: string;
};

export type GananciaInput = {
  fecha: string;
  persona: string;
  monto: number;
  cuenta: string;
  nota: string;
};

export type GastoInput = {
  fecha: string;
  categoria: string;
  descripcion: string;
  cantidad: number;
  precio: number;
  pagadoPor: string;
};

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
  cuentaPrincipal: CuentaMl | null;
  numeroPrincipal: string | null;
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
  /** Compra para fabricar. No es un producto. */
  gastoFabricacion?: boolean;
  presentacionId?: string | null;
  baseEnvase?: boolean;
};

export type BloqueProveedor = {
  fecha: string;
  filas: FilaCompraProveedor[];
  /** Flete de ese día. No se reparte en el costo por unidad. */
  envio: number;
  /** Descuento de ese día. No se reparte en el costo por unidad. */
  descuento: number;
  /** Costo de los paquetes, menos el descuento, más el envío. */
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

export type FilaEstadistica = {
  publicacionId: string;
  productoId: string;
  nombre: string;
  origen: OrigenProducto;
  cuenta: CuentaMl;
  titulo: string;
  unidadesPorPaqueteVenta: number;
  costoPack: number;
  totalRecibido: number;
  ganancia: number;
  relacion: number;
};

export type PacksDeProducto = {
  productoId: string;
  nombre: string;
  origen: OrigenProducto;
  mejorTitulo: string;
  mejorRelacion: number;
  peorTitulo: string;
  peorRelacion: number;
};

export type AvisoProducto = {
  productoId: string;
  nombre: string;
  origen: OrigenProducto;
};

export type AvisoPublicacion = AvisoProducto & {
  publicacionId: string;
  titulo: string;
};

export type Estadisticas = {
  publicaciones: FilaEstadistica[];
  mercaderiaInvertida: number;
  gastosSinCompra: number;
  gastosDeCompras: number;
  sinPublicacion: AvisoProducto[];
  costoCero: AvisoPublicacion[];
  variosPacks: PacksDeProducto[];
};

export type ResumenDashboard = {
  cantidadProductos: number;
  cantidadPublicaciones: number;
  cantidadPublicacionesAlpodox: number;
  cantidadPublicacionesAlp: number;
  totalInvertido: number;
  filas: FilaDashboard[];
  proveedores: string[];
};