import fs from "node:fs";
import path from "node:path";
import express from "express";
import multer from "multer";
import { actualizarCompra, actualizarCostoFabricacion, actualizarGasto, actualizarProducto, actualizarPublicacion, agregarCompra, agregarPublicacion, crearCostoFabricacion, crearGasto, crearProveedor, crearProducto, crearProductoFabricacion, detalleFabricacion, detalleProducto, eliminarCompra, eliminarCostoFabricacion, eliminarGasto, eliminarProducto, eliminarPublicacion, etiquetasDir, guardarEnvioCompra, imagenesDir, initDb, listarEtiquetas, listarGastos, listarPresentaciones, listarProveedoresResumen, origenDeProducto, recuperadoEnVentas, resumen, vistaProveedor } from "./db.js";
import type { CompraInput, CostoFabricacionInput, CuentaMl, DetalleFabricacion, DetalleProducto, GastoInput, NuevoProducto, NuevoProductoFabricacion, PublicacionInput } from "./types.js";

const PORT = 3001;

initDb();

const app = express();
app.use(express.json());

const imagenes = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, imagenesDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || ".jpg";
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  fileFilter: (_req, file, cb) => {
    cb(null, file.mimetype.startsWith("image/"));
  },
});

const pdfs = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, etiquetasDir),
    filename: (_req, file, cb) => {
      const base = path.basename(file.originalname).replace(/[^\w.\- ()áéíóúñÁÉÍÓÚÑ]/g, "_");
      cb(null, base.toLowerCase().endsWith(".pdf") ? base : `${base}.pdf`);
    },
  }),
  fileFilter: (_req, file, cb) => {
    cb(null, file.mimetype === "application/pdf" || file.originalname.toLowerCase().endsWith(".pdf"));
  },
});

function fechaValida(valor: unknown, nombre: string): string {
  const texto = String(valor ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) throw new Error(`${nombre} tiene que ser una fecha.`);
  return texto;
}

function numeroNoNegativo(valor: unknown, nombre: string): number {
  let texto = String(valor ?? "").trim();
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

function numero(valor: unknown, nombre: string): number {
  let texto = String(valor ?? "").trim();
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

function enviarDetalleProducto(res: express.Response, productoId: string, status = 200): void {
  if (origenDeProducto(productoId) === "fabricacion") {
    enviarDetalleFabricacion(res, productoId, status);
    return;
  }
  const detalle: DetalleProducto | null = detalleProducto(productoId);
  if (!detalle) {
    res.status(404).json({ error: "No se encontró el producto." });
    return;
  }
  res.status(status).json(detalle);
}

function enviarDetalleFabricacion(res: express.Response, productoId: string, status = 200): void {
  const detalle: DetalleFabricacion | null = detalleFabricacion(productoId);
  if (!detalle) {
    res.status(404).json({ error: "No se encontró el producto." });
    return;
  }
  res.status(status).json(detalle);
}

function cuentaMl(valor: unknown, indice: number): CuentaMl {
  const texto = String(valor ?? "").trim();
  if (texto === "ALP") return "ALP";
  if (texto === "Alpodox") return "Alpodox";
  throw new Error(`Elegí la cuenta Alpodox o ALP en la publicación ${indice + 1}.`);
}

function leerPublicaciones(body: Record<string, unknown>): PublicacionInput[] {
  const crudo = JSON.parse(String(body.publicaciones ?? "[]")) as PublicacionInput[];
  if (!Array.isArray(crudo) || crudo.length === 0) {
    throw new Error("Cargá al menos una publicación.");
  }
  const publicaciones = crudo.map((item, indice) => ({
    cuenta: cuentaMl(item.cuenta, indice + 1),
    numeroPublicacion: String(item.numeroPublicacion ?? "").trim(),
    titulo: String(item.titulo ?? "").trim(),
    unidadesPorPaqueteVenta: numero(item.unidadesPorPaqueteVenta, `Unidades por paquete de venta (${indice + 1})`),
    precioPublicado: numero(item.precioPublicado, `Precio publicado (${indice + 1})`),
    totalRecibido: numero(item.totalRecibido, `Total recibido (${indice + 1})`),
  }));
  for (const [indice, publicacion] of publicaciones.entries()) {
    if (!publicacion.titulo) {
      throw new Error(`Falta el título de la publicación ${indice + 1}.`);
    }
  }
  return publicaciones;
}

function leerProductoCompra(body: Record<string, unknown>): NuevoProducto {
  const nombre = String(body.nombre ?? "").trim();
  const detalle = String(body.detalle ?? "").trim();
  if (!nombre) throw new Error("El nombre del producto es obligatorio.");
  if (!detalle) throw new Error("El detalle es obligatorio.");

  let compras: CompraInput[];
  let publicaciones: PublicacionInput[];
  try {
    const crudo = JSON.parse(String(body.compras ?? "[]")) as CompraInput[];
    if (!Array.isArray(crudo) || crudo.length === 0) throw new Error("Cargá al menos una compra.");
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
  const nombre = String(body.nombre ?? "").trim();
  const detalle = String(body.detalle ?? "").trim();
  if (!nombre) throw new Error("El nombre del producto es obligatorio.");
  if (!detalle) throw new Error("El detalle es obligatorio.");
  const presentacionId = String(body.presentacionId ?? "").trim();
  if (!presentacionId) throw new Error("Elegí el envase.");
  const grano = numero(body.grano, "Grano");
  const diametroMm = numero(body.diametroMm, "Diámetro");
  let publicaciones: PublicacionInput[];
  try {
    publicaciones = leerPublicaciones(body);
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("Las publicaciones no tienen un formato válido.");
    throw error;
  }
  return { nombre, detalle, grano, diametroMm, presentacionId, publicaciones };
}

function costoFabricacionDesdeCuerpo(cuerpo: CostoFabricacionInput): CostoFabricacionInput {
  return {
    concepto: String(cuerpo.concepto ?? ""),
    costo: numeroNoNegativo(cuerpo.costo, "Costo"),
  };
}

app.use("/imagenes", express.static(imagenesDir));

app.get("/api/dashboard", (_req, res) => {
  res.json(resumen());
});

app.post("/api/productos", imagenes.single("imagen"), (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "Subí una foto del producto." });
      return;
    }
    const cuerpo = req.body as Record<string, unknown>;
    const origen = String(cuerpo.origen ?? "compra").trim();
    if (origen === "fabricacion") {
      crearProductoFabricacion(leerProductoFabricacion(cuerpo), req.file.filename);
    } else {
      crearProducto(leerProductoCompra(cuerpo), req.file.filename);
    }
    res.status(201).json({ ok: true });
  } catch (error) {
    if (req.file) fs.unlink(req.file.path, () => undefined);
    const mensaje = error instanceof Error ? error.message : "No se pudo guardar el producto.";
    res.status(400).json({ error: mensaje });
  }
});

app.get("/api/presentaciones", (_req, res) => {
  res.json({ presentaciones: listarPresentaciones() });
});

app.get("/api/productos/:id/fabricacion", (req, res) => {
  enviarDetalleFabricacion(res, req.params.id);
});

app.get("/api/productos/:id", (req, res) => {
  if (origenDeProducto(req.params.id) === "fabricacion") {
    res.status(404).json({ error: "Este producto es de fabricación propia.", origen: "fabricacion" });
    return;
  }
  const detalle = detalleProducto(req.params.id);
  if (!detalle) {
    res.status(404).json({ error: "No se encontró el producto." });
    return;
  }
  res.json(detalle);
});

app.post("/api/presentaciones/:presentacionId/costos-fabricacion", (req, res) => {
  try {
    crearCostoFabricacion(req.params.presentacionId, costoFabricacionDesdeCuerpo(req.body as CostoFabricacionInput));
    res.status(201).json({ ok: true });
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo guardar el concepto.";
    res.status(400).json({ error: mensaje });
  }
});

app.patch("/api/costos-fabricacion/:id", (req, res) => {
  try {
    actualizarCostoFabricacion(req.params.id, costoFabricacionDesdeCuerpo(req.body as CostoFabricacionInput));
    res.json({ ok: true });
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo guardar el concepto.";
    res.status(400).json({ error: mensaje });
  }
});

app.delete("/api/costos-fabricacion/:id", (req, res) => {
  try {
    eliminarCostoFabricacion(req.params.id);
    res.json({ ok: true });
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo eliminar el concepto.";
    res.status(400).json({ error: mensaje });
  }
});

app.patch("/api/productos/:id", (req, res) => {
  try {
    const cuerpo = req.body as { nombre?: unknown; detalle?: unknown };
    actualizarProducto(req.params.id, {
      nombre: String(cuerpo.nombre ?? ""),
      detalle: String(cuerpo.detalle ?? ""),
    });
    res.json({ ok: true });
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo guardar el producto.";
    res.status(400).json({ error: mensaje });
  }
});

app.delete("/api/productos/:id", (req, res) => {
  try {
    eliminarProducto(req.params.id);
    res.json({ ok: true });
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo eliminar el producto.";
    res.status(400).json({ error: mensaje });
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

app.get("/api/proveedores", (_req, res) => {
  res.json({ proveedores: listarProveedoresResumen() });
});

app.post("/api/proveedores", (req, res) => {
  try {
    const nombre = String((req.body as { nombre?: string }).nombre ?? "");
    const proveedor = crearProveedor(nombre);
    res.status(201).json(proveedor);
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo dar de alta el proveedor.";
    res.status(400).json({ error: mensaje });
  }
});

app.get("/api/proveedores/:nombre", (req, res) => {
  res.json(vistaProveedor(decodeURIComponent(req.params.nombre)));
});

app.patch("/api/proveedores/:nombre/envios", (req, res) => {
  try {
    const nombre = decodeURIComponent(req.params.nombre);
    const cuerpo = req.body as { fecha?: unknown; costo?: unknown };
    const fecha = fechaValida(cuerpo.fecha, "Fecha");
    const textoCosto = String(cuerpo.costo ?? "").trim();
    const costo = textoCosto ? numeroNoNegativo(cuerpo.costo, "Envío") : 0;
    guardarEnvioCompra(nombre, fecha, costo);
    res.json(vistaProveedor(nombre));
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo guardar el envío.";
    res.status(400).json({ error: mensaje });
  }
});

app.patch("/api/compras/:id", (req, res) => {
  try {
    const productoId = actualizarCompra(req.params.id, compraDesdeCuerpo(req.body as CompraInput));
    enviarDetalleProducto(res, productoId);
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo guardar la compra.";
    res.status(400).json({ error: mensaje });
  }
});

app.delete("/api/compras/:id", (req, res) => {
  try {
    const productoId = eliminarCompra(req.params.id);
    enviarDetalleProducto(res, productoId);
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo eliminar la compra.";
    res.status(400).json({ error: mensaje });
  }
});

app.post("/api/productos/:id/compras", (req, res) => {
  try {
    const cuerpo = req.body as CompraInput;
    agregarCompra(req.params.id, compraDesdeCuerpo(cuerpo));
    enviarDetalleProducto(res, req.params.id, 201);
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo guardar la compra.";
    res.status(400).json({ error: mensaje });
  }
});

function respuestaGastos() {
  return { gastos: listarGastos(), recuperadoVentas: recuperadoEnVentas() };
}

function gastoDesdeCuerpo(cuerpo: GastoInput): GastoInput {
  const categoria = String(cuerpo.categoria ?? "").trim();
  const descripcion = String(cuerpo.descripcion ?? "").trim();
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
  const titulo = String(cuerpo.titulo ?? "").trim();
  if (!titulo) throw new Error("El título es obligatorio.");
  return {
    cuenta: cuentaMl(cuerpo.cuenta, 0),
    numeroPublicacion: String(cuerpo.numeroPublicacion ?? ""),
    titulo,
    unidadesPorPaqueteVenta: numero(cuerpo.unidadesPorPaqueteVenta, "Unidades por paquete de venta"),
    precioPublicado: numero(cuerpo.precioPublicado, "Precio publicado"),
    totalRecibido: numero(cuerpo.totalRecibido, "Total recibido"),
  };
}

app.get("/api/gastos", (_req, res) => {
  res.json(respuestaGastos());
});

app.post("/api/gastos", (req, res) => {
  try {
    crearGasto(gastoDesdeCuerpo(req.body as GastoInput));
    res.status(201).json(respuestaGastos());
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo guardar el gasto.";
    res.status(400).json({ error: mensaje });
  }
});

app.patch("/api/gastos/:id", (req, res) => {
  try {
    actualizarGasto(req.params.id, gastoDesdeCuerpo(req.body as GastoInput));
    res.json(respuestaGastos());
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo guardar el gasto.";
    res.status(400).json({ error: mensaje });
  }
});

app.delete("/api/gastos/:id", (req, res) => {
  try {
    eliminarGasto(req.params.id);
    res.json(respuestaGastos());
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo eliminar el gasto.";
    res.status(400).json({ error: mensaje });
  }
});

app.post("/api/productos/:id/publicaciones", (req, res) => {
  try {
    agregarPublicacion(req.params.id, publicacionDesdeCuerpo(req.body as PublicacionInput));
    enviarDetalleProducto(res, req.params.id, 201);
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo guardar la publicación.";
    res.status(400).json({ error: mensaje });
  }
});

app.patch("/api/publicaciones/:id", (req, res) => {
  try {
    const productoId = actualizarPublicacion(req.params.id, publicacionDesdeCuerpo(req.body as PublicacionInput));
    enviarDetalleProducto(res, productoId);
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo guardar la publicación.";
    res.status(400).json({ error: mensaje });
  }
});

app.delete("/api/publicaciones/:id", (req, res) => {
  try {
    const productoId = eliminarPublicacion(req.params.id);
    enviarDetalleProducto(res, productoId);
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "No se pudo eliminar la publicación.";
    res.status(400).json({ error: mensaje });
  }
});

app.get("/api/etiquetas", (_req, res) => {
  res.json({ archivos: listarEtiquetas() });
});

app.post("/api/etiquetas", pdfs.array("archivos"), (req, res) => {
  const subidos = (req.files as Express.Multer.File[] | undefined)?.length ?? 0;
  if (subidos === 0) {
    res.status(400).json({ error: "Elegí al menos un PDF." });
    return;
  }
  res.status(201).json({ archivos: listarEtiquetas() });
});

app.post("/api/etiquetas/recortar", (_req, res) => {
  res.status(400).json({
    error: "Falta el ejemplo de cómo debe quedar la etiqueta. El recorte todavía no está armado.",
  });
});

app.listen(PORT, () => {
  console.log(`Alpodox API en http://127.0.0.1:${PORT}`);
});
