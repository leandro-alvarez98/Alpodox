import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { achicarImagen } from "../achicarImagen";
import { CambiarFoto } from "../components/CambiarFoto";
import {
  actualizarProducto,
  actualizarCostoFabricacion,
  actualizarPublicacionFabricacion,
  agregarPublicacionFabricacion,
  cantidad,
  crearCostoFabricacion,
  eliminarCostoFabricacion,
  eliminarProducto,
  eliminarPublicacionFabricacion,
  moneda,
  obtenerFabricacion,
  publicacionVacia,
  type CostoFabricacion,
  type CuentaMl,
  type DetalleFabricacion,
  type FilaPublicacionDetalle,
  type PublicacionForm,
} from "../api";

function cuentaDe(fila: FilaPublicacionDetalle): CuentaMl {
  return fila.cuenta === "ALP" ? "ALP" : "Alpodox";
}

function publicacionAForm(fila: FilaPublicacionDetalle): PublicacionForm {
  return {
    cuenta: cuentaDe(fila),
    numeroPublicacion: fila.numeroPublicacion ?? "",
    titulo: fila.titulo,
    unidadesPorPaqueteVenta: String(fila.unidadesPorPaqueteVenta),
    precioPublicado: String(fila.precioPublicado),
    totalRecibido: String(fila.totalRecibido),
  };
}

function TablaPublicaciones({
  filas,
  onEditar,
  onEliminar,
}: {
  filas: FilaPublicacionDetalle[];
  onEditar: (fila: FilaPublicacionDetalle) => void;
  onEliminar: (fila: FilaPublicacionDetalle) => void;
}) {
  return (
    <div className="tabla-wrap tabla-publicaciones-acotada tabla-ajusta">
      <table className="tabla-publicaciones">
        <colgroup>
          <col className="col-numero" />
          <col className="col-texto" />
          <col className="col-pack" />
          <col className="col-monto" />
          <col className="col-monto" />
          <col className="col-monto" />
          <col className="col-relacion" />
          <col className="col-acciones" />
        </colgroup>
        <thead>
          <tr>
            <th>Número</th>
            <th>Título</th>
            <th>Pack venta</th>
            <th>Precio publicado</th>
            <th>Total recibido</th>
            <th>Ganancia</th>
            <th>Ganancia / costo</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {filas.length === 0 && (
            <tr>
              <td colSpan={8}>No hay publicaciones en esta cuenta.</td>
            </tr>
          )}
          {filas.map((fila) => (
            <tr key={fila.id}>
              <td>{fila.numeroPublicacion ?? "—"}</td>
              <td className="celda-titulo">{fila.titulo}</td>
              <td>{cantidad(fila.unidadesPorPaqueteVenta)}</td>
              <td>{moneda(fila.precioPublicado)}</td>
              <td>{moneda(fila.totalRecibido)}</td>
              <td>{moneda(fila.ganancia)}</td>
              <td>{cantidad(fila.relacion)}</td>
              <td className="celda-acciones">
                <button type="button" className="texto" onClick={() => onEditar(fila)}>
                  Editar
                </button>
                <button type="button" className="texto" onClick={() => onEliminar(fila)}>
                  Eliminar
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FabricacionProducto({ id }: { id: string }) {
  const [datos, setDatos] = useState<DetalleFabricacion | null>(null);
  const [error, setError] = useState("");
  const [editandoPublicacionId, setEditandoPublicacionId] = useState<string | null>(null);
  const [cuentaNueva, setCuentaNueva] = useState<CuentaMl>("Alpodox");
  const [cuentaVista, setCuentaVista] = useState<CuentaMl>("Alpodox");
  const [publicacion, setPublicacion] = useState<PublicacionForm>(publicacionVacia());
  const [guardandoPublicacion, setGuardandoPublicacion] = useState(false);
  const [editandoCostoId, setEditandoCostoId] = useState<string | null>(null);
  const [conceptoCosto, setConceptoCosto] = useState("");
  const [valorCosto, setValorCosto] = useState("");
  const [guardandoCosto, setGuardandoCosto] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const dialogPublicacion = useRef<HTMLDialogElement>(null);
  const dialogCosto = useRef<HTMLDialogElement>(null);

  const recargar = useCallback(() => {
    obtenerFabricacion(id)
      .then(setDatos)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo leer el producto."));
  }, [id]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  const publicaciones = datos?.publicaciones ?? [];
  const publicacionesAlpodox = useMemo(
    () => publicaciones.filter((fila) => cuentaDe(fila) === "Alpodox"),
    [publicaciones],
  );
  const publicacionesAlp = useMemo(() => publicaciones.filter((fila) => cuentaDe(fila) === "ALP"), [publicaciones]);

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
    if (!window.confirm(`¿Eliminar la publicación "${fila.titulo}"?`)) return;
    setError("");
    try {
      setDatos(await eliminarPublicacionFabricacion(fila.id, id));
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo eliminar la publicación.");
    }
  }

  function abrirNuevoCosto() {
    setEditandoCostoId(null);
    setConceptoCosto("");
    setValorCosto("");
    dialogCosto.current?.showModal();
  }

  function abrirEditarCosto(fila: CostoFabricacion) {
    setEditandoCostoId(fila.id);
    setConceptoCosto(fila.concepto);
    setValorCosto(String(fila.costo));
    dialogCosto.current?.showModal();
  }

  async function enviarCosto(evento: FormEvent) {
    evento.preventDefault();
    if (!datos) return;
    setError("");
    setGuardandoCosto(true);
    const payload = { concepto: conceptoCosto, costo: valorCosto };
    try {
      if (editandoCostoId) {
        await actualizarCostoFabricacion(editandoCostoId, payload);
      } else {
        await crearCostoFabricacion(datos.presentacion.id, payload);
      }
      setEditandoCostoId(null);
      setConceptoCosto("");
      setValorCosto("");
      dialogCosto.current?.close();
      recargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar el concepto.");
    } finally {
      setGuardandoCosto(false);
    }
  }

  async function pedirEliminarCosto(fila: CostoFabricacion) {
    if (!window.confirm(`¿Eliminar el concepto "${fila.concepto}"?`)) return;
    setError("");
    try {
      await eliminarCostoFabricacion(fila.id);
      recargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo eliminar el concepto.");
    }
  }

  async function pedirEliminarProducto() {
    if (!datos) return;
    if (!window.confirm(`¿Eliminar "${datos.nombre}"?\nDejará de mostrarse en el dashboard.`)) return;
    setEliminando(true);
    setError("");
    try {
      await eliminarProducto(id);
      window.location.assign("/");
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
        <a href="/">Volver al dashboard</a>
      </section>
    );
  }

  const totalCostos = datos.costos.reduce((suma, fila) => suma + fila.costo, 0);

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div className="producto-cabeza">
          <CambiarFoto imagen={datos.imagen} ocupado={subiendoFoto} onArchivo={(archivo) => void cambiarFoto(archivo)} />
          <div>
          <h1>{datos.nombre}</h1>
          <p>
            Fabricación propia · grano {datos.grano} · {datos.diametroMm} mm · {datos.presentacion.nombre} (
            {datos.presentacion.cantidadDiscos} discos). Costo del envase: {moneda(datos.costoFabricacion)}.
          </p>
          <p className="detalle">{datos.detalle}</p>
          </div>
        </div>
        <div className="acciones-encabezado">
          <a className="secundario enlace" href="/">
            Volver
          </a>
          <button type="button" className="texto" disabled={eliminando} onClick={() => void pedirEliminarProducto()}>
            {eliminando ? "Eliminando…" : "Eliminar producto"}
          </button>
        </div>
      </header>

      <div className="cuerpo">
        {error && <p className="error">{error}</p>}

        <section>
          <div className="barra-grilla">
            <h2>Costos de {datos.presentacion.nombre}</h2>
            <button type="button" className="secundario" onClick={abrirNuevoCosto}>
              Agregar concepto
            </button>
          </div>
          <p className="ayuda">
            Esta tabla es común a todos los discos del mismo envase. Si cambiás un costo, se recalcula la ganancia de
            todas esas variantes.
          </p>
          <div className="tabla-wrap acotada">
            <table>
              <thead>
                <tr>
                  <th>Concepto</th>
                  <th>Costo por unidad</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {datos.costos.map((fila) => (
                  <tr key={fila.id}>
                    <td>{fila.concepto}</td>
                    <td>{moneda(fila.costo)}</td>
                    <td>
                      <button type="button" className="texto" onClick={() => abrirEditarCosto(fila)}>
                        Editar
                      </button>
                      <button type="button" className="texto" onClick={() => void pedirEliminarCosto(fila)}>
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
                <tr className="fila-total">
                  <td>
                    <strong>TOTAL</strong>
                  </td>
                  <td>
                    <strong>{moneda(totalCostos)}</strong>
                  </td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="publicaciones-cuentas">
          <div className="barra-grilla">
            <h2>Publicaciones</h2>
            <button type="button" className="secundario" onClick={() => abrirNuevaPublicacion(cuentaVista)}>
              Nueva publicación
            </button>
          </div>
          <div className="pestanas-cuenta" role="tablist">
            <button type="button" role="tab" aria-selected={cuentaVista === "Alpodox"} className={cuentaVista === "Alpodox" ? "boton" : "texto"} onClick={() => setCuentaVista("Alpodox")}>Alpodox</button>
            <button type="button" role="tab" aria-selected={cuentaVista === "ALP"} className={cuentaVista === "ALP" ? "boton" : "texto"} onClick={() => setCuentaVista("ALP")}>ALP</button>
          </div>
          <TablaPublicaciones
            filas={cuentaVista === "Alpodox" ? publicacionesAlpodox : publicacionesAlp}
            onEditar={abrirEditarPublicacion}
            onEliminar={(fila) => void pedirEliminarPublicacion(fila)}
          />
        </section>
      </div>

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
              Título
              <input
                value={publicacion.titulo}
                onChange={(evento) => setPublicacion({ ...publicacion, titulo: evento.target.value })}
                required
              />
            </label>
            <label>
              Unidades por paquete de venta
              <input
                inputMode="decimal"
                value={publicacion.unidadesPorPaqueteVenta}
                onChange={(evento) => setPublicacion({ ...publicacion, unidadesPorPaqueteVenta: evento.target.value })}
                required
              />
            </label>
            <label>
              Precio publicado
              <input
                inputMode="decimal"
                value={publicacion.precioPublicado}
                onChange={(evento) => setPublicacion({ ...publicacion, precioPublicado: evento.target.value })}
                required
              />
            </label>
            <label>
              Total recibido
              <input
                inputMode="decimal"
                value={publicacion.totalRecibido}
                onChange={(evento) => setPublicacion({ ...publicacion, totalRecibido: evento.target.value })}
                required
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
        ref={dialogCosto}
        className="modal"
        onClick={(evento) => {
          if (evento.target === dialogCosto.current) dialogCosto.current?.close();
        }}
      >
        <form className="formulario modal-contenido" onSubmit={(evento) => void enviarCosto(evento)}>
          <header className="modal-cabeza">
            <h3>{editandoCostoId ? "Editar concepto" : "Nuevo concepto"}</h3>
          </header>
          <div className="grilla">
            <label>
              Concepto
              <input value={conceptoCosto} onChange={(evento) => setConceptoCosto(evento.target.value)} required />
            </label>
            <label>
              Costo por unidad
              <input inputMode="decimal" value={valorCosto} onChange={(evento) => setValorCosto(evento.target.value)} required />
            </label>
          </div>
          <div className="acciones">
            <button className="boton" type="submit" disabled={guardandoCosto}>
              {guardandoCosto ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" className="secundario" onClick={() => dialogCosto.current?.close()}>
              Cerrar
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}