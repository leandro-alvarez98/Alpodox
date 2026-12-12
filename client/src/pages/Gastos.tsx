import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { IconoEditar, IconoEliminar } from "../components/AccionesFila";
import { SelectorCatalogo } from "../components/SelectorCatalogo";
import {
  actualizarGasto,
  crearCategoriaGasto,
  crearGasto,
  crearPagador,
  eliminarGasto,
  hoy,
  listarCategoriasGasto,
  listarPagadores,
  moneda,
  obtenerGastos,
  type Gasto,
  type ItemCatalogo,
} from "../api";

function dia(fecha: string): string {
  const [anio, mes, diaMes] = fecha.split("-");
  if (!anio || !mes || !diaMes) return fecha;
  return `${diaMes}/${mes}/${anio}`;
}

const vacio = { fecha: hoy(), categoria: "", descripcion: "", cantidad: "1", precio: "", pagadoPor: "Alpodox" };

function totalPorPagador(lista: Gasto[], pagador: string): number {
  const clave = pagador.trim().toLowerCase();
  return lista.filter((gasto) => gasto.pagadoPor.trim().toLowerCase() === clave).reduce((suma, gasto) => suma + gasto.total, 0);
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
  const [categorias, setCategorias] = useState<ItemCatalogo[]>([]);
  const [recuperado, setRecuperado] = useState(0);
  const [form, setForm] = useState(vacio);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [textoBorrador, setTextoBorrador] = useState("");
  const [proveedor, setProveedor] = useState("");
  const [categoria, setCategoria] = useState("");
  const [texto, setTexto] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  function aplicarResumen(res: { gastos: Gasto[]; recuperadoVentas: number }) {
    setGastos(res.gastos);
    setRecuperado(res.recuperadoVentas ?? 0);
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
    dialog.current?.showModal();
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
      precio: Number(form.precio.replace(",", ".")),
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

  const hayFiltros = Boolean(proveedor || categoria || texto.trim() || textoBorrador.trim());

  function aplicarFiltros(evento: FormEvent) {
    evento.preventDefault();
    setTexto(textoBorrador);
  }

  function limpiarFiltros() {
    setTextoBorrador("");
    setProveedor("");
    setCategoria("");
    setTexto("");
  }

  const gastado = useMemo(() => visibles.reduce((suma, gasto) => suma + gasto.total, 0), [visibles]);
  const inversionCeci = useMemo(() => totalPorPagador(visibles, "Ceci"), [visibles]);
  const inversionRicardo = useMemo(() => totalPorPagador(visibles, "Ricardo"), [visibles]);
  const inversionLeandro = useMemo(() => totalPorPagador(visibles, "Leandro"), [visibles]);
  const reinversion = useMemo(() => totalPorPagador(visibles, "Alpodox"), [visibles]);

  const deCompra = Boolean(editandoId && gastos.some((gasto) => gasto.id === editandoId && gasto.proveedorId));

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Gastos</h1>
          <p>
            El total de cada fila es cantidad por precio. La reinversión suma los gastos pagados por Alpodox. Lo compartido
            entre los tres u otros pagadores no entra en esos totalizadores.
          </p>
        </div>
        <div className="resumen">
          <article>
            <span>Recuperado en ventas</span>
            <strong>{moneda(recuperado)}</strong>
          </article>
          <article>
            <span>Total gastado</span>
            <strong>{moneda(gastado)}</strong>
          </article>
          <article>
            <span>Inversión Ceci</span>
            <strong>{moneda(inversionCeci)}</strong>
          </article>
          <article>
            <span>Inversión Ricardo</span>
            <strong>{moneda(inversionRicardo)}</strong>
          </article>
          <article>
            <span>Inversión Leandro</span>
            <strong>{moneda(inversionLeandro)}</strong>
          </article>
          <article>
            <span>Reinversión (Alpodox)</span>
            <strong>{moneda(reinversion)}</strong>
          </article>
        </div>
      </header>

      <form className="filtros" onSubmit={aplicarFiltros}>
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
        <label>
          Buscar
          <input
            value={textoBorrador}
            onChange={(evento) => setTextoBorrador(evento.target.value)}
            placeholder="Descripción"
          />
        </label>
        <div className="filtros-acciones">
          <button type="submit" className="secundario">Buscar</button>
          <button type="button" className="secundario" onClick={limpiarFiltros} disabled={!hayFiltros}>
            Limpiar filtros
          </button>
        </div>
      </form>

      <div className="barra-grilla">
        <h2>Movimientos</h2>
        <button type="button" className="boton" onClick={abrirNuevo}>+ Nuevo gasto</button>
      </div>
      <p className="nota nota-fija">Las filas que salen de una compra actualizan el monto con los productos, el descuento y el envío.</p>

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
        <div className="tabla-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Categoría</th>
                <th>Descripción</th>
                <th>Cantidad</th>
                <th>Precio</th>
                <th>Pagado por</th>
                <th>Total</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((gasto) => (
                <tr key={gasto.id}>
                  <td>{dia(gasto.fecha)}</td>
                  <td>{gasto.categoria}</td>
                  <td>{gasto.descripcion}</td>
                  <td>{gasto.cantidad}</td>
                  <td>{moneda(gasto.precio)}</td>
                  <td>{gasto.pagadoPor}</td>
                  <td>{moneda(gasto.total)}</td>
                  <td>
                    <span className="acciones-fila">
                      <button
                        type="button"
                        className="texto icono"
                        aria-label="Editar"
                        onClick={() => {
                          setEditandoId(gasto.id);
                          setForm(gastoAForm(gasto));
                          dialog.current?.showModal();
                        }}
                      >
                        <IconoEditar />
                      </button>
                      {!gasto.proveedorId && (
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
              ))}
            </tbody>
          </table>
        </div>
      )}

      <dialog ref={dialog} className="modal" onClick={(evento) => { if (evento.target === dialog.current) cerrarModal(); }}>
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
              crear={crearCategoriaGasto}
              textoAlta="Agregar categoría"
              placeholderAlta="Nombre de la categoría"
              elegirPrimero
            />
            <label>
              Descripción
              <input value={form.descripcion} onChange={(evento) => setForm({ ...form, descripcion: evento.target.value })} required />
            </label>
            <label>
              Cantidad
              <input inputMode="decimal" value={form.cantidad} onChange={(evento) => setForm({ ...form, cantidad: evento.target.value })} required readOnly={deCompra} />
            </label>
            <label>
              Precio
              <input inputMode="decimal" value={form.precio} onChange={(evento) => setForm({ ...form, precio: evento.target.value })} required readOnly={deCompra} />
            </label>
            <SelectorCatalogo
              etiqueta="Pagado por"
              value={form.pagadoPor}
              onChange={(pagadoPor) => setForm({ ...form, pagadoPor })}
              cargar={listarPagadores}
              crear={crearPagador}
              textoAlta="Agregar pagador"
              placeholderAlta="Nombre de quien paga"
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
    </section>
  );
}