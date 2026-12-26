import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { abrirCuadro } from "../abrirCuadro";
import { achicarImagen } from "../achicarImagen";
import { ayudaKpi } from "../ayudaKpis";
import { AccionesFila } from "../components/AccionesFila";
import { EtiquetaKpi } from "../components/EtiquetaKpi";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { NumeroCopiable } from "../components/NumeroCopiable";
import { OrdenMovil } from "../components/OrdenMovil";
import { PublicacionTienda } from "../components/PublicacionTienda";
import { TituloPublicacion } from "../components/TituloPublicacion";
import { EstadoPublicacion } from "../components/EstadoPublicacion";
import { gananciaDeAviso, packDeAviso, precioDeAviso, recibidoDeAviso, relacionDeAviso, stockDeAviso, stockTotalUnificado, totalVendidoUnificado, vendidoDeAviso, type PestanaPublicacion } from "../stockPublicaciones";
import { CambiarFoto } from "../components/CambiarFoto";
import { SelectorProveedor } from "../components/SelectorProveedor";
import {
  actualizarCompra,
  actualizarProducto,
  actualizarPublicacion,
  agregarCompra,
  agregarPublicacion,
  eliminarCompra,
  eliminarPublicacion,
  cantidad,
  claseRelacion,
  compraVacia,
  moneda,
  obtenerProducto,
  obtenerPublicacionTienda,
  publicacionVacia,
  type CompraForm,
  type CuentaMl,
  type DetalleProducto as Datos,
  type FilaPublicacionDetalle,
  type PublicacionForm,
  type FilaCompra,
  type PublicacionTiendaDetalle,
} from "../api";
import { ordenarFilas, type EstadoOrden } from "../ordenar";
import { CAMPOS_PUBLICACION, valorOrdenPublicacion } from "../ordenarPublicaciones";
import { useOrden } from "../useOrden";

const CAMPOS_COMPRAS = [
  { id: "fecha", etiqueta: "Fecha" },
  { id: "proveedor", etiqueta: "Proveedor" },
  { id: "unidadesPorPaquete", etiqueta: "Unidades por paquete" },
  { id: "cantidadPaquetes", etiqueta: "Cantidad de paquetes" },
  { id: "costoPorPaquete", etiqueta: "Costo por paquete" },
  { id: "costoTotal", etiqueta: "Costo total" },
  { id: "unidadesTotales", etiqueta: "Unidades totales" },
  { id: "costoPorUnidad", etiqueta: "Costo por unidad" },
];

function valorCompra(fila: FilaCompra, campo: string): unknown {
  if (campo === "fecha") return fila.fecha;
  if (campo === "proveedor") return fila.proveedor || "Sin asignar";
  if (campo === "unidadesPorPaquete") return fila.unidadesPorPaquete;
  if (campo === "cantidadPaquetes") return fila.cantidadPaquetes;
  if (campo === "costoPorPaquete") return fila.costoPorPaquete;
  if (campo === "costoTotal") return fila.costoTotal;
  if (campo === "unidadesTotales") return fila.unidadesTotales;
  if (campo === "costoPorUnidad") return fila.costoPorUnidad;
  return null;
}

function dia(fecha: string): string {
  const [anio, mes, diaMes] = fecha.split("-");
  if (!anio || !mes || !diaMes) return fecha;
  return `${diaMes}/${mes}/${anio}`;
}

function cuentaDe(fila: FilaPublicacionDetalle): CuentaMl {
  return fila.cuenta === "ALP" ? "ALP" : "Alpodox";
}

function publicacionAForm(fila: FilaPublicacionDetalle): PublicacionForm {
  return {
    cuenta: cuentaDe(fila),
    numeroPublicacion: fila.numeroPublicacion ?? "",
    unidadesPorPaqueteVenta: fila.unidadesPorPaqueteVenta > 0 ? String(fila.unidadesPorPaqueteVenta) : "",
  };
}

function TablaPublicaciones({
  filas,
  orden,
  onOrden,
  onEditar,
  onEliminar,
}: {
  filas: FilaPublicacionDetalle[];
  orden: EstadoOrden;
  onOrden: (campo: string) => void;
  onEditar: (fila: FilaPublicacionDetalle) => void;
  onEliminar: (fila: FilaPublicacionDetalle) => void;
}) {
  return (
    <div className="tabla-wrap tabla-publicaciones-acotada tabla-ajusta">
      <table className="tabla-publicaciones">
        <colgroup>
          <col className="col-numero" />
          <col className="col-texto col-oculta-800" />
          <col className="col-estado" />
          <col className="col-pack" />
          <col className="col-monto" />
          <col className="col-pack" />
          <col className="col-pack" />
          <col className="col-monto" />
          <col className="col-monto" />
          <col className="col-relacion" />
          <col className="col-acciones" />
        </colgroup>
        <thead>
          <tr>
            <CabeceraOrden campo="numero" orden={orden} onOrden={onOrden}>Número</CabeceraOrden>
            <CabeceraOrden campo="titulo" orden={orden} onOrden={onOrden} className="col-oculta-800">Título</CabeceraOrden>
            <CabeceraOrden campo="estado" orden={orden} onOrden={onOrden}>Estado</CabeceraOrden>
            <CabeceraOrden campo="pack" orden={orden} onOrden={onOrden}>Pack venta</CabeceraOrden>
            <CabeceraOrden campo="precio" orden={orden} onOrden={onOrden}>Precio publicado</CabeceraOrden>
            <CabeceraOrden campo="stock" orden={orden} onOrden={onOrden}>Stock</CabeceraOrden>
            <CabeceraOrden campo="vendido" orden={orden} onOrden={onOrden}>Vendido</CabeceraOrden>
            <CabeceraOrden campo="recibido" orden={orden} onOrden={onOrden}>Total recibido</CabeceraOrden>
            <CabeceraOrden campo="ganancia" orden={orden} onOrden={onOrden}>Ganancia</CabeceraOrden>
            <CabeceraOrden campo="relacion" orden={orden} onOrden={onOrden}>Ganancia / costo</CabeceraOrden>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {filas.length === 0 && (
            <tr>
              <td colSpan={11}>No hay publicaciones en esta cuenta.</td>
            </tr>
          )}
          {filas.map((fila) => (
            <tr key={fila.id}>
              <td><NumeroCopiable numero={fila.numeroPublicacion} /></td>
              <td className="celda-titulo col-oculta-800"><TituloPublicacion fila={fila} /></td>
              <td><EstadoPublicacion fila={fila} /></td>
              <td>{packDeAviso(fila)}</td>
              <td>{precioDeAviso(fila)}</td>
              <td>{stockDeAviso(fila)}</td>
              <td>{vendidoDeAviso(fila)}</td>
              <td>{recibidoDeAviso(fila)}</td>
              <td>{gananciaDeAviso(fila)}</td>
              <td className={fila.recibidoLeido == null || !(fila.unidadesPorPaqueteVenta > 0) ? undefined : claseRelacion(fila.relacion)}>{relacionDeAviso(fila)}</td>
              <td className="celda-acciones">
                <AccionesFila onEditar={() => onEditar(fila)} onEliminar={() => onEliminar(fila)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function clasePastilla(valor: number): string {
  if (valor > 0) return "pastilla-positiva";
  if (valor < 0) return "pastilla-negativa";
  return "pastilla-neutra";
}

function Campos({ filas }: { filas: { etiqueta: string; valor: ReactNode; clase?: string }[] }) {
  return (
    <dl>
      {filas.map((fila) => (
        <div key={fila.etiqueta}>
          <dt>{fila.etiqueta}</dt>
          <dd className={fila.clase}>{fila.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

function TarjetasPublicaciones({
  filas,
  onEditar,
  onEliminar,
}: {
  filas: FilaPublicacionDetalle[];
  onEditar: (fila: FilaPublicacionDetalle) => void;
  onEliminar: (fila: FilaPublicacionDetalle) => void;
}) {
  if (filas.length === 0) return <p>No hay publicaciones en esta cuenta.</p>;
  return (
    <div className="tarjetas-registros">
      {filas.map((fila) => (
        <article key={fila.id} className="tarjeta-registro con-titulo">
          <div className="tarjeta-titulo">
            <span>Título</span>
            <strong><TituloPublicacion fila={fila} /></strong>
          </div>
          <div className="tarjeta-columnas">
            <Campos
              filas={[
                { etiqueta: "Número", valor: <NumeroCopiable numero={fila.numeroPublicacion} /> },
                { etiqueta: "Estado", valor: <EstadoPublicacion fila={fila} /> },
                { etiqueta: "Pack venta", valor: packDeAviso(fila), clase: "fecha-celeste" },
                { etiqueta: "Precio publicado", valor: precioDeAviso(fila) },
                { etiqueta: "Stock", valor: stockDeAviso(fila) },
                { etiqueta: "Vendido", valor: vendidoDeAviso(fila) },
              ]}
            />
            <Campos
              filas={[
                { etiqueta: "Total recibido", valor: recibidoDeAviso(fila) },
                { etiqueta: "Ganancia", valor: gananciaDeAviso(fila) },
                { etiqueta: "Ganancia / costo", valor: relacionDeAviso(fila), clase: fila.recibidoLeido == null || !(fila.unidadesPorPaqueteVenta > 0) ? undefined : clasePastilla(fila.relacion) },
              ]}
            />
          </div>
          <div className="acciones-tarjeta">
            <AccionesFila onEditar={() => onEditar(fila)} onEliminar={() => onEliminar(fila)} />
          </div>
        </article>
      ))}
    </div>
  );
}

export function DetalleProducto({ id }: { id: string }) {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [compra, setCompra] = useState<CompraForm>(compraVacia());
  const [guardandoCompra, setGuardandoCompra] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editandoPublicacionId, setEditandoPublicacionId] = useState<string | null>(null);
  const [cuentaNueva, setCuentaNueva] = useState<CuentaMl>("Alpodox");
  const [cuentaVista, setCuentaVista] = useState<PestanaPublicacion>("Alpodox");
  const [tienda, setTienda] = useState<PublicacionTiendaDetalle | null>(null);
  const [tiendaLista, setTiendaLista] = useState(false);
  const [errorTienda, setErrorTienda] = useState("");
  const [publicacion, setPublicacion] = useState<PublicacionForm>(publicacionVacia());
  const [guardandoPublicacion, setGuardandoPublicacion] = useState(false);
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const dialogCompra = useRef<HTMLDialogElement>(null);
  const dialogPublicacion = useRef<HTMLDialogElement>(null);
  const dialogListaPublicaciones = useRef<HTMLDialogElement>(null);
  const ordenCompras = useOrden();
  const ordenPublicaciones = useOrden();

  useEffect(() => {
    obtenerProducto(id)
      .then((res) => {
        setDatos(res);
      })
      .catch((causa: unknown) => {
        const mensaje = causa instanceof Error ? causa.message : "No se pudo leer el producto.";
        if (mensaje === "fabricacion") {
          window.location.assign(`/producto/${id}/fabricacion`);
          return;
        }
        setError(mensaje);
      });
  }, [id]);

  useEffect(() => {
    setTiendaLista(false);
    setErrorTienda("");
    obtenerPublicacionTienda(id)
      .then(setTienda)
      .catch((causa: unknown) => {
        setTienda(null);
        setErrorTienda(causa instanceof Error ? causa.message : "No se pudo leer Tienda Nube.");
      })
      .finally(() => setTiendaLista(true));
  }, [id]);

  const compras = datos?.compras ?? [];
  const publicaciones = datos?.publicaciones ?? [];

  const publicacionesAlpodox = useMemo(() => {
    return publicaciones.filter((fila) => cuentaDe(fila) === "Alpodox");
  }, [publicaciones]);

  const publicacionesAlp = useMemo(() => {
    return publicaciones.filter((fila) => cuentaDe(fila) === "ALP");
  }, [publicaciones]);
  const comprasOrdenadas = useMemo(
    () => ordenarFilas(compras, ordenCompras.orden, valorCompra),
    [compras, ordenCompras.orden],
  );
  const publicacionesVista = cuentaVista === "Alpodox" ? publicacionesAlpodox : publicacionesAlp;
  const publicacionesOrdenadas = useMemo(
    () => ordenarFilas(publicacionesVista, ordenPublicaciones.orden, valorOrdenPublicacion),
    [publicacionesVista, ordenPublicaciones.orden],
  );

  async function enviarCompra(evento: FormEvent) {
    evento.preventDefault();
    setError("");
    setGuardandoCompra(true);
    try {
      setDatos(
        editandoId ? await actualizarCompra(editandoId, compra, id) : await agregarCompra(id, compra),
      );
      setCompra(compraVacia());
      setEditandoId(null);
      dialogCompra.current?.close();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar la compra.");
    } finally {
      setGuardandoCompra(false);
    }
  }

  async function enviarPublicacion(evento: FormEvent) {
    evento.preventDefault();
    setError("");
    setGuardandoPublicacion(true);
    const cuentaGuardada = publicacion.cuenta;
    try {
      setDatos(
        editandoPublicacionId
          ? await actualizarPublicacion(editandoPublicacionId, publicacion, id)
          : await agregarPublicacion(id, publicacion),
      );
      setPublicacion(publicacionVacia(cuentaGuardada));
      setCuentaNueva(cuentaGuardada);
      setEditandoPublicacionId(null);
      dialogPublicacion.current?.close();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar la publicación.");
    } finally {
      setGuardandoPublicacion(false);
    }
  }

  function abrirEditarPublicacion(fila: FilaPublicacionDetalle) {
    const cuenta = cuentaDe(fila);
    setCuentaVista(cuenta);
    setCuentaNueva(cuenta);
    setEditandoPublicacionId(fila.id);
    setPublicacion(publicacionAForm(fila));
    dialogPublicacion.current?.showModal();
  }

  function pedirEliminarPublicacion(fila: FilaPublicacionDetalle) {
    if (!window.confirm("¿Eliminar esta publicación?")) return;
    setError("");
    eliminarPublicacion(fila.id, id)
      .then(setDatos)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo eliminar la publicación."));
  }

  function abrirNuevaPublicacion(cuenta: CuentaMl) {
    setCuentaVista(cuenta);
    setEditandoPublicacionId(null);
    setCuentaNueva(cuenta);
    setPublicacion(publicacionVacia(cuenta));
    dialogPublicacion.current?.showModal();
  }

  async function cambiarFoto(archivo: File) {
    if (!datos) return;
    setError("");
    setSubiendoFoto(true);
    try {
      const imagen = await achicarImagen(archivo);
      await actualizarProducto(id, { nombre: datos.nombre, detalle: datos.detalle, imagen });
      setDatos(await obtenerProducto(id));
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo cambiar la foto.");
    } finally {
      setSubiendoFoto(false);
    }
  }

  if (!datos && !error) return <p>Cargando…</p>;
  if (!datos) return <p className="error">{error || "No se pudo cargar el producto."}</p>;

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div className="producto-cabeza">
          <CambiarFoto imagen={datos.imagen} ocupado={subiendoFoto} onArchivo={(archivo) => void cambiarFoto(archivo)} />
          <div className="titulo-accion">
            <div>
              <h1>{datos.nombre}</h1>
              <p>{datos.detalle}</p>
            </div>
            <a className="volver" href="/productos">Volver</a>
          </div>
        </div>
        <div className="resumen">
          <article>
            <EtiquetaKpi nombre="Unidades totales" ayuda={ayudaKpi.unidadesTotales} />
            <strong>{Number.isFinite(datos.unidadesTotales) ? cantidad(datos.unidadesTotales) : "—"}</strong>
          </article>
          <article>
            <EtiquetaKpi nombre="Costo del paquete" ayuda={ayudaKpi.costoPaquete} />
            <strong>{Number.isFinite(datos.costoPaqueteVenta) && datos.costoPaqueteVenta > 0 ? moneda(datos.costoPaqueteVenta) : "—"}</strong>
          </article>
          <article>
            <EtiquetaKpi nombre="Total de paquetes comprados" ayuda={ayudaKpi.paquetesComprados} />
            <strong>{datos.paquetesAVender != null && Number.isFinite(datos.paquetesAVender) ? cantidad(datos.paquetesAVender) : "—"}</strong>
          </article>
          <article>
            <EtiquetaKpi nombre="Stock total unificado" ayuda={ayudaKpi.stockUnificado} />
            <strong>{errorTienda ? "No se pudo leer Tienda Nube" : stockTotalUnificado(publicaciones, tienda, tiendaLista)}</strong>
          </article>
          <article>
            <EtiquetaKpi nombre="Total vendido" ayuda={ayudaKpi.totalVendido} />
            <strong>{errorTienda ? "No se pudo leer Tienda Nube" : totalVendidoUnificado(publicaciones, tienda, tiendaLista)}</strong>
          </article>
          <article>
            <EtiquetaKpi nombre="Total invertido" ayuda={ayudaKpi.totalInvertidoProducto} />
            <strong>{Number.isFinite(datos.totalInvertido) ? moneda(datos.totalInvertido) : "—"}</strong>
          </article>
        </div>
      </header>

      <div className="cuerpo cuerpo-detalle">
      <div className="barra-grilla">
        <h2>Compras</h2>
        <div className="barra-acciones">
          <button type="button" className="boton solo-celular" onClick={() => dialogListaPublicaciones.current?.showModal()}>
            Ver publicaciones
          </button>
          <button type="button" className="boton" onClick={() => { setEditandoId(null); setCompra(compraVacia()); abrirCuadro(dialogCompra.current); }}>
            + Compra
          </button>
        </div>
      </div>
      <p className="nota">El costo por unidad sale del precio del paquete. El envío y el descuento del día se cargan en Compras del proveedor y no entran en este costo ni en la ganancia de la publicación.</p>
      <div className="tabla-wrap tabla-compras tabla-ajusta solo-escritorio">
        <table>
          <colgroup>
            <col className="col-fecha" />
            <col className="col-texto" />
            <col className="col-cant" />
            <col className="col-cant" />
            <col className="col-monto" />
            <col className="col-monto col-oculta-1200" />
            <col className="col-cant" />
            <col className="col-monto" />
            <col className="col-acciones" />
          </colgroup>
          <thead>
            <tr>
              <CabeceraOrden campo="fecha" orden={ordenCompras.orden} onOrden={ordenCompras.alternar}>Fecha</CabeceraOrden>
              <CabeceraOrden campo="proveedor" orden={ordenCompras.orden} onOrden={ordenCompras.alternar}>Proveedor</CabeceraOrden>
              <CabeceraOrden campo="unidadesPorPaquete" orden={ordenCompras.orden} onOrden={ordenCompras.alternar}>Unidades por paquete</CabeceraOrden>
              <CabeceraOrden campo="cantidadPaquetes" orden={ordenCompras.orden} onOrden={ordenCompras.alternar}>Cantidad de paquetes</CabeceraOrden>
              <CabeceraOrden campo="costoPorPaquete" orden={ordenCompras.orden} onOrden={ordenCompras.alternar}>Costo por paquete</CabeceraOrden>
              <CabeceraOrden campo="costoTotal" orden={ordenCompras.orden} onOrden={ordenCompras.alternar} className="col-oculta-1200">Costo total</CabeceraOrden>
              <CabeceraOrden campo="unidadesTotales" orden={ordenCompras.orden} onOrden={ordenCompras.alternar}>Unidades totales</CabeceraOrden>
              <CabeceraOrden campo="costoPorUnidad" orden={ordenCompras.orden} onOrden={ordenCompras.alternar}>Costo por unidad</CabeceraOrden>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {comprasOrdenadas.map((fila) => (
              <tr key={fila.id}>
                <td>{dia(fila.fecha)}</td>
                <td>{fila.proveedor || "Sin asignar"}</td>
                <td>{cantidad(fila.unidadesPorPaquete)}</td>
                <td>{cantidad(fila.cantidadPaquetes)}</td>
                <td>{moneda(fila.costoPorPaquete)}</td>
                <td className="col-oculta-1200">{moneda(fila.costoTotal)}</td>
                <td>{cantidad(fila.unidadesTotales)}</td>
                <td>{moneda(fila.costoPorUnidad)}</td>
                <td>
                  <AccionesFila
                    onEditar={() => {
                      setEditandoId(fila.id);
                      abrirCuadro(dialogCompra.current);
                      setCompra({
                        fecha: fila.fecha,
                        proveedor: fila.proveedor || "",
                        unidadesPorPaquete: String(fila.unidadesPorPaquete),
                        cantidadPaquetes: String(fila.cantidadPaquetes),
                        costoPorPaquete: String(fila.costoPorPaquete),
                      });
                    }}
                    onEliminar={() => {
                      if (!window.confirm("¿Eliminar esta compra?")) return;
                      setError("");
                      eliminarCompra(fila.id, id)
                        .then(setDatos)
                        .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo eliminar la compra."));
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <OrdenMovil campos={CAMPOS_COMPRAS} orden={ordenCompras.orden} onCambiar={ordenCompras.setOrden} />
      <div className="tarjetas-registros">
        {comprasOrdenadas.map((fila) => (
          <article key={fila.id} className="tarjeta-registro">
            <div className="tarjeta-columnas">
              <Campos
                filas={[
                  { etiqueta: "Fecha", valor: dia(fila.fecha), clase: "fecha-celeste" },
                  { etiqueta: "Proveedor", valor: fila.proveedor || "Sin asignar", clase: "pastilla-dorado" },
                  { etiqueta: "Unidades por paquete", valor: cantidad(fila.unidadesPorPaquete) },
                  { etiqueta: "Cantidad de paquetes", valor: cantidad(fila.cantidadPaquetes) },
                ]}
              />
              <Campos
                filas={[
                  { etiqueta: "Costo por paquete", valor: moneda(fila.costoPorPaquete) },
                  { etiqueta: "Costo total", valor: moneda(fila.costoTotal), clase: "pastilla-positiva" },
                  { etiqueta: "Unidades totales", valor: cantidad(fila.unidadesTotales) },
                  { etiqueta: "Costo por unidad", valor: moneda(fila.costoPorUnidad) },
                ]}
              />
            </div>
            <div className="acciones-tarjeta">
            <AccionesFila
              onEditar={() => {
                setEditandoId(fila.id);
                abrirCuadro(dialogCompra.current);
                setCompra({
                  fecha: fila.fecha,
                  proveedor: fila.proveedor || "",
                  unidadesPorPaquete: String(fila.unidadesPorPaquete),
                  cantidadPaquetes: String(fila.cantidadPaquetes),
                  costoPorPaquete: String(fila.costoPorPaquete),
                });
              }}
              onEliminar={() => {
                if (!window.confirm("¿Eliminar esta compra?")) return;
                setError("");
                eliminarCompra(fila.id, id)
                  .then(setDatos)
                  .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo eliminar la compra."));
              }}
            />
            </div>
          </article>
        ))}
      </div>

      <div className="solo-escritorio">
      <div className="barra-grilla">
        <h2>Publicaciones</h2>
        {cuentaVista !== "Tienda Nube" && (
          <button type="button" className="boton" onClick={() => abrirNuevaPublicacion(cuentaVista)}>+ Publicación</button>
        )}
      </div>
      <div className="publicaciones-cuentas">
        <div className="pestanas-cuenta" role="tablist">
          <button type="button" role="tab" aria-selected={cuentaVista === "Alpodox"} className={cuentaVista === "Alpodox" ? "boton" : "texto"} onClick={() => setCuentaVista("Alpodox")}>Alpodox</button>
          <button type="button" role="tab" aria-selected={cuentaVista === "ALP"} className={cuentaVista === "ALP" ? "boton" : "texto"} onClick={() => setCuentaVista("ALP")}>ALP</button>
          <button type="button" role="tab" aria-selected={cuentaVista === "Tienda Nube"} className={cuentaVista === "Tienda Nube" ? "boton" : "texto"} onClick={() => setCuentaVista("Tienda Nube")}>Tienda Nube</button>
        </div>
        {cuentaVista === "Tienda Nube" ? (
          <PublicacionTienda publicacion={tienda} cargando={!tiendaLista} error={errorTienda} />
        ) : (
          <TablaPublicaciones
            filas={publicacionesOrdenadas}
            orden={ordenPublicaciones.orden}
            onOrden={ordenPublicaciones.alternar}
            onEditar={abrirEditarPublicacion}
            onEliminar={pedirEliminarPublicacion}
          />
        )}
      </div>
      </div>

      {error && <p className="error">{error}</p>}
      </div>

      <dialog ref={dialogListaPublicaciones} className="modal" onClick={(evento) => { if (evento.target === dialogListaPublicaciones.current) dialogListaPublicaciones.current?.close(); }}>
        <div className="modal-contenido">
          <div className="modal-cabeza">
            <h3>Publicaciones</h3>
            <button type="button" className="secundario" onClick={() => dialogListaPublicaciones.current?.close()}>Cerrar</button>
          </div>
          <div className="pestanas-cuenta" role="tablist">
            <button type="button" role="tab" aria-selected={cuentaVista === "Alpodox"} className={cuentaVista === "Alpodox" ? "boton" : "texto"} onClick={() => setCuentaVista("Alpodox")}>Alpodox</button>
            <button type="button" role="tab" aria-selected={cuentaVista === "ALP"} className={cuentaVista === "ALP" ? "boton" : "texto"} onClick={() => setCuentaVista("ALP")}>ALP</button>
            <button type="button" role="tab" aria-selected={cuentaVista === "Tienda Nube"} className={cuentaVista === "Tienda Nube" ? "boton" : "texto"} onClick={() => setCuentaVista("Tienda Nube")}>Tienda Nube</button>
          </div>
          <div className="barra-grilla">
            <h2>{cuentaVista}</h2>
            {cuentaVista !== "Tienda Nube" && (
              <button type="button" className="boton" onClick={() => abrirNuevaPublicacion(cuentaVista)}>+ Publicación</button>
            )}
          </div>
          {cuentaVista === "Tienda Nube" ? (
            <PublicacionTienda publicacion={tienda} cargando={!tiendaLista} error={errorTienda} />
          ) : (
            <>
              <OrdenMovil campos={CAMPOS_PUBLICACION} orden={ordenPublicaciones.orden} onCambiar={ordenPublicaciones.setOrden} />
              <TarjetasPublicaciones
                filas={publicacionesOrdenadas}
                onEditar={abrirEditarPublicacion}
                onEliminar={pedirEliminarPublicacion}
              />
            </>
          )}
        </div>
      </dialog>

      <dialog ref={dialogCompra} className="modal" tabIndex={-1} onClick={(evento) => { if (evento.target === dialogCompra.current) dialogCompra.current?.close(); }}>
      <form className="formulario modal-contenido" onSubmit={enviarCompra}>
        <fieldset>
          <legend>{editandoId ? "Editar compra" : "Nueva compra"}</legend>
          <div className="grilla">
            <label>
              Fecha
              <input type="date" value={compra.fecha} onChange={(evento) => setCompra({ ...compra, fecha: evento.target.value })} required />
            </label>
            <SelectorProveedor value={compra.proveedor} onChange={(proveedor) => setCompra({ ...compra, proveedor })} />
            <label>
              Unidades por paquete
              <input inputMode="decimal" value={compra.unidadesPorPaquete} onChange={(evento) => setCompra({ ...compra, unidadesPorPaquete: evento.target.value })} required />
            </label>
            <label>
              Cantidad de paquetes
              <input inputMode="decimal" value={compra.cantidadPaquetes} onChange={(evento) => setCompra({ ...compra, cantidadPaquetes: evento.target.value })} required />
            </label>
            <label>
              Costo por paquete
              <input inputMode="decimal" value={compra.costoPorPaquete} onChange={(evento) => setCompra({ ...compra, costoPorPaquete: evento.target.value })} required />
            </label>
          </div>
        </fieldset>
        <button className="boton" type="submit" disabled={guardandoCompra}>{guardandoCompra ? "Guardando…" : editandoId ? "Guardar cambios" : "Agregar compra"}</button>
        <button type="button" className="secundario" onClick={() => { setEditandoId(null); setCompra(compraVacia()); dialogCompra.current?.close(); }}>
          Cerrar
        </button>
      </form>
      </dialog>

      <dialog ref={dialogPublicacion} className="modal" onClick={(evento) => { if (evento.target === dialogPublicacion.current) dialogPublicacion.current?.close(); }}>
      <form className="formulario modal-contenido" onSubmit={enviarPublicacion}>
        <fieldset>
          <legend>{editandoPublicacionId ? "Editar publicación" : "Nueva publicación"}</legend>
          <div className="grilla">
            <label>
              Cuenta
              <select
                value={publicacion.cuenta}
                onChange={(evento) => {
                  const cuenta = evento.target.value as CuentaMl;
                  setCuentaNueva(cuenta);
                  setPublicacion({ ...publicacion, cuenta });
                }}
              >
                <option value="Alpodox">Alpodox</option>
                <option value="ALP">ALP</option>
              </select>
            </label>
            <label>
              Número de publicación
              <input value={publicacion.numeroPublicacion} onChange={(evento) => setPublicacion({ ...publicacion, numeroPublicacion: evento.target.value })} placeholder="1871743749" required />
            </label>
            <label>
              Unidades por paquete de venta
              <input inputMode="decimal" value={publicacion.unidadesPorPaqueteVenta} onChange={(evento) => setPublicacion({ ...publicacion, unidadesPorPaqueteVenta: evento.target.value })} />
            </label>
          </div>
        </fieldset>
        <div className="acciones">
          <button className="boton" type="submit" disabled={guardandoPublicacion}>
            {guardandoPublicacion ? "Guardando…" : editandoPublicacionId ? "Guardar cambios" : "Agregar publicación"}
          </button>
          <button
            type="button"
            className="secundario"
            onClick={() => {
              setEditandoPublicacionId(null);
              setPublicacion(publicacionVacia(cuentaNueva));
              dialogPublicacion.current?.close();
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