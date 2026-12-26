import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { abrirCuadro } from "../abrirCuadro";
import { achicarImagen } from "../achicarImagen";
import { ayudaKpi } from "../ayudaKpis";
import { AccionesFila } from "../components/AccionesFila";
import { EtiquetaKpi } from "../components/EtiquetaKpi";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { NumeroCopiable } from "../components/NumeroCopiable";
import { PublicacionTienda } from "../components/PublicacionTienda";
import { TituloPublicacion } from "../components/TituloPublicacion";
import { EstadoPublicacion } from "../components/EstadoPublicacion";
import { gananciaDeAviso, packDeAviso, precioDeAviso, recibidoDeAviso, relacionDeAviso, stockDeAviso, stockTotalUnificado, tituloDeAviso, totalVendidoUnificado, vendidoDeAviso, type PestanaPublicacion } from "../stockPublicaciones";
import { CambiarFoto } from "../components/CambiarFoto";
import {
  actualizarGastoFabricacion,
  actualizarProducto,
  actualizarPublicacionFabricacion,
  agregarPublicacionFabricacion,
  cantidad,
  claseRelacion,
  crearGastoFabricacion,
  eliminarGastoFabricacion,
  eliminarProducto,
  eliminarPublicacionFabricacion,
  hoy,
  listarConceptosFabricacion,
  listarPresentaciones,
  moneda,
  obtenerFabricacion,
  obtenerPublicacionTienda,
  quitarFacturaGastoFabricacion,
  subirFacturaGastoFabricacion,
  urlFacturaGastoFabricacion,
  publicacionVacia,
  type ConceptoFabricacion,
  type CuentaMl,
  type DetalleFabricacion,
  type FilaPublicacionDetalle,
  type GastoFabricacion,
  type Presentacion,
  type PublicacionForm,
  type PublicacionTiendaDetalle,
} from "../api";
import { ordenarFilas, type EstadoOrden } from "../ordenar";
import { valorOrdenPublicacion } from "../ordenarPublicaciones";
import { useOrden } from "../useOrden";

function valorGastoFab(fila: GastoFabricacion, campo: string): unknown {
  if (campo === "fecha") return fila.fecha;
  if (campo === "concepto") return fila.concepto;
  if (campo === "cantidad") return fila.cantidad;
  if (campo === "total") return fila.costoTotal;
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

function FacturaGasto({
  fila,
  subiendo,
  onAdjuntar,
  onQuitar,
}: {
  fila: GastoFabricacion;
  subiendo: boolean;
  onAdjuntar: (archivo: File | undefined) => void;
  onQuitar: () => void;
}) {
  const factura = useRef<HTMLInputElement>(null);
  return (
    <>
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
        {subiendo ? "Subiendo…" : "Adjuntar"}
      </button>
      {fila.tieneFactura && (
        <>
          <a className="texto enlace" href={urlFacturaGastoFabricacion(fila.id)} target="_blank" rel="noreferrer" title={fila.nombreFactura ?? undefined}>
            Ver
          </a>
          <button type="button" className="texto" onClick={onQuitar}>Quitar</button>
        </>
      )}
    </>
  );
}

export function FabricacionProducto({ id }: { id: string }) {
  const [datos, setDatos] = useState<DetalleFabricacion | null>(null);
  const [error, setError] = useState("");
  const [editandoPublicacionId, setEditandoPublicacionId] = useState<string | null>(null);
  const [cuentaNueva, setCuentaNueva] = useState<CuentaMl>("Alpodox");
  const [cuentaVista, setCuentaVista] = useState<PestanaPublicacion>("Alpodox");
  const [tienda, setTienda] = useState<PublicacionTiendaDetalle | null>(null);
  const [tiendaLista, setTiendaLista] = useState(false);
  const [errorTienda, setErrorTienda] = useState("");
  const [publicacion, setPublicacion] = useState<PublicacionForm>(publicacionVacia());
  const [guardandoPublicacion, setGuardandoPublicacion] = useState(false);
  const [guardandoCosto, setGuardandoCosto] = useState(false);
  const [editandoGastoId, setEditandoGastoId] = useState<string | null>(null);
  const [presentaciones, setPresentaciones] = useState<Presentacion[]>([]);
  const [conceptos, setConceptos] = useState<ConceptoFabricacion[]>([]);
  const [gastoFecha, setGastoFecha] = useState(hoy());
  const [gastoConcepto, setGastoConcepto] = useState("");
  const [gastoCantidad, setGastoCantidad] = useState("");
  const [gastoTotal, setGastoTotal] = useState("");
  const [gastoEnvase, setGastoEnvase] = useState("");
  const [eliminando, setEliminando] = useState(false);
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const [subiendoFacturaId, setSubiendoFacturaId] = useState<string | null>(null);
  const [facturaOk, setFacturaOk] = useState("");
  const dialogPublicacion = useRef<HTMLDialogElement>(null);
  const dialogListaPublicaciones = useRef<HTMLDialogElement>(null);
  const dialogGasto = useRef<HTMLDialogElement>(null);
  const ordenGastos = useOrden();
  const ordenPublicaciones = useOrden();

  const recargar = useCallback(() => {
    obtenerFabricacion(id)
      .then(setDatos)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo leer el producto."));
  }, [id]);

  useEffect(() => {
    recargar();
  }, [recargar]);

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

  const publicaciones = datos?.publicaciones ?? [];
  const publicacionesAlpodox = useMemo(
    () => publicaciones.filter((fila) => cuentaDe(fila) === "Alpodox"),
    [publicaciones],
  );
  const publicacionesAlp = useMemo(() => publicaciones.filter((fila) => cuentaDe(fila) === "ALP"), [publicaciones]);
  const gastosOrdenados = useMemo(
    () => ordenarFilas(datos?.gastos ?? [], ordenGastos.orden, valorGastoFab),
    [datos, ordenGastos.orden],
  );
  const publicacionesVista = cuentaVista === "Alpodox" ? publicacionesAlpodox : publicacionesAlp;
  const publicacionesOrdenadas = useMemo(
    () => ordenarFilas(publicacionesVista, ordenPublicaciones.orden, valorOrdenPublicacion),
    [publicacionesVista, ordenPublicaciones.orden],
  );

  async function enviarPublicacion(evento: FormEvent) {
    evento.preventDefault();
    setError("");
    setGuardandoPublicacion(true);
    const cuentaGuardada = publicacion.cuenta;
    try {
      setDatos(
        editandoPublicacionId
          ? await actualizarPublicacionFabricacion(editandoPublicacionId, publicacion, id)
          : await agregarPublicacionFabricacion(id, publicacion),
      );
      setPublicacion(publicacionVacia(cuentaGuardada));
      setEditandoPublicacionId(null);
      dialogPublicacion.current?.close();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar la publicación.");
    } finally {
      setGuardandoPublicacion(false);
    }
  }

  async function cambiarFoto(archivo: File) {
    if (!datos) return;
    setError("");
    setSubiendoFoto(true);
    try {
      const imagen = await achicarImagen(archivo);
      await actualizarProducto(id, { nombre: datos.nombre, detalle: datos.detalle, imagen });
      recargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo cambiar la foto.");
    } finally {
      setSubiendoFoto(false);
    }
  }

  function abrirNuevaPublicacion(cuenta: CuentaMl) {
    setCuentaVista(cuenta);
    setEditandoPublicacionId(null);
    setCuentaNueva(cuenta);
    setPublicacion(publicacionVacia(cuenta));
    dialogPublicacion.current?.showModal();
  }

  function abrirEditarPublicacion(fila: FilaPublicacionDetalle) {
    setCuentaVista(cuentaDe(fila));
    setEditandoPublicacionId(fila.id);
    setCuentaNueva(cuentaDe(fila));
    setPublicacion(publicacionAForm(fila));
    dialogPublicacion.current?.showModal();
  }

  async function pedirEliminarPublicacion(fila: FilaPublicacionDetalle) {
    if (!window.confirm(`¿Eliminar la publicación "${tituloDeAviso(fila)}"?`)) return;
    setError("");
    try {
      setDatos(await eliminarPublicacionFabricacion(fila.id, id));
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo eliminar la publicación.");
    }
  }

  function cargarListasGasto() {
    listarPresentaciones()
      .then(setPresentaciones)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer los envases."));
    listarConceptosFabricacion()
      .then(setConceptos)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer los conceptos."));
  }

  function abrirNuevoGasto() {
    if (!datos) return;
    setEditandoGastoId(null);
    setGastoFecha(hoy());
    setGastoConcepto("");
    setGastoCantidad("");
    setGastoTotal("");
    setGastoEnvase(datos.presentacion?.id ?? "");
    if (datos.disco) cargarListasGasto();
    abrirCuadro(dialogGasto.current);
  }

  function abrirEditarGasto(fila: GastoFabricacion) {
    setEditandoGastoId(fila.id);
    setGastoFecha(fila.fecha);
    setGastoConcepto(datos?.disco ? fila.conceptoId : fila.concepto);
    setGastoCantidad(String(fila.cantidad));
    setGastoTotal(String(fila.costoTotal));
    setGastoEnvase(fila.presentacionId ?? datos?.presentacion?.id ?? "");
    if (datos?.disco) cargarListasGasto();
    abrirCuadro(dialogGasto.current);
  }

  async function enviarGasto(evento: FormEvent) {
    evento.preventDefault();
    setError("");
    setGuardandoCosto(true);
    const concepto = conceptos.find((item) => item.id === gastoConcepto);
    const pideEnvase = concepto?.modo !== "prorrateo";
    const payload = datos?.disco
      ? {
          fecha: gastoFecha,
          proveedor: "",
          nombre: concepto?.nombre ?? "",
          conceptoId: gastoConcepto,
          cantidad: gastoCantidad,
          costoTotal: gastoTotal,
          presentacionId: pideEnvase ? gastoEnvase : "",
          baseEnvase: concepto?.modo === "pote",
        }
      : {
          fecha: gastoFecha,
          proveedor: "",
          nombre: gastoConcepto,
          cantidad: gastoCantidad,
          costoTotal: gastoTotal,
          presentacionId: "",
          productoId: datos?.id ?? id,
          baseEnvase: false,
        };
    try {
      if (editandoGastoId) await actualizarGastoFabricacion(editandoGastoId, payload);
      else await crearGastoFabricacion(payload);
      setEditandoGastoId(null);
      dialogGasto.current?.close();
      setDatos(await obtenerFabricacion(id));
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar el gasto.");
    } finally {
      setGuardandoCosto(false);
    }
  }

  async function adjuntarFactura(fila: GastoFabricacion, archivo: File | undefined) {
    if (!archivo) return;
    setError("");
    setFacturaOk("");
    setSubiendoFacturaId(fila.id);
    try {
      await subirFacturaGastoFabricacion(fila.id, archivo);
      setFacturaOk("Adjuntada correctamente.");
      recargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo adjuntar.");
    } finally {
      setSubiendoFacturaId(null);
    }
  }

  async function quitarFactura(fila: GastoFabricacion) {
    if (!window.confirm(`¿Quitar la factura de "${fila.concepto}"?`)) return;
    setError("");
    setFacturaOk("");
    try {
      await quitarFacturaGastoFabricacion(fila.id);
      recargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo quitar la factura.");
    }
  }

  async function pedirEliminarGasto(fila: GastoFabricacion) {
    if (!window.confirm(`¿Eliminar el gasto "${fila.concepto}"?`)) return;
    setError("");
    try {
      await eliminarGastoFabricacion(fila.id);
      setDatos(await obtenerFabricacion(id));
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo eliminar el gasto.");
    }
  }

  async function pedirEliminarProducto() {
    if (!datos) return;
    if (!window.confirm(`¿Eliminar "${datos.nombre}"?\nSi no tiene compras, se borra de la base. Si tiene compras, deja de mostrarse y el historial queda.`)) return;
    setEliminando(true);
    setError("");
    try {
      await eliminarProducto(id);
      window.location.assign("/productos");
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo eliminar el producto.");
      setEliminando(false);
    }
  }

  if (!datos && !error) {
    return (
      <section className="pantalla">
        <p>Cargando…</p>
      </section>
    );
  }

  if (!datos) {
    return (
      <section className="pantalla">
        <p className="error">{error || "No se encontró el producto."}</p>
        <a href="/productos">Volver a Productos</a>
      </section>
    );
  }

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div className="producto-cabeza">
          <CambiarFoto imagen={datos.imagen} ocupado={subiendoFoto} onArchivo={(archivo) => void cambiarFoto(archivo)} />
          <div>
          <h1>{datos.nombre}</h1>
          <p>
            {datos.disco && datos.presentacion
              ? `Fabricación propia · grano ${datos.grano} · ${datos.diametroMm} mm · ${datos.presentacion.nombre} (${datos.presentacion.cantidadDiscos} discos).`
              : "Fabricación propia."}
          </p>
          <p className="detalle">{datos.detalle}</p>
          </div>
        </div>
        <div className="acciones-encabezado">
          <a className="secundario enlace" href="/productos">
            Volver
          </a>
          <button type="button" className="texto" disabled={eliminando} onClick={() => void pedirEliminarProducto()}>
            {eliminando ? "Eliminando…" : "Eliminar producto"}
          </button>
        </div>
        <div className="resumen">
          <article>
            <EtiquetaKpi nombre="Costo de su fabricación" ayuda={datos.disco ? ayudaKpi.costoFabricacion : ayudaKpi.costoFabricacionProducto} />
            <strong>{moneda(datos.costoFabricacion)}</strong>
          </article>
          <article>
            <EtiquetaKpi nombre="Stock total unificado" ayuda={ayudaKpi.stockUnificado} />
            <strong>{errorTienda ? "No se pudo leer Tienda Nube" : stockTotalUnificado(publicaciones, tienda, tiendaLista)}</strong>
          </article>
          <article>
            <EtiquetaKpi nombre="Total vendido" ayuda={ayudaKpi.totalVendido} />
            <strong>{errorTienda ? "No se pudo leer Tienda Nube" : totalVendidoUnificado(publicaciones, tienda, tiendaLista)}</strong>
          </article>
        </div>
      </header>

      <div className="cuerpo cuerpo-detalle">
        {error && <p className="error">{error}</p>}

        <section>
          <div className="barra-grilla">
            <h2>Gastos de fabricación</h2>
            <div className="barra-acciones">
              <button type="button" className="boton solo-celular" onClick={() => dialogListaPublicaciones.current?.showModal()}>
                Ver publicaciones
              </button>
              <button type="button" className="secundario" onClick={abrirNuevoGasto}>
                Agregar gasto
              </button>
            </div>
          </div>
          <p className="ayuda">
            {datos.disco
              ? "Compras hechas para fabricar este envase, y las que se reparten entre todos los potes. El concepto se elige del catálogo. En Gastos, el afilado queda como Afilado; etiquetas y envases dicen también de cuántas unidades son. En cada fila se puede adjuntar la factura."
              : "Insumos de este producto: concepto, cantidad y costo total. El costo de una unidad es, por cada concepto, el total dividido por la cantidad. Cada fila queda también en Gastos, como Insumos. En cada fila se puede adjuntar la factura."}
          </p>
          {facturaOk && <p className="ok">{facturaOk}</p>}
          <div className="tabla-wrap acotada tabla-compras tabla-ajusta solo-escritorio">
            <table>
              <thead>
                <tr>
                  <CabeceraOrden campo="fecha" orden={ordenGastos.orden} onOrden={ordenGastos.alternar}>Fecha</CabeceraOrden>
                  <CabeceraOrden campo="concepto" orden={ordenGastos.orden} onOrden={ordenGastos.alternar}>Concepto</CabeceraOrden>
                  <CabeceraOrden campo="cantidad" orden={ordenGastos.orden} onOrden={ordenGastos.alternar}>Cantidad</CabeceraOrden>
                  <CabeceraOrden campo="total" orden={ordenGastos.orden} onOrden={ordenGastos.alternar}>Total</CabeceraOrden>
                  <CabeceraOrden campo="costoPorUnidad" orden={ordenGastos.orden} onOrden={ordenGastos.alternar}>Costo por unidad</CabeceraOrden>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {datos.gastos.length === 0 && (
                  <tr>
                    <td colSpan={6}>{datos.disco ? "No hay gastos de fabricación para este envase." : "No hay gastos de fabricación para este producto."}</td>
                  </tr>
                )}
                {gastosOrdenados.map((fila) => (
                  <tr key={fila.id}>
                    <td>{dia(fila.fecha)}</td>
                    <td>{fila.concepto}</td>
                    <td>{cantidad(fila.cantidad)}</td>
                    <td>{moneda(fila.costoTotal)}</td>
                    <td>{moneda(fila.costoPorUnidad)}</td>
                    <td>
                      <div className="factura-dia">
                        <FacturaGasto
                          fila={fila}
                          subiendo={subiendoFacturaId === fila.id}
                          onAdjuntar={(archivo) => void adjuntarFactura(fila, archivo)}
                          onQuitar={() => void quitarFactura(fila)}
                        />
                        <AccionesFila onEditar={() => abrirEditarGasto(fila)} onEliminar={() => void pedirEliminarGasto(fila)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="tarjetas-registros">
            {gastosOrdenados.length === 0 && <p>{datos.disco ? "No hay gastos de fabricación para este envase." : "No hay gastos de fabricación para este producto."}</p>}
            {gastosOrdenados.map((fila) => (
              <article key={fila.id} className="tarjeta-registro">
                <div className="tarjeta-columnas">
                  <Campos
                    filas={[
                      { etiqueta: "Fecha", valor: dia(fila.fecha), clase: "fecha-celeste" },
                      { etiqueta: "Concepto", valor: fila.concepto },
                      { etiqueta: "Cantidad", valor: cantidad(fila.cantidad) },
                    ]}
                  />
                  <Campos
                    filas={[
                      { etiqueta: "Total", valor: moneda(fila.costoTotal) },
                      { etiqueta: "Costo por unidad", valor: moneda(fila.costoPorUnidad) },
                    ]}
                  />
                </div>
                <div className="acciones-tarjeta">
                  <AccionesFila onEditar={() => abrirEditarGasto(fila)} onEliminar={() => void pedirEliminarGasto(fila)} />
                </div>
                <div className="factura-dia">
                  <FacturaGasto
                    fila={fila}
                    subiendo={subiendoFacturaId === fila.id}
                    onAdjuntar={(archivo) => void adjuntarFactura(fila, archivo)}
                    onQuitar={() => void quitarFactura(fila)}
                  />
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="publicaciones-cuentas solo-escritorio">
          <div className="barra-grilla">
            <h2>Publicaciones</h2>
            {cuentaVista !== "Tienda Nube" && (
              <button type="button" className="boton" onClick={() => abrirNuevaPublicacion(cuentaVista)}>
                + Publicación
              </button>
            )}
          </div>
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
              onEliminar={(fila) => void pedirEliminarPublicacion(fila)}
            />
          )}
        </section>
      </div>

      <dialog
        ref={dialogListaPublicaciones}
        className="modal"
        onClick={(evento) => {
          if (evento.target === dialogListaPublicaciones.current) dialogListaPublicaciones.current?.close();
        }}
      >
        <div className="modal-contenido">
          <div className="modal-cabeza">
            <h3>Publicaciones</h3>
            <button type="button" className="secundario" onClick={() => dialogListaPublicaciones.current?.close()}>
              Cerrar
            </button>
          </div>
          <div className="pestanas-cuenta" role="tablist">
            <button type="button" role="tab" aria-selected={cuentaVista === "Alpodox"} className={cuentaVista === "Alpodox" ? "boton" : "texto"} onClick={() => setCuentaVista("Alpodox")}>Alpodox</button>
            <button type="button" role="tab" aria-selected={cuentaVista === "ALP"} className={cuentaVista === "ALP" ? "boton" : "texto"} onClick={() => setCuentaVista("ALP")}>ALP</button>
            <button type="button" role="tab" aria-selected={cuentaVista === "Tienda Nube"} className={cuentaVista === "Tienda Nube" ? "boton" : "texto"} onClick={() => setCuentaVista("Tienda Nube")}>Tienda Nube</button>
          </div>
          <div className="barra-grilla">
            <h2>{cuentaVista}</h2>
            {cuentaVista !== "Tienda Nube" && (
              <button type="button" className="boton" onClick={() => abrirNuevaPublicacion(cuentaVista)}>
                + Publicación
              </button>
            )}
          </div>
          {cuentaVista === "Tienda Nube" ? (
            <PublicacionTienda publicacion={tienda} cargando={!tiendaLista} error={errorTienda} />
          ) : (
            <>
              <TarjetasPublicaciones
                filas={publicacionesOrdenadas}
                onEditar={abrirEditarPublicacion}
                onEliminar={(fila) => void pedirEliminarPublicacion(fila)}
              />
            </>
          )}
        </div>
      </dialog>

      <dialog
        ref={dialogPublicacion}
        className="modal"
        onClick={(evento) => {
          if (evento.target === dialogPublicacion.current) dialogPublicacion.current?.close();
        }}
      >
        <form className="formulario modal-contenido" onSubmit={(evento) => void enviarPublicacion(evento)}>
          <header className="modal-cabeza">
            <h3>{editandoPublicacionId ? "Editar publicación" : `Nueva publicación (${cuentaNueva})`}</h3>
          </header>
          <div className="grilla">
            <label>
              Cuenta
              <select
                value={publicacion.cuenta}
                onChange={(evento) => setPublicacion({ ...publicacion, cuenta: evento.target.value as CuentaMl })}
              >
                <option value="Alpodox">Alpodox</option>
                <option value="ALP">ALP</option>
              </select>
            </label>
            <label>
              Número de publicación
              <input
                value={publicacion.numeroPublicacion}
                onChange={(evento) => setPublicacion({ ...publicacion, numeroPublicacion: evento.target.value })}
              />
            </label>
            <label>
              Unidades por paquete de venta
              <input
                inputMode="decimal"
                value={publicacion.unidadesPorPaqueteVenta}
                onChange={(evento) => setPublicacion({ ...publicacion, unidadesPorPaqueteVenta: evento.target.value })}
              />
            </label>
          </div>
          <div className="acciones">
            <button className="boton" type="submit" disabled={guardandoPublicacion}>
              {guardandoPublicacion ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" className="secundario" onClick={() => dialogPublicacion.current?.close()}>
              Cerrar
            </button>
          </div>
        </form>
      </dialog>

      <dialog
        ref={dialogGasto}
        className="modal"
        tabIndex={-1}
        onClick={(evento) => {
          if (evento.target === dialogGasto.current) dialogGasto.current?.close();
        }}
      >
        <form className="formulario modal-contenido" onSubmit={(evento) => void enviarGasto(evento)}>
          <header className="modal-cabeza">
            <h3>{editandoGastoId ? "Editar gasto" : "Nuevo gasto"}</h3>
          </header>
          <div className="grilla">
            <label>
              Fecha
              <input type="date" value={gastoFecha} onChange={(evento) => setGastoFecha(evento.target.value)} required />
            </label>
            <label>
              Concepto
              {datos?.disco ? (
                <select value={gastoConcepto} onChange={(evento) => setGastoConcepto(evento.target.value)} required>
                  <option value="">Elegí un concepto</option>
                  {conceptos.map((item) => (
                    <option key={item.id} value={item.id}>{item.nombre}</option>
                  ))}
                </select>
              ) : (
                <input value={gastoConcepto} onChange={(evento) => setGastoConcepto(evento.target.value)} required />
              )}
            </label>
            <label>
              Cantidad
              <input inputMode="decimal" value={gastoCantidad} onChange={(evento) => setGastoCantidad(evento.target.value)} required />
            </label>
            <label>
              Costo total
              <input inputMode="decimal" value={gastoTotal} onChange={(evento) => setGastoTotal(evento.target.value)} required />
            </label>
            {datos?.disco && conceptos.find((item) => item.id === gastoConcepto)?.modo !== "prorrateo" && gastoConcepto !== "" && (
              <label>
                Envase
                <select value={gastoEnvase} onChange={(evento) => setGastoEnvase(evento.target.value)} required>
                  {presentaciones.map((item) => (
                    <option key={item.id} value={item.id}>{item.nombre}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="acciones">
            <button className="boton" type="submit" disabled={guardandoCosto}>
              {guardandoCosto ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" className="secundario" onClick={() => dialogGasto.current?.close()}>
              Cerrar
            </button>
          </div>
        </form>
      </dialog>

    </section>
  );
}