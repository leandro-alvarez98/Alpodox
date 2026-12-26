import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ayudaKpi } from "../ayudaKpis";
import { AccionesFila } from "../components/AccionesFila";
import { EtiquetaKpi } from "../components/EtiquetaKpi";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { OrdenMovil } from "../components/OrdenMovil";
import { CrearProducto } from "./CrearProducto";
import {
  actualizarProducto,
  cantidad,
  claseRelacion,
  eliminarProducto,
  moneda,
  obtenerDashboard,
  type FilaDashboard,
  type ResumenDashboard,
} from "../api";
import { achicarImagen } from "../achicarImagen";
import { hayFiltrosDashboardActivos } from "../filtrarDashboard";
import { MENSAJE_FALTAN_UNIDADES } from "../stockPublicaciones";
import { useOrden } from "../useOrden";

const CAMPOS_DASHBOARD = [
  { id: "nombre", etiqueta: "Producto" },
  { id: "proveedor", etiqueta: "Proveedor" },
  { id: "titulo", etiqueta: "Publicación principal" },
  { id: "costoPorUnidad", etiqueta: "Costo por unidad" },
  { id: "costoPaqueteVenta", etiqueta: "Costo por paquete (venta)" },
  { id: "ganancia", etiqueta: "Ganancia" },
  { id: "relacion", etiqueta: "Ganancia / costo" },
];

export function Dashboard({ abrirAlta = false }: { abrirAlta?: boolean }) {
  const [datos, setDatos] = useState<ResumenDashboard | null>(null);
  const [error, setError] = useState("");
  const [nombreBorrador, setNombreBorrador] = useState("");
  const [numeroBorrador, setNumeroBorrador] = useState("");
  const [proveedorBorrador, setProveedorBorrador] = useState("");
  const [filtrosAplicados, setFiltrosAplicados] = useState({ nombre: "", numero: "", proveedor: "" });
  const [pagina, setPagina] = useState(1);
  const pedido = useRef(0);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [nombreEdit, setNombreEdit] = useState("");
  const [detalleEdit, setDetalleEdit] = useState("");
  const [imagenEdit, setImagenEdit] = useState<File | null>(null);
  const [guardando, setGuardando] = useState(false);
  const dialogEditar = useRef<HTMLDialogElement>(null);
  const dialogAlta = useRef<HTMLDialogElement>(null);
  const { orden, setOrden, alternar } = useOrden();

  const recargar = useCallback(() => {
    const id = ++pedido.current;
    obtenerDashboard({ pagina, ...filtrosAplicados, orden: orden?.campo, dir: orden?.dir })
      .then((res) => {
        if (id !== pedido.current) return;
        setDatos(res);
        if (res.pagina !== pagina) setPagina(res.pagina);
      })
      .catch((causa: unknown) => {
        if (id !== pedido.current) return;
        setError(causa instanceof Error ? causa.message : "Error al cargar.");
      });
  }, [pagina, filtrosAplicados, orden]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  useEffect(() => {
    if (abrirAlta) dialogAlta.current?.showModal();
  }, [abrirAlta]);

  const borrador = useMemo(
    () => ({ nombre: nombreBorrador, numero: numeroBorrador, proveedor: proveedorBorrador }),
    [nombreBorrador, numeroBorrador, proveedorBorrador],
  );
  const hayFiltrosActivos = hayFiltrosDashboardActivos(filtrosAplicados);
  const hayAlgoParaLimpiar = hayFiltrosActivos || hayFiltrosDashboardActivos(borrador);

  const filas = datos?.filas ?? [];
  const totalFiltrado = datos?.totalFiltrado ?? 0;
  const porPagina = datos?.porPagina ?? 20;
  const paginaVista = datos?.pagina ?? pagina;
  const paginas = Math.max(1, Math.ceil(totalFiltrado / porPagina));
  const desde = totalFiltrado === 0 ? 0 : (paginaVista - 1) * porPagina + 1;
  const hasta = Math.min(paginaVista * porPagina, totalFiltrado);
  const cargandoPagina = Boolean(datos) && pagina !== paginaVista;

  function aplicarFiltros(evento: FormEvent) {
    evento.preventDefault();
    setPagina(1);
    setFiltrosAplicados({
      nombre: nombreBorrador,
      numero: numeroBorrador,
      proveedor: proveedorBorrador,
    });
  }

  function limpiarFiltros() {
    const vacio = { nombre: "", numero: "", proveedor: "" };
    setNombreBorrador("");
    setNumeroBorrador("");
    setProveedorBorrador("");
    setPagina(1);
    setFiltrosAplicados(vacio);
  }

  function abrirEditar(fila: FilaDashboard) {
    setEditandoId(fila.productoId);
    setNombreEdit(fila.nombre);
    setDetalleEdit(fila.detalle);
    setImagenEdit(null);
    dialogEditar.current?.showModal();
  }

  function cerrarEditar() {
    setEditandoId(null);
    setNombreEdit("");
    setDetalleEdit("");
    setImagenEdit(null);
    dialogEditar.current?.close();
  }

  async function guardarEdicion(evento: FormEvent) {
    evento.preventDefault();
    if (!editandoId) return;
    setError("");
    setGuardando(true);
    try {
      const imagen = imagenEdit ? await achicarImagen(imagenEdit) : null;
      await actualizarProducto(editandoId, { nombre: nombreEdit, detalle: detalleEdit, imagen });
      cerrarEditar();
      recargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar el producto.");
    } finally {
      setGuardando(false);
    }
  }

  async function pedirEliminar(fila: FilaDashboard) {
    const mensaje = `¿Eliminar "${fila.nombre}"?\nSi no tiene compras, se borra de la base. Si tiene compras, deja de mostrarse y el historial queda.`;
    if (!window.confirm(mensaje)) return;
    setError("");
    try {
      await eliminarProducto(fila.productoId);
      recargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo eliminar el producto.");
    }
  }

  const sinProductos = datos && datos.cantidadProductos === 0;
  const sinCoincidencias = datos && datos.cantidadProductos > 0 && totalFiltrado === 0;

  return (
    <section className="pantalla">
      {error && <p className="error">{error}</p>}

      <header className="encabezado">
        <div>
          <h1>Productos</h1>
          <p>Cada fila es un producto. Las publicaciones de cada cuenta se ven en el detalle.</p>
        </div>
        {datos && (
          <div className="resumen">
            <article>
              <EtiquetaKpi nombre="Productos" ayuda={ayudaKpi.productos} />
              <strong>{datos.cantidadProductos}</strong>
            </article>
            <article>
              <EtiquetaKpi nombre="Publicaciones Alpodox" ayuda={ayudaKpi.publicacionesAlpodox} />
              <strong>{datos.cantidadPublicacionesAlpodox}</strong>
            </article>
            <article>
              <EtiquetaKpi nombre="Publicaciones ALP" ayuda={ayudaKpi.publicacionesAlp} />
              <strong>{datos.cantidadPublicacionesAlp}</strong>
            </article>
            <article>
              <EtiquetaKpi nombre="Publicaciones" ayuda={ayudaKpi.publicaciones} />
              <strong>{datos.cantidadPublicaciones}</strong>
            </article>
            <article className="ancho">
              <EtiquetaKpi nombre="Total invertido" ayuda={ayudaKpi.totalInvertidoProductos} />
              <strong>{moneda(datos.totalInvertido)}</strong>
            </article>
          </div>
        )}
      </header>

      <form className="filtros" onSubmit={aplicarFiltros}>
        <label>
          Nombre
          <input
            value={nombreBorrador}
            onChange={(evento) => setNombreBorrador(evento.target.value)}
            placeholder="Dedales, disco 120…"
          />
        </label>
        <label>
          Número de publicación
          <input
            value={numeroBorrador}
            onChange={(evento) => setNumeroBorrador(evento.target.value)}
            placeholder="1871743749"
          />
        </label>
        <label>
          Proveedor
          <select
            value={proveedorBorrador}
            onChange={(evento) => {
              const valor = evento.target.value;
              setProveedorBorrador(valor);
              setPagina(1);
              setFiltrosAplicados((prev) => ({ ...prev, proveedor: valor }));
            }}
          >
            <option value="">Todos</option>
            {datos?.proveedores.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </label>
        <div className="filtros-acciones">
          <button type="submit" className="secundario">Buscar</button>
          <button type="button" className="secundario" onClick={limpiarFiltros} disabled={!hayAlgoParaLimpiar}>
            Limpiar filtros
          </button>
          <button type="button" className="boton alta-derecha" onClick={() => dialogAlta.current?.showModal()}>Crear producto</button>
          {filtrosAplicados.proveedor && (
            <a className="secundario enlace" href={`/proveedor/${encodeURIComponent(filtrosAplicados.proveedor)}`}>
              Ver compras de {filtrosAplicados.proveedor}
            </a>
          )}
        </div>
      </form>

      <div className="lista-dashboard">
      {!datos && !error && <p>Cargando…</p>}

      {sinProductos && <p className="vacio">No hay productos para mostrar.</p>}

      {sinCoincidencias && (
        <p className="vacio">
          Ningún producto coincide con los filtros.{" "}
          <button type="button" className="texto" onClick={limpiarFiltros}>
            Limpiar filtros
          </button>
        </p>
      )}

      {filas.length > 0 && (
        <div className="tabla-wrap tabla-dashboard">
          <table>
            <colgroup>
              <col className="col-foto" />
              <col className="col-texto" />
              <col className="col-proveedor" />
              <col className="col-texto" />
              <col className="col-monto" />
              <col className="col-monto col-oculta-angosta" />
              <col className="col-monto" />
              <col className="col-relacion col-oculta-angosta" />
              <col className="col-acciones" />
            </colgroup>
            <thead>
              <tr>
                <th>Foto</th>
                <CabeceraOrden campo="nombre" orden={orden} onOrden={(campo) => { setPagina(1); alternar(campo); }}>Producto</CabeceraOrden>
                <CabeceraOrden campo="proveedor" orden={orden} onOrden={(campo) => { setPagina(1); alternar(campo); }}>Proveedor</CabeceraOrden>
                <CabeceraOrden campo="titulo" orden={orden} onOrden={(campo) => { setPagina(1); alternar(campo); }}>Publicación principal</CabeceraOrden>
                <CabeceraOrden campo="costoPorUnidad" orden={orden} onOrden={(campo) => { setPagina(1); alternar(campo); }}>Costo por unidad</CabeceraOrden>
                <CabeceraOrden campo="costoPaqueteVenta" orden={orden} onOrden={(campo) => { setPagina(1); alternar(campo); }} className="col-oculta-angosta">Costo por paquete (venta)</CabeceraOrden>
                <CabeceraOrden campo="ganancia" orden={orden} onOrden={(campo) => { setPagina(1); alternar(campo); }}>Ganancia</CabeceraOrden>
                <CabeceraOrden campo="relacion" orden={orden} onOrden={(campo) => { setPagina(1); alternar(campo); }} className="col-oculta-angosta">Ganancia / costo</CabeceraOrden>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filas.map((fila) => (
                <Fila
                  key={fila.productoId}
                  fila={fila}
                  onAbrir={() => {
                    const esFabricacion =
                      fila.origen === "fabricacion" || fila.proveedor === "Fabricación propia";
                    window.location.assign(
                      esFabricacion ? `/producto/${fila.productoId}/fabricacion` : `/producto/${fila.productoId}`,
                    );
                  }}
                  onEditar={() => abrirEditar(fila)}
                  onEliminar={() => void pedirEliminar(fila)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filas.length > 0 && (
        <OrdenMovil
          campos={CAMPOS_DASHBOARD}
          orden={orden}
          onCambiar={(siguiente) => {
            setPagina(1);
            setOrden(siguiente);
          }}
        />
      )}

      {filas.length > 0 && (
        <div className="tarjetas-productos">
          {filas.map((fila) => {
            const esFabricacion = fila.origen === "fabricacion" || fila.proveedor === "Fabricación propia";
            const href = esFabricacion ? `/producto/${fila.productoId}/fabricacion` : `/producto/${fila.productoId}`;
            const sinPublicacion = fila.titulo === "—";
            const faltaLeer = Boolean(fila.faltaLeerAviso);
            const faltaPack = Boolean(fila.faltaPack);
            const claseGanancia = fila.ganancia > 0 ? "pastilla-positiva" : fila.ganancia < 0 ? "pastilla-negativa" : "pastilla-neutra";
            return (
              <a key={fila.productoId} className="tarjeta-producto" href={href}>
                {fila.imagen ? <img className="foto" src={`/imagenes/${fila.imagen}`} alt="" /> : <span className="sin-foto">Sin foto</span>}
                <span className="producto-datos">
                  <strong>{fila.nombre}</strong>
                  <span className="titulo-publicacion">{fila.titulo}</span>
                </span>
                <span className="metricas-producto">
                  <span>
                    <small>Costo u.</small>
                    <b className="fecha-celeste">{moneda(fila.costoPorUnidad)}</b>
                  </span>
                  <span>
                    <small>Pack</small>
                    <b className={sinPublicacion ? undefined : "pastilla-dorado"}>{sinPublicacion ? "—" : moneda(fila.costoPaqueteVenta)}</b>
                  </span>
                  <span>
                    <small>Ganancia</small>
                    <b className={sinPublicacion || faltaLeer || faltaPack ? undefined : claseGanancia}>{sinPublicacion ? "—" : faltaPack ? MENSAJE_FALTAN_UNIDADES : faltaLeer ? "Falta leer" : moneda(fila.ganancia)}</b>
                  </span>
                </span>
                <span className="acciones-tarjeta" onClick={(evento) => evento.preventDefault()}>
                  <AccionesFila
                    onEditar={() => abrirEditar(fila)}
                    onEliminar={() => void pedirEliminar(fila)}
                  />
                </span>
              </a>
            );
          })}
        </div>
      )}
      {totalFiltrado > 0 && (
        <div className="paginado">
          <button type="button" className="secundario" disabled={cargandoPagina || paginaVista <= 1} onClick={() => setPagina(paginaVista - 1)}>
            Anterior
          </button>
          <span>{desde}–{hasta} de {totalFiltrado}</span>
          <button type="button" className="secundario" disabled={cargandoPagina || paginaVista >= paginas} onClick={() => setPagina(paginaVista + 1)}>
            Siguiente
          </button>
        </div>
      )}
      </div>

      <dialog
        ref={dialogAlta}
        className="modal"
        onCancel={(evento) => evento.preventDefault()}
      >
        <CrearProducto
          enModal
          alCerrar={() => {
            dialogAlta.current?.close();
            if (window.location.pathname.replace(/\/$/, "") === "/nuevo") window.location.assign("/productos");
          }}
          alGuardar={() => {
            dialogAlta.current?.close();
            if (window.location.pathname.replace(/\/$/, "") === "/nuevo") window.location.assign("/productos");
            else recargar();
          }}
        />
      </dialog>

      <dialog
        ref={dialogEditar}
        className="modal"
        onClick={(evento) => {
          if (evento.target === dialogEditar.current) cerrarEditar();
        }}
      >
        <form className="formulario modal-contenido" onSubmit={(evento) => void guardarEdicion(evento)}>
          <header className="modal-cabeza">
            <h3>Editar producto</h3>
          </header>
          <div className="grilla">
            <label>
              Nombre
              <input value={nombreEdit} onChange={(evento) => setNombreEdit(evento.target.value)} required />
            </label>
            <label>
              Detalle
              <input value={detalleEdit} onChange={(evento) => setDetalleEdit(evento.target.value)} />
            </label>
            <label>
              Foto
              <input type="file" accept="image/*" onChange={(evento) => setImagenEdit(evento.target.files?.[0] ?? null)} />
            </label>
          </div>
          <div className="acciones">
            <button className="boton" type="submit" disabled={guardando}>
              {guardando ? "Guardando…" : "Guardar cambios"}
            </button>
            <button type="button" className="secundario" onClick={cerrarEditar}>
              Cerrar
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}

function Fila({
  fila,
  onAbrir,
  onEditar,
  onEliminar,
}: {
  fila: FilaDashboard;
  onAbrir: () => void;
  onEditar: () => void;
  onEliminar: () => void;
}) {
  return (
    <tr className="fila-click" onClick={onAbrir}>
      <td>
        {fila.imagen ? <img className="foto" src={`/imagenes/${fila.imagen}`} alt="" /> : <span className="sin-foto">Sin foto</span>}
      </td>
      <td>
        <strong>{fila.nombre}</strong>
        <div className="detalle">{fila.detalle}</div>
      </td>
      <td>{fila.proveedor || "Sin asignar"}</td>
      <td>{fila.titulo}</td>
      <td>{moneda(fila.costoPorUnidad)}</td>
      <td className="col-oculta-angosta">{moneda(fila.costoPaqueteVenta)}</td>
      <td>{fila.titulo === "—" ? "—" : fila.faltaPack ? MENSAJE_FALTAN_UNIDADES : fila.faltaLeerAviso ? "Falta leer" : moneda(fila.ganancia)}</td>
      <td className={`col-oculta-angosta ${fila.faltaLeerAviso || fila.faltaPack || fila.titulo === "—" ? "" : claseRelacion(fila.relacion)}`}>{fila.faltaLeerAviso || fila.faltaPack || fila.titulo === "—" ? "—" : cantidad(fila.relacion)}</td>
      <td className="celda-acciones" onClick={(evento) => evento.stopPropagation()}>
        <AccionesFila onEditar={onEditar} onEliminar={onEliminar} />
      </td>
    </tr>
  );
}