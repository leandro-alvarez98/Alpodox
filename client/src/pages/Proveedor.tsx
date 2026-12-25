import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { abrirCuadro } from "../abrirCuadro";
import { AccionesFila, IconoEditar, IconoEliminar } from "../components/AccionesFila";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { OrdenMovil } from "../components/OrdenMovil";
import { SelectorProveedor } from "../components/SelectorProveedor";
import { ordenarFilas } from "../ordenar";
import { useOrden } from "../useOrden";
import {
  actualizarCompra,
  actualizarGastoFabricacion,
  agregarCompra,
  eliminarGastoFabricacion,
  cambiarFechaCompraDia,
  cantidad,
  catalogoCompraProveedor,
  compraVacia,
  eliminarCompra,
  eliminarDiaCompra,
  guardarEnvioCompra,
  hoy,
  moneda,
  obtenerProveedor,
  quitarCarritoDia,
  quitarFacturaDia,
  subirCarritoDia,
  subirFacturaDia,
  urlCarritoDia,
  urlFacturaDia,
  type CompraForm,
  type FilaCompraProveedor,
  type ProductoParaCompra,
  type VistaProveedor,
} from "../api";

function dia(fecha: string): string {
  const [anio, mes, diaMes] = fecha.split("-");
  if (!anio || !mes || !diaMes) return fecha;
  return `${diaMes}/${mes}/${anio}`;
}

function celda(valor: number | null, comoMoneda = false): string {
  if (valor === null) return "";
  return comoMoneda ? moneda(valor) : cantidad(valor);
}

const CAMPOS_COMPRA_DIA = [
  { id: "fecha", etiqueta: "Fecha" },
  { id: "nombre", etiqueta: "Producto" },
  { id: "detalle", etiqueta: "Detalle" },
  { id: "unidadesPorPaquete", etiqueta: "Unidades x paquete" },
  { id: "cantidadPaquetes", etiqueta: "Paquetes" },
  { id: "costoPorPaquete", etiqueta: "Costo x paquete" },
  { id: "costoTotal", etiqueta: "Costo total paquetes" },
  { id: "unidadesTotales", etiqueta: "Unidades totales" },
  { id: "costoPorUnidad", etiqueta: "Costo x unidad" },
  { id: "paquetesPosibles", etiqueta: "Total de paquetes comprados" },
  { id: "unidadesPorPaqueteVenta", etiqueta: "Unidades x pack venta" },
  { id: "costoBase", etiqueta: "Costo base x pack" },
];

function valorCompraDia(fila: FilaCompraProveedor, campo: string): unknown {
  if (campo === "fecha") return fila.fecha;
  if (campo === "nombre") return fila.nombre;
  if (campo === "detalle") return fila.detalle;
  if (campo === "unidadesPorPaquete") return fila.unidadesPorPaquete;
  if (campo === "cantidadPaquetes") return fila.cantidadPaquetes;
  if (campo === "costoPorPaquete") return fila.costoPorPaquete;
  if (campo === "costoTotal") return fila.costoTotal;
  if (campo === "unidadesTotales") return fila.unidadesTotales;
  if (campo === "costoPorUnidad") return fila.costoPorUnidad;
  if (campo === "paquetesPosibles") return fila.paquetesPosibles;
  if (campo === "unidadesPorPaqueteVenta") return fila.unidadesPorPaqueteVenta;
  if (campo === "costoBase") return fila.costoBase;
  return null;
}

export function Proveedor({ nombre }: { nombre: string }) {
  const [datos, setDatos] = useState<VistaProveedor | null>(null);
  const [error, setError] = useState("");
  const [fechaCompra, setFechaCompra] = useState(hoy());
  const [fechaEditada, setFechaEditada] = useState<string | null>(null);
  const [fechaNueva, setFechaNueva] = useState("");
  const [confirmar, setConfirmar] = useState<null | { tipo: "fecha" | "borrar"; fecha: string; fechaNueva?: string }>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const dialogFecha = useRef<HTMLDialogElement>(null);
  const dialogConfirmar = useRef<HTMLDialogElement>(null);

  const recargar = useCallback(() => {
    obtenerProveedor(nombre)
      .then(setDatos)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo cargar."));
  }, [nombre]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  function abrirNueva() {
    setFechaCompra(hoy());
    abrirCuadro(dialog.current);
  }

  function irAlDetalle(evento: FormEvent) {
    evento.preventDefault();
    window.location.href = `/proveedor/${encodeURIComponent(nombre)}/compra/${fechaCompra}`;
  }

  function abrirEditarFecha(fecha: string) {
    setError("");
    setFechaEditada(fecha);
    setFechaNueva(fecha);
    abrirCuadro(dialogFecha.current);
  }

  function pedirConfirmarFecha(evento: FormEvent) {
    evento.preventDefault();
    if (!fechaEditada || fechaNueva === fechaEditada) {
      dialogFecha.current?.close();
      return;
    }
    setConfirmar({ tipo: "fecha", fecha: fechaEditada, fechaNueva });
    dialogConfirmar.current?.showModal();
  }

  function pedirBorrarDia(fecha: string) {
    setError("");
    setConfirmar({ tipo: "borrar", fecha });
    dialogConfirmar.current?.showModal();
  }

  async function aplicarConfirmacion(evento: FormEvent) {
    evento.preventDefault();
    if (!confirmar) return;
    setError("");
    try {
      if (confirmar.tipo === "fecha" && confirmar.fechaNueva) {
        await cambiarFechaCompraDia(nombre, confirmar.fecha, confirmar.fechaNueva);
      } else {
        await eliminarDiaCompra(nombre, confirmar.fecha);
      }
      setConfirmar(null);
      dialogConfirmar.current?.close();
      dialogFecha.current?.close();
      recargar();
    } catch (causa: unknown) {
      dialogConfirmar.current?.close();
      setError(causa instanceof Error ? causa.message : "No se pudo guardar.");
    }
  }

  if (!datos && !error) return <p>Cargando…</p>;
  if (error && !datos) return <p className="error">{error}</p>;
  if (!datos) return null;

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div className="titulo-accion">
          <div>
            <h1>Compras en {datos.proveedor}</h1>
            <p>Cada tarjeta es un día de compra. Al abrirla ves el detalle de esa fecha, con una sola grilla.</p>
          </div>
          <div className="acciones">
            <button type="button" className="boton boton-chico" onClick={abrirNueva}>+ Compra</button>
            <a className="secundario enlace" href="/proveedores">Volver</a>
          </div>
        </div>
      </header>

      <div className="resumen resumen-chico">
        <article>
          <span>Compras registradas</span>
          <strong>{cantidad(datos.cantidadCompras)}</strong>
        </article>
        <article>
          <span>Total invertido</span>
          <strong>{moneda(datos.totalInvertido)}</strong>
        </article>
      </div>

      <div className="cuerpo">
        {datos.bloques.length === 0 && <p className="vacio">No hay compras de este proveedor.</p>}
        <div className="tarjetas-fechas">
          {datos.bloques.map((bloque) => (
            <a
              key={bloque.fecha}
              className="tarjeta-fecha"
              href={`/proveedor/${encodeURIComponent(datos.proveedor)}/compra/${bloque.fecha}`}
            >
              <span className="tarjeta-cabeza">
                <span>Compra del {dia(bloque.fecha)}</span>
                <span className="acciones-fila">
                  <button
                    type="button"
                    className="texto icono"
                    aria-label="Editar"
                    onClick={(evento) => {
                      evento.preventDefault();
                      evento.stopPropagation();
                      abrirEditarFecha(bloque.fecha);
                    }}
                  >
                    <IconoEditar />
                  </button>
                  <button
                    type="button"
                    className="texto icono"
                    aria-label="Eliminar"
                    onClick={(evento) => {
                      evento.preventDefault();
                      evento.stopPropagation();
                      pedirBorrarDia(bloque.fecha);
                    }}
                  >
                    <IconoEliminar />
                  </button>
                </span>
              </span>
              <strong>{moneda(bloque.total)}</strong>
            </a>
          ))}
        </div>
      </div>

      <dialog ref={dialog} className="modal" tabIndex={-1} onClick={(evento) => { if (evento.target === dialog.current) dialog.current?.close(); }}>
        <form className="formulario modal-contenido" onSubmit={irAlDetalle}>
          <fieldset>
            <legend>Nueva compra</legend>
            <div className="grilla">
              <label>
                Fecha
                <input type="date" value={fechaCompra} onChange={(evento) => setFechaCompra(evento.target.value)} required />
              </label>
            </div>
          </fieldset>
          <div className="acciones">
            <button className="boton" type="submit">Guardar</button>
            <button type="button" className="secundario" onClick={() => dialog.current?.close()}>Cerrar</button>
          </div>
        </form>
      </dialog>

      <dialog ref={dialogFecha} className="modal" tabIndex={-1} onClick={(evento) => { if (evento.target === dialogFecha.current) dialogFecha.current?.close(); }}>
        <form className="formulario modal-contenido" onSubmit={pedirConfirmarFecha}>
          <fieldset>
            <legend>Editar compra</legend>
            <div className="grilla">
              <label>
                Fecha
                <input type="date" value={fechaNueva} onChange={(evento) => setFechaNueva(evento.target.value)} required />
              </label>
            </div>
          </fieldset>
          {error && <p className="error">{error}</p>}
          <div className="acciones">
            <button className="boton" type="submit">Guardar</button>
            <button type="button" className="secundario" onClick={() => dialogFecha.current?.close()}>Cerrar</button>
          </div>
        </form>
      </dialog>

      <dialog ref={dialogConfirmar} className="modal" onClick={(evento) => { if (evento.target === dialogConfirmar.current) dialogConfirmar.current?.close(); }}>
        <form className="formulario modal-contenido" onSubmit={(evento) => void aplicarConfirmacion(evento)}>
          <header className="modal-cabeza">
            <h3>{confirmar?.tipo === "borrar" ? "Eliminar compra" : "Cambiar fecha"}</h3>
          </header>
          <p>
            {confirmar?.tipo === "borrar"
              ? `¿Eliminar la compra del ${dia(confirmar.fecha)}? Se quitan los productos, el envío, el descuento y la factura de ese día.`
              : `¿Pasar esta compra al ${confirmar?.fechaNueva ? dia(confirmar.fechaNueva) : ""}?`}
          </p>
          <div className="acciones">
            <button className={confirmar?.tipo === "borrar" ? "boton peligro" : "boton"} type="submit">
              {confirmar?.tipo === "borrar" ? "Eliminar" : "Confirmar"}
            </button>
            <button type="button" className="secundario" onClick={() => dialogConfirmar.current?.close()}>Cancelar</button>
          </div>
        </form>
      </dialog>
    </section>
  );
}

export function CompraProveedor({ nombre, fecha }: { nombre: string; fecha: string }) {
  const [datos, setDatos] = useState<VistaProveedor | null>(null);
  const [error, setError] = useState("");
  const [compra, setCompra] = useState<CompraForm>(compraVacia());
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [envio, setEnvio] = useState("");
  const [descuento, setDescuento] = useState("");
  const [guardandoEnvio, setGuardandoEnvio] = useState(false);
  const [subiendoFactura, setSubiendoFactura] = useState(false);
  const [facturaAdjuntada, setFacturaAdjuntada] = useState(false);
  const [errorFactura, setErrorFactura] = useState("");
  const [subiendoCarrito, setSubiendoCarrito] = useState(false);
  const [carritoAdjuntado, setCarritoAdjuntado] = useState(false);
  const [errorCarrito, setErrorCarrito] = useState("");
  const [catalogo, setCatalogo] = useState<ProductoParaCompra[]>([]);
  const [productoId, setProductoId] = useState("");
  const [unidades, setUnidades] = useState("");
  const [paquetes, setPaquetes] = useState("");
  const [costo, setCosto] = useState("");
  const [editandoGasto, setEditandoGasto] = useState<FilaCompraProveedor | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const dialogProducto = useRef<HTMLDialogElement>(null);
  const { orden, setOrden, alternar } = useOrden();

  const aplicar = useCallback((vista: VistaProveedor) => {
    setDatos(vista);
    const bloque = vista.bloques.find((item) => item.fecha === fecha);
    setEnvio(bloque?.envio ? String(bloque.envio) : "");
    setDescuento(bloque?.descuento ? String(bloque.descuento) : "");
  }, [fecha]);

  const recargar = useCallback(() => {
    obtenerProveedor(nombre)
      .then(aplicar)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo cargar."));
  }, [nombre, aplicar]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  function abrirProducto() {
    setError("");
    setProductoId("");
    setUnidades("");
    setPaquetes("");
    setCosto("");
    dialogProducto.current?.showModal();
    catalogoCompraProveedor(nombre)
      .then(setCatalogo)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer los productos."));
  }

  function elegirProducto(id: string) {
    setProductoId(id);
    const producto = catalogo.find((item) => item.id === id);
    setUnidades(producto?.unidadesPorPaquete == null ? "" : String(producto.unidadesPorPaquete));
  }

  async function enviarProducto(evento: FormEvent) {
    evento.preventDefault();
    setError("");
    setGuardando(true);
    try {
      await agregarCompra(productoId, {
        fecha,
        proveedor: nombre,
        unidadesPorPaquete: unidades,
        cantidadPaquetes: paquetes,
        costoPorPaquete: costo,
      });
      dialogProducto.current?.close();
      recargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar el producto.");
    } finally {
      setGuardando(false);
    }
  }

  function abrirEditar(fila: FilaCompraProveedor) {
    setEditandoGasto(fila.gastoFabricacion ? fila : null);
    setEditandoId(fila.compraId);
    setCompra({
      fecha: fila.fecha,
      proveedor: nombre,
      unidadesPorPaquete: String(fila.unidadesPorPaquete),
      cantidadPaquetes: String(fila.cantidadPaquetes),
      costoPorPaquete: String(fila.costoPorPaquete),
    });
    abrirCuadro(dialog.current);
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!editandoId) return;
    setError("");
    setGuardando(true);
    try {
      if (editandoGasto) {
        await actualizarGastoFabricacion(editandoGasto.compraId, {
          fecha: compra.fecha,
          proveedor: compra.proveedor,
          nombre: editandoGasto.nombre,
          cantidad: compra.unidadesPorPaquete,
          costoTotal: compra.costoPorPaquete,
          presentacionId: editandoGasto.presentacionId ?? "",
          baseEnvase: Boolean(editandoGasto.baseEnvase),
        });
      } else {
        await actualizarCompra(editandoId, compra);
      }
      setEditandoGasto(null);
      setEditandoId(null);
      setCompra(compraVacia());
      dialog.current?.close();
      recargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar la compra.");
    } finally {
      setGuardando(false);
    }
  }

  async function guardarEnvio(evento: FormEvent) {
    evento.preventDefault();
    setError("");
    setGuardandoEnvio(true);
    try {
      const vista = await guardarEnvioCompra(nombre, fecha, envio, descuento);
      aplicar(vista);
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar el envío.");
    } finally {
      setGuardandoEnvio(false);
    }
  }

  async function adjuntarFactura(archivo: File | undefined) {
    if (!archivo) return;
    setError("");
    setErrorFactura("");
    setFacturaAdjuntada(false);
    setSubiendoFactura(true);
    try {
      await subirFacturaDia(nombre, fecha, archivo);
      setFacturaAdjuntada(true);
      recargar();
    } catch {
      setFacturaAdjuntada(false);
      setErrorFactura("No se pudo adjuntar.");
    } finally {
      setSubiendoFactura(false);
    }
  }

  function pedirQuitarFactura() {
    if (!window.confirm("¿Quitar la factura de esta compra?")) return;
    setError("");
    setErrorFactura("");
    setFacturaAdjuntada(false);
    quitarFacturaDia(nombre, fecha)
      .then(() => recargar())
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo quitar la factura."));
  }

  async function adjuntarCarrito(archivo: File | undefined) {
    if (!archivo) return;
    setError("");
    setErrorCarrito("");
    setCarritoAdjuntado(false);
    setSubiendoCarrito(true);
    try {
      await subirCarritoDia(nombre, fecha, archivo);
      setCarritoAdjuntado(true);
      recargar();
    } catch {
      setCarritoAdjuntado(false);
      setErrorCarrito("No se pudo adjuntar la foto del carrito.");
    } finally {
      setSubiendoCarrito(false);
    }
  }

  function pedirQuitarCarrito() {
    if (!window.confirm("¿Quitar la foto del carrito?")) return;
    setError("");
    setErrorCarrito("");
    setCarritoAdjuntado(false);
    quitarCarritoDia(nombre, fecha)
      .then(() => recargar())
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo quitar la foto del carrito."));
  }

  function pedirEliminar(fila: FilaCompraProveedor) {
    if (!window.confirm("¿Eliminar esta compra?")) return;
    setError("");
    const quitar = fila.gastoFabricacion ? eliminarGastoFabricacion(fila.compraId) : eliminarCompra(fila.compraId);
    quitar
      .then(() => recargar())
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo eliminar la compra."));
  }

  if (!datos && !error) return <p>Cargando…</p>;
  if (error && !datos) return <p className="error">{error}</p>;
  if (!datos) return null;

  const bloque = datos.bloques.find((item) => item.fecha === fecha);
  const filasOrdenadas = ordenarFilas(bloque?.filas ?? [], orden, valorCompraDia);
  const elegido = catalogo.find((item) => item.id === productoId);
  const volver = `/proveedor/${encodeURIComponent(datos.proveedor)}`;

  return (
    <section className="pantalla lista-compra-dia">
      <header className="encabezado">
        <div>
          <h1>Compra del {dia(fecha)} en {datos.proveedor}</h1>
          <p>
            {bloque
              ? `Total gastado ${moneda(bloque.total)}. El envío y el descuento no se reparten en el costo de cada producto.`
              : "Todavía no hay productos en esta fecha."}
          </p>
        </div>
        <a className="secundario enlace" href={volver}>Volver</a>
      </header>

      {error && <p className="error">{error}</p>}

      {bloque && (
        <form className="envio-dia" onSubmit={(evento) => void guardarEnvio(evento)}>
          <label>
            Envío del día
            <input inputMode="decimal" value={envio} placeholder="0" onChange={(evento) => setEnvio(evento.target.value)} />
          </label>
          <label>
            Descuento del día
            <input inputMode="decimal" value={descuento} placeholder="0" onChange={(evento) => setDescuento(evento.target.value)} />
          </label>
          <button type="submit" className="texto" disabled={guardandoEnvio}>
            {guardandoEnvio ? "Guardando…" : "Guardar"}
          </button>
          <FacturaDia
            proveedor={datos.proveedor}
            fecha={fecha}
            tieneFactura={bloque.tieneFactura}
            nombreFactura={bloque.nombreFactura}
            subiendo={subiendoFactura}
            onAdjuntar={(archivo) => void adjuntarFactura(archivo)}
            onQuitar={pedirQuitarFactura}
          />
          <CarritoDia
            proveedor={datos.proveedor}
            fecha={fecha}
            tieneCarrito={bloque.tieneCarrito}
            nombreCarrito={bloque.nombreCarrito}
            subiendo={subiendoCarrito}
            onAdjuntar={(archivo) => void adjuntarCarrito(archivo)}
            onQuitar={pedirQuitarCarrito}
          />
        </form>
      )}

      {facturaAdjuntada && <p className="ok">Adjuntada correctamente.</p>}
      {errorFactura && <p className="error">{errorFactura}</p>}
      {carritoAdjuntado && <p className="ok">Foto del carrito adjuntada.</p>}
      {errorCarrito && <p className="error">{errorCarrito}</p>}

      <div className="barra-grilla">
        <h2>Productos</h2>
        <button type="button" className="boton" onClick={abrirProducto}>+ Producto</button>
      </div>

      <div className="tabla-wrap solo-escritorio">
        <table>
          <thead>
            <tr>
              <CabeceraOrden campo="fecha" orden={orden} onOrden={alternar}>Fecha</CabeceraOrden>
              <CabeceraOrden campo="nombre" orden={orden} onOrden={alternar}>Producto</CabeceraOrden>
              <CabeceraOrden campo="detalle" orden={orden} onOrden={alternar}>Detalle</CabeceraOrden>
              <CabeceraOrden campo="unidadesPorPaquete" orden={orden} onOrden={alternar}>Unidades x paquete</CabeceraOrden>
              <CabeceraOrden campo="cantidadPaquetes" orden={orden} onOrden={alternar}>Paquetes</CabeceraOrden>
              <CabeceraOrden campo="costoPorPaquete" orden={orden} onOrden={alternar}>Costo x paquete</CabeceraOrden>
              <CabeceraOrden campo="costoTotal" orden={orden} onOrden={alternar}>Costo total paquetes</CabeceraOrden>
              <CabeceraOrden campo="unidadesTotales" orden={orden} onOrden={alternar}>Unidades totales</CabeceraOrden>
              <CabeceraOrden campo="costoPorUnidad" orden={orden} onOrden={alternar}>Costo x unidad</CabeceraOrden>
              <CabeceraOrden campo="paquetesPosibles" orden={orden} onOrden={alternar}>Total de paquetes comprados</CabeceraOrden>
              <CabeceraOrden campo="unidadesPorPaqueteVenta" orden={orden} onOrden={alternar}>Unidades x pack venta</CabeceraOrden>
              <CabeceraOrden campo="costoBase" orden={orden} onOrden={alternar}>Costo base x pack</CabeceraOrden>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filasOrdenadas.map((fila) => (
              <Fila key={fila.compraId} fila={fila} onEditar={() => abrirEditar(fila)} onEliminar={() => pedirEliminar(fila)} />
            ))}
            {(!bloque || bloque.filas.length === 0) && (
              <tr>
                <td colSpan={13}>No hay productos en esta fecha.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <OrdenMovil campos={CAMPOS_COMPRA_DIA} orden={orden} onCambiar={setOrden} />
      <div className="tarjetas-registros">
        {(!bloque || bloque.filas.length === 0) && <p>No hay productos en esta fecha.</p>}
        {filasOrdenadas.map((fila) => (
          <article key={fila.compraId} className="tarjeta-registro con-titulo">
            <div className="tarjeta-titulo">
              <span>Producto</span>
              <strong>
                {fila.gastoFabricacion ? fila.nombre : (
                  <a className="enlace" href={`/producto/${fila.productoId}`}>{fila.nombre}</a>
                )}
                {fila.detalle ? ` · ${fila.detalle}` : ""}
              </strong>
            </div>
            <div className="tarjeta-columnas con-foto">
              <dl>
                <div>
                  <dt>Fecha</dt>
                  <dd className="fecha-celeste">{dia(fila.fecha)}</dd>
                </div>
                <div>
                  <dt>Unidades x paquete</dt>
                  <dd>{cantidad(fila.unidadesPorPaquete)}</dd>
                </div>
                <div>
                  <dt>Paquetes</dt>
                  <dd>{cantidad(fila.cantidadPaquetes)}</dd>
                </div>
              </dl>
              <dl>
                <div>
                  <dt>Costo x paquete</dt>
                  <dd>{moneda(fila.costoPorPaquete)}</dd>
                </div>
                <div>
                  <dt>Costo total</dt>
                  <dd className="pastilla-positiva">{moneda(fila.costoTotal)}</dd>
                </div>
                <div>
                  <dt>Costo x unidad</dt>
                  <dd className="pastilla-positiva">{moneda(fila.costoPorUnidad)}</dd>
                </div>
              </dl>
              {fila.imagen ? <img className="foto" src={`/imagenes/${fila.imagen}`} alt="" /> : <span className="sin-foto">Sin foto</span>}
            </div>
            <div className="acciones-tarjeta">
              <AccionesFila onEditar={() => abrirEditar(fila)} onEliminar={() => pedirEliminar(fila)} />
            </div>
          </article>
        ))}
      </div>

      <dialog ref={dialogProducto} className="modal" onClick={(evento) => { if (evento.target === dialogProducto.current) dialogProducto.current?.close(); }}>
        <form className="formulario modal-contenido" onSubmit={(evento) => void enviarProducto(evento)}>
          <fieldset>
            <legend>Agregar producto</legend>
            <div className="grilla">
              <label>
                Producto
                <select value={productoId} onChange={(evento) => elegirProducto(evento.target.value)} required>
                  <option value="">Elegir</option>
                  {catalogo.some((item) => item.compradoAqui) && (
                    <optgroup label="Ya comprados acá">
                      {catalogo.filter((item) => item.compradoAqui).map((item) => (
                        <option key={item.id} value={item.id}>{item.nombre}</option>
                      ))}
                    </optgroup>
                  )}
                  {catalogo.some((item) => !item.compradoAqui) && (
                    <optgroup label="Otros productos">
                      {catalogo.filter((item) => !item.compradoAqui).map((item) => (
                        <option key={item.id} value={item.id}>{item.nombre}</option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>
              {elegido && (elegido.imagen
                ? <img className="foto" src={`/imagenes/${elegido.imagen}`} alt="" />
                : <span className="sin-foto">Sin foto</span>)}
              <label>
                Unidades por paquete
                <input inputMode="decimal" value={unidades} onChange={(evento) => setUnidades(evento.target.value)} required />
              </label>
              <label>
                Cantidad de paquetes
                <input inputMode="decimal" value={paquetes} onChange={(evento) => setPaquetes(evento.target.value)} required />
              </label>
              <label>
                Costo por paquete
                <input inputMode="decimal" value={costo} onChange={(evento) => setCosto(evento.target.value)} required />
              </label>
            </div>
          </fieldset>
          {error && <p className="error">{error}</p>}
          <div className="acciones">
            <button className="boton" type="submit" disabled={guardando}>{guardando ? "Guardando…" : "Agregar"}</button>
            <button type="button" className="secundario" onClick={() => dialogProducto.current?.close()}>Cerrar</button>
          </div>
        </form>
      </dialog>

      <dialog ref={dialog} className="modal" tabIndex={-1} onClick={(evento) => { if (evento.target === dialog.current) dialog.current?.close(); }}>
        <form className="formulario modal-contenido" onSubmit={(evento) => void enviar(evento)}>
          <fieldset>
            <legend>Editar compra</legend>
            <div className="grilla">
              <label>
                Fecha
                <input type="date" value={compra.fecha} onChange={(evento) => setCompra({ ...compra, fecha: evento.target.value })} required />
              </label>
              <SelectorProveedor value={compra.proveedor} permitirAlta={false} onChange={(proveedor) => setCompra({ ...compra, proveedor })} />
              <label>
                {editandoGasto ? "Cantidad" : "Unidades por paquete"}
                <input inputMode="decimal" value={compra.unidadesPorPaquete} onChange={(evento) => setCompra({ ...compra, unidadesPorPaquete: evento.target.value })} required />
              </label>
              {!editandoGasto && (
                <label>
                  Cantidad de paquetes
                  <input inputMode="decimal" value={compra.cantidadPaquetes} onChange={(evento) => setCompra({ ...compra, cantidadPaquetes: evento.target.value })} required />
                </label>
              )}
              <label>
                {editandoGasto ? "Costo total" : "Costo por paquete"}
                <input inputMode="decimal" value={compra.costoPorPaquete} onChange={(evento) => setCompra({ ...compra, costoPorPaquete: evento.target.value })} required />
              </label>
            </div>
          </fieldset>
          <div className="acciones">
            <button className="boton" type="submit" disabled={guardando}>{guardando ? "Guardando…" : "Guardar cambios"}</button>
            <button
              type="button"
              className="secundario"
              onClick={() => {
                setEditandoGasto(null);
                setEditandoId(null);
                setCompra(compraVacia());
                dialog.current?.close();
              }}
            >
              Cerrar
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}

function FacturaDia({
  proveedor,
  fecha,
  tieneFactura,
  nombreFactura,
  subiendo,
  onAdjuntar,
  onQuitar,
}: {
  proveedor: string;
  fecha: string;
  tieneFactura: boolean;
  nombreFactura: string | null;
  subiendo: boolean;
  onAdjuntar: (archivo: File | undefined) => void;
  onQuitar: () => void;
}) {
  const factura = useRef<HTMLInputElement>(null);
  return (
    <div className="factura-dia">
      <input
        ref={factura}
        type="file"
        accept="application/pdf,image/*"
        hidden
        onChange={(evento) => {
          onAdjuntar(evento.target.files?.[0]);
          evento.target.value = "";
        }}
      />
      <button type="button" className="texto" disabled={subiendo} onClick={() => factura.current?.click()}>
        {subiendo ? "Subiendo…" : "Adjuntar factura"}
      </button>
      {tieneFactura && (
        <>
          <a className="texto enlace" href={urlFacturaDia(proveedor, fecha)} target="_blank" rel="noreferrer" title={nombreFactura ?? undefined}>
            Ver
          </a>
          <button type="button" className="texto" onClick={onQuitar}>Quitar</button>
        </>
      )}
    </div>
  );
}

function CarritoDia({
  proveedor,
  fecha,
  tieneCarrito,
  nombreCarrito,
  subiendo,
  onAdjuntar,
  onQuitar,
}: {
  proveedor: string;
  fecha: string;
  tieneCarrito: boolean;
  nombreCarrito: string | null;
  subiendo: boolean;
  onAdjuntar: (archivo: File | undefined) => void;
  onQuitar: () => void;
}) {
  const archivo = useRef<HTMLInputElement>(null);
  return (
    <div className="factura-dia">
      <input
        ref={archivo}
        type="file"
        accept="image/*"
        hidden
        onChange={(evento) => {
          onAdjuntar(evento.target.files?.[0]);
          evento.target.value = "";
        }}
      />
      <button type="button" className="texto" disabled={subiendo} onClick={() => archivo.current?.click()}>
        {subiendo ? "Subiendo…" : "Carrito"}
      </button>
      {tieneCarrito && (
        <>
          <a className="texto enlace" href={urlCarritoDia(proveedor, fecha)} target="_blank" rel="noreferrer" title={nombreCarrito ?? undefined}>
            Ver carrito
          </a>
          <button type="button" className="texto" onClick={onQuitar}>Quitar carrito</button>
        </>
      )}
    </div>
  );
}

function CeldaFoto({ imagen, children }: { imagen: string | null; children: ReactNode }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  if (!imagen) return <td>{children}</td>;
  return (
    <td
      className="celda-foto-hover"
      onMouseEnter={(evento) => {
        const caja = evento.currentTarget.getBoundingClientRect();
        const ancho = 112;
        const x = caja.right + 8 + ancho > window.innerWidth ? Math.max(8, caja.left - ancho - 8) : caja.right + 8;
        const y = Math.min(caja.top, window.innerHeight - ancho - 8);
        setPos({ x, y });
      }}
      onMouseLeave={() => setPos(null)}
    >
      {children}
      {pos && <img className="foto-hover" src={`/imagenes/${imagen}`} alt="" style={{ left: pos.x, top: pos.y }} />}
    </td>
  );
}

function Fila({
  fila,
  onEditar,
  onEliminar,
}: {
  fila: FilaCompraProveedor;
  onEditar: () => void;
  onEliminar: () => void;
}) {
  const abreProducto = !fila.gastoFabricacion && Boolean(fila.productoId);
  return (
    <tr
      className={abreProducto ? "fila-click" : undefined}
      onClick={abreProducto ? () => { window.location.href = `/producto/${fila.productoId}`; } : undefined}
    >
      <td>{dia(fila.fecha)}</td>
      <CeldaFoto imagen={fila.imagen}>{fila.nombre}</CeldaFoto>
      <CeldaFoto imagen={fila.imagen}>{fila.detalle}</CeldaFoto>
      <td>{cantidad(fila.unidadesPorPaquete)}</td>
      <td>{cantidad(fila.cantidadPaquetes)}</td>
      <td>{moneda(fila.costoPorPaquete)}</td>
      <td>{moneda(fila.costoTotal)}</td>
      <td>{cantidad(fila.unidadesTotales)}</td>
      <td>{moneda(fila.costoPorUnidad)}</td>
      <td>{celda(fila.paquetesPosibles)}</td>
      <td>{celda(fila.unidadesPorPaqueteVenta)}</td>
      <td>{celda(fila.costoBase, true)}</td>
      <td className="celda-acciones" onClick={(evento) => evento.stopPropagation()}>
        <AccionesFila onEditar={onEditar} onEliminar={onEliminar} />
      </td>
    </tr>
  );
}
