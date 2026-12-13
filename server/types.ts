export type CuentaMl = "Alpodox" | "ALP";

export type OrigenProducto = "compra" | "fabricacion";

export type Proveedor = {
  id: string;
  nombre: string;
  eliminado?: boolean;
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

/** Datos que puede ver quien no inició sesión. Sin costos ni lo cobrado. */
export type FilaCatalogo = {
  id: string;
  nombre: string;
  detalle: string;
  origen: OrigenProducto;
  imagen: string | null;
  precioPublicado: number | null;
  unidades: number | null;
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
  compradoAqui: boolean;
  unidadesPorPaquete: number | null;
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
  grano: number;
  diametroMm: number;
  presentacion: Presentacion;
  costoFabricacion: number;
  costoPorUnidad: number;
  costos: CostoFabricacion[];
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
};

export type FilaCompraProveedor = {
  compraId: string;
  productoId: string;
  fecha: string;
  nombre: string;
  detalle: string;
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