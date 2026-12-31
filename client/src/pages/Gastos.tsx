import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { abrirCuadro } from "../abrirCuadro";
import { ayudaKpi } from "../ayudaKpis";
import { IconoEditar, IconoEliminar } from "../components/AccionesFila";
import { EtiquetaKpi } from "../components/EtiquetaKpi";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { CampoMonto } from "../components/CampoMonto";
import { ModalDevoluciones } from "../components/ModalDevoluciones";
import { SelectorCatalogo } from "../components/SelectorCatalogo";
import { ordenarFilas } from "../ordenar";
import { useOrden } from "../useOrden";
import {
  actualizarGasto,
  CAJAS_PAGADORAS,
  crearGasto,
  eliminarGasto,
  hoy,
  listarCategoriasGasto,
  listarPagadores,
  generaDeuda,
  moneda,
  obtenerGastos,
  parsearMonto,
  pendienteDevolver,
  textoADevolver,
  yaPagado,
  type DevolucionConsulta,
  type Gasto,
  type ItemCatalogo,
  type ResumenGastos,
} from "../api";

function Campos({ filas }: { filas: { etiqueta: string; valor: string; clase?: string }[] }) {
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

function dia(fecha: string): string {
  const [anio, mes, diaMes] = fecha.split("-");
  if (!anio || !mes || !diaMes) return fecha;
  return `${diaMes}/${mes}/${anio}`;
}

function hrefCompra(gasto: Gasto): string | null {
  if (!gasto.proveedorId || !gasto.proveedor) return null;
  return `/proveedor/${encodeURIComponent(gasto.proveedor)}/compra/${gasto.fecha}`;
}

function DescripcionGasto({ gasto }: { gasto: Gasto }) {
  const href = hrefCompra(gasto);
  if (!href) return gasto.descripcion;
  return (
    <a
      className="enlace"
      href={href}
      onClick={(evento) => evento.stopPropagation()}
    >
      {gasto.descripcion}
    </a>
  );
}

const vacio = { fecha: hoy(), categoria: "", descripcion: "", cantidad: "1", precio: "", pagadoPor: "Alpodox" };

function valorGasto(gasto: Gasto, campo: string): unknown {
  if (campo === "fecha") return gasto.fecha;
  if (campo === "categoria") return gasto.categoria;
  if (campo === "descripcion") return gasto.descripcion;
  if (campo === "cantidad") return gasto.cantidad;
  if (campo === "precio") return gasto.precio;
  if (campo === "pagadoPor") return gasto.pagadoPor;
  if (campo === "total") return gasto.total;
  if (campo === "aDevolver") return generaDeuda(gasto) ? pendienteDevolver(gasto) : null;
  return null;
}

function totalPorPagador(lista: Gasto[], pagador: string): number {
  const clave = pagador.trim().toLowerCase();
  return lista.filter((gasto) => gasto.pagadoPor.trim().toLowerCase() === clave).reduce((suma, gasto) => suma + gasto.total, 0);
}

function reinversionDeCaja(gastos: Gasto[], devoluciones: DevolucionConsulta[], caja: string): number {
  const ids = new Set(gastos.map((gasto) => gasto.id));
  const pagado = totalPorPagador(gastos, caja);
  const devuelto = devoluciones
    .filter((fila) => ids.has(fila.gastoId) && fila.cuenta === caja)
    .reduce((suma, fila) => suma + fila.monto, 0);
  return pagado + devuelto;
}

function pendientePorPersona(lista: Gasto[], persona: string): number {
  const clave = persona.trim().toLowerCase();
  return lista
    .filter((gasto) => gasto.pagadoPor.trim().toLowerCase() === clave)
    .reduce((suma, gasto) => suma + pendienteDevolver(gasto), 0);
}

function gastoAForm(gasto: Gasto) {
  return {
    fecha: gasto.fecha,
    categoria: gasto.categoria,
    descripcion: gasto.descripcion,
    cantidad: String(gasto.cantidad),
    precio: String(gasto.precio),
    pagadoPor: gasto.pagadoPor,
  };
}

export function Gastos() {
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [devoluciones, setDevoluciones] = useState<DevolucionConsulta[]>([]);
  const [categorias, setCategorias] = useState<ItemCatalogo[]>([]);
  const [form, setForm] = useState(vacio);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [proveedor, setProveedor] = useState("");
  const [categoria, setCategoria] = useState("");
  const [texto, setTexto] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const [devolucion, setDevolucion] = useState<Gasto | null>(null);
  const { orden, alternar } = useOrden();

  function aplicarResumen(res: ResumenGastos) {
    setGastos(res.gastos);
    setDevoluciones(res.devoluciones ?? []);
  }

  useEffect(() => {
    obtenerGastos()
      .then(aplicarResumen)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer los gastos."));
    listarCategoriasGasto()
      .then(setCategorias)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer las categorías."));
  }, []);

  function abrirNuevo() {
    setEditandoId(null);
    setForm({ ...vacio, fecha: hoy() });
    abrirCuadro(dialog.current);
  }

  function cerrarModal() {
    setEditandoId(null);
    setForm({ ...vacio, fecha: hoy() });
    dialog.current?.close();
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setError("");
    setGuardando(true);
    const payload = {
      fecha: form.fecha,
      categoria: form.categoria,
      descripcion: form.descripcion,
      cantidad: Number(form.cantidad.replace(",", ".")),
      precio: parsearMonto(form.precio) ?? Number.NaN,
      pagadoPor: form.pagadoPor,
    };
    try {
      const res = editandoId ? await actualizarGasto(editandoId, payload) : await crearGasto(payload);
      aplicarResumen(res);
      cerrarModal();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar el gasto.");
    } finally {
      setGuardando(false);
    }
  }

  const proveedores = useMemo(() => {
    const nombres = new Set<string>();
    for (const gasto of gastos) {
      if (gasto.proveedor) nombres.add(gasto.proveedor);
    }
    return [...nombres].sort((a, b) => a.localeCompare(b, "es"));
  }, [gastos]);

  const visibles = useMemo(() => {
    const busqueda = texto.trim().toLowerCase();
    return gastos.filter((gasto) => {
      if (proveedor && gasto.proveedor !== proveedor) return false;
      if (categoria && gasto.categoria !== categoria) return false;
      if (busqueda && !gasto.descripcion.toLowerCase().includes(busqueda)) return false;
      return true;
    });
  }, [gastos, proveedor, categoria, texto]);
  const ordenadas = useMemo(() => ordenarFilas(visibles, orden, valorGasto), [visibles, orden]);

  const hayFiltros = Boolean(proveedor || categoria || texto.trim());

  function limpiarFiltros() {
    setProveedor("");
    setCategoria("");
    setTexto("");
  }

  const gastado = useMemo(() => visibles.reduce((suma, gasto) => suma + gasto.total, 0), [visibles]);
  const reinversion = useMemo(() => reinversionDeCaja(visibles, devoluciones, CAJAS_PAGADORAS[0]), [visibles, devoluciones]);
  const reinversionAlp = useMemo(() => reinversionDeCaja(visibles, devoluciones, CAJAS_PAGADORAS[1]), [visibles, devoluciones]);
  const reinversionTienda = useMemo(() => reinversionDeCaja(visibles, devoluciones, CAJAS_PAGADORAS[2]), [visibles, devoluciones]);
  const pendiente = useMemo(
    () => gastos.reduce((suma, gasto) => suma + pendienteDevolver(gasto), 0),
    [gastos],
  );
  const devolverLeandro = useMemo(() => pendientePorPersona(gastos, "Leandro"), [gastos]);
  const devolverCecilia = useMemo(() => pendientePorPersona(gastos, "Cecilia"), [gastos]);

  const deCompra = Boolean(editandoId && gastos.some((gasto) => gasto.id === editandoId && gasto.proveedorId));

  return (
    <section className="pantalla lista-gastos">
      <header className="encabezado">
        <div className="titulo-accion">
          <div>
            <h1>Gastos</h1>
            <p className="solo-escritorio">
              El total de cada fila es cantidad por precio unidad. La reinversión separa lo que salió de Alpodox, ALP y Tienda Nube.
            </p>
          </div>
          <button type="button" className="boton solo-celular" onClick={abrirNuevo}>+ Gasto</button>
        </div>
        <div className="resumen">
          <article>
            <EtiquetaKpi nombre="Total gastado" ayuda={ayudaKpi.totalGastado} />
            <strong>{moneda(gastado)}</strong>
          </article>
          <article>
            <EtiquetaKpi nombre={`Reinversión (${CAJAS_PAGADORAS[0]})`} ayuda={ayudaKpi.reinversion(CAJAS_PAGADORAS[0])} />
            <strong>{moneda(reinversion)}</strong>
          </article>
          <article className="solo-escritorio">
            <EtiquetaKpi nombre={`Reinversión (${CAJAS_PAGADORAS[1]})`} ayuda={ayudaKpi.reinversion(CAJAS_PAGADORAS[1])} />
            <strong>{moneda(reinversionAlp)}</strong>
          </article>
          <article className="solo-escritorio">
            <EtiquetaKpi nombre={`Reinversión (${CAJAS_PAGADORAS[2]})`} ayuda={ayudaKpi.reinversion(CAJAS_PAGADORAS[2])} />
            <strong>{moneda(reinversionTienda)}</strong>
          </article>
          <article className="solo-escritorio">
            <EtiquetaKpi nombre="Pendiente de devolver" ayuda={ayudaKpi.pendienteDevolver} />
            <strong>{moneda(pendiente)}</strong>
          </article>
          <article>
            <EtiquetaKpi nombre="A devolver (Leandro)" ayuda={ayudaKpi.aDevolverPersona("Leandro")} />
            <strong>{moneda(devolverLeandro)}</strong>
          </article>
          <article>
            <EtiquetaKpi nombre="A devolver (Cecilia)" ayuda={ayudaKpi.aDevolverPersona("Cecilia")} />
            <strong>{moneda(devolverCecilia)}</strong>
          </article>
        </div>
      </header>

      <form className="filtros filtros-gastos" onSubmit={(evento) => evento.preventDefault()}>
        <div className="filtros-pareja">
          <label>
            Proveedor
            <select value={proveedor} onChange={(evento) => setProveedor(evento.target.value)}>
              <option value="">Todos</option>
              {proveedores.map((nombre) => (
                <option key={nombre} value={nombre}>{nombre}</option>
              ))}
            </select>
          </label>
          <label>
            Categoría
            <select value={categoria} onChange={(evento) => setCategoria(evento.target.value)}>
              <option value="">Todas</option>
              {categorias.map((item) => (
                <option key={item.id} value={item.nombre}>{item.nombre}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="filtros-buscar">
          <label>
            Buscar
            <input
              value={texto}
              onChange={(evento) => setTexto(evento.target.value)}
              placeholder="Descripción"
            />
          </label>
          <button type="button" className="secundario" onClick={limpiarFiltros} disabled={!hayFiltros}>
            Limpiar filtros
          </button>
        </div>
      </form>

      <div className="barra-nota">
        <div>
          <h2>Movimientos</h2>
          <p className="nota nota-fija">Las filas que salen de una compra actualizan el monto con los productos, el descuento y el envío.</p>
        </div>
        <button type="button" className="boton solo-escritorio" onClick={abrirNuevo}>+ Gasto</button>
      </div>

      {error && <p className="error">{error}</p>}

      {gastos.length === 0 ? (
        <p className="vacio">Todavía no hay gastos cargados.</p>
      ) : visibles.length === 0 ? (
        <p className="vacio">
          Ningún gasto coincide con los filtros.{" "}
          <button type="button" className="texto" onClick={limpiarFiltros}>
            Limpiar filtros
          </button>
        </p>
      ) : (
        <>
        <div className="tabla-wrap tabla-gastos solo-escritorio">
          <table>
            <thead>
              <tr>
                <CabeceraOrden campo="fecha" orden={orden} onOrden={alternar}>Fecha</CabeceraOrden>
                <CabeceraOrden campo="categoria" orden={orden} onOrden={alternar}>Categoría</CabeceraOrden>
                <CabeceraOrden campo="descripcion" orden={orden} onOrden={alternar}>Descripción</CabeceraOrden>
                <CabeceraOrden campo="cantidad" orden={orden} onOrden={alternar}>Cantidad</CabeceraOrden>
                <CabeceraOrden campo="precio" orden={orden} onOrden={alternar}>Precio unidad</CabeceraOrden>
                <CabeceraOrden campo="pagadoPor" orden={orden} onOrden={alternar}>Pagado por</CabeceraOrden>
                <CabeceraOrden campo="total" orden={orden} onOrden={alternar}>Total</CabeceraOrden>
                <CabeceraOrden campo="aDevolver" orden={orden} onOrden={alternar} className="solo-escritorio">A devolver</CabeceraOrden>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {ordenadas.map((gasto) => {
                const personal = generaDeuda(gasto);
                return (
                <tr
                  key={gasto.id}
                  className={personal ? "fila-click" : undefined}
                  onClick={() => { if (personal) setDevolucion(gasto); }}
                >
                  <td>{dia(gasto.fecha)}</td>
                  <td>{gasto.categoria}</td>
                  <td><DescripcionGasto gasto={gasto} /></td>
                  <td>{gasto.cantidad}</td>
                  <td>{moneda(gasto.precio)}</td>
                  <td>{gasto.pagadoPor}</td>
                  <td>{moneda(gasto.total)}</td>
                  <td className="solo-escritorio">
                    {personal ? (
                      <span className={yaPagado(gasto) ? "pastilla-positiva" : "pastilla-neutra"}>
                        {textoADevolver(gasto)}
                      </span>
                    ) : ""}
                  </td>
                  <td>
                    <span className="acciones-fila" onClick={(evento) => evento.stopPropagation()}>
                      <button
                        type="button"
                        className="texto icono"
                        aria-label="Editar"
                        onClick={() => {
                          setEditandoId(gasto.id);
                          setForm(gastoAForm(gasto));
                          abrirCuadro(dialog.current);
                        }}
                      >
                        <IconoEditar />
                      </button>
                      {!gasto.proveedorId && !gasto.deInsumo && (
                        <button
                          type="button"
                          className="texto icono"
                          aria-label="Eliminar"
                          onClick={() => {
                            if (!window.confirm("¿Eliminar este gasto?")) return;
                            setError("");
                            eliminarGasto(gasto.id)
                              .then(aplicarResumen)
                              .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo eliminar el gasto."));
                          }}
                        >
                          <IconoEliminar />
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="tarjetas-registros">
          {ordenadas.map((gasto) => {
            const personal = generaDeuda(gasto);
            return (
              <article
                key={gasto.id}
                className={personal ? "tarjeta-registro con-titulo tarjeta-click" : "tarjeta-registro con-titulo"}
                onClick={() => { if (personal) setDevolucion(gasto); }}
              >
                <div className="tarjeta-titulo">
                  <span>Descripción</span>
                  <strong><DescripcionGasto gasto={gasto} /></strong>
                </div>
                <div className="tarjeta-columnas">
                  <Campos
                    filas={[
                      { etiqueta: "Fecha", valor: dia(gasto.fecha), clase: "fecha-celeste" },
                      { etiqueta: "Categoría", valor: gasto.categoria },
                      { etiqueta: "Pagado por", valor: gasto.pagadoPor },
                    ]}
                  />
                  <Campos
                    filas={[
                      { etiqueta: "Cantidad", valor: String(gasto.cantidad) },
                      { etiqueta: "Precio unidad", valor: moneda(gasto.precio) },
                      { etiqueta: "Total", valor: moneda(gasto.total), clase: "pastilla-positiva" },
                      { etiqueta: "A devolver", valor: personal ? textoADevolver(gasto) : "", clase: personal ? (yaPagado(gasto) ? "pastilla-positiva" : "pastilla-neutra") : undefined },
                    ]}
                  />
                </div>
                <div className="acciones-tarjeta" onClick={(evento) => evento.stopPropagation()}>
                  <span className="acciones-fila">
                    <button
                      type="button"
                      className="texto icono"
                      aria-label="Editar"
                      onClick={() => {
                        setEditandoId(gasto.id);
                        setForm(gastoAForm(gasto));
                        abrirCuadro(dialog.current);
                      }}
                    >
                      <IconoEditar />
                    </button>
                    {!gasto.proveedorId && !gasto.deInsumo && (
                      <button
                        type="button"
                        className="texto icono"
                        aria-label="Eliminar"
                        onClick={() => {
                          if (!window.confirm("¿Eliminar este gasto?")) return;
                          setError("");
                          eliminarGasto(gasto.id)
                            .then(aplicarResumen)
                            .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo eliminar el gasto."));
                        }}
                      >
                        <IconoEliminar />
                      </button>
                    )}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
        </>
      )}

      <dialog ref={dialog} className="modal" tabIndex={-1} onClick={(evento) => { if (evento.target === dialog.current) cerrarModal(); }}>
        <form className="formulario modal-contenido" onSubmit={enviar}>
          <header className="modal-cabeza">
            <h3>{editandoId ? "Editar gasto" : "Nuevo gasto"}</h3>
          </header>
          <div className="grilla">
            <label>
              Fecha
              <input type="date" value={form.fecha} onChange={(evento) => setForm({ ...form, fecha: evento.target.value })} required readOnly={deCompra} />
            </label>
            <SelectorCatalogo
              etiqueta="Categoría"
              value={form.categoria}
              onChange={(categoria) => setForm({ ...form, categoria })}
              cargar={listarCategoriasGasto}
              elegirPrimero
            />
            <label>
              Descripción
              <input value={form.descripcion} onChange={(evento) => setForm({ ...form, descripcion: evento.target.value })} required />
            </label>
            <div className="grilla pareja">
              <label>
                Cantidad
                <input inputMode="decimal" value={form.cantidad} onChange={(evento) => setForm({ ...form, cantidad: evento.target.value })} required readOnly={deCompra} />
              </label>
              <label>
                Precio unidad
                <CampoMonto value={form.precio} onChange={(precio) => setForm({ ...form, precio })} required readOnly={deCompra} />
              </label>
            </div>
            <SelectorCatalogo
              etiqueta="Pagado por"
              value={form.pagadoPor}
              onChange={(pagadoPor) => setForm({ ...form, pagadoPor })}
              cargar={listarPagadores}
            />
          </div>
          <div className="acciones">
            <button className="boton" type="submit" disabled={guardando}>
              {guardando ? "Guardando…" : editandoId ? "Guardar cambios" : "Agregar gasto"}
            </button>
            <button type="button" className="secundario" onClick={cerrarModal}>Cerrar</button>
          </div>
        </form>
      </dialog>
      {devolucion && (
        <ModalDevoluciones
          gasto={gastos.find((gasto) => gasto.id === devolucion.id) ?? devolucion}
          onCerrar={() => setDevolucion(null)}
          onActualizar={aplicarResumen}
        />
      )}
    </section>
  );
}