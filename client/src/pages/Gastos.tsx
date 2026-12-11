import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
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
  const [recuperado, setRecuperado] = useState(0);
  const [form, setForm] = useState(vacio);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  function aplicarResumen(res: { gastos: Gasto[]; recuperadoVentas: number }) {
    setGastos(res.gastos);
    setRecuperado(res.recuperadoVentas ?? 0);
  }

  useEffect(() => {
    obtenerGastos()
      .then(aplicarResumen)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer los gastos."));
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

  const gastado = useMemo(() => gastos.reduce((suma, gasto) => suma + gasto.total, 0), [gastos]);
  const inversionCeci = useMemo(() => totalPorPagador(gastos, "Ceci"), [gastos]);
  const inversionRicardo = useMemo(() => totalPorPagador(gastos, "Ricardo"), [gastos]);
  const inversionLeandro = useMemo(() => totalPorPagador(gastos, "Leandro"), [gastos]);
  const reinversion = useMemo(() => totalPorPagador(gastos, "Alpodox"), [gastos]);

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

      <div className="barra-grilla">
        <h2>Movimientos</h2>
        <button type="button" className="boton" onClick={abrirNuevo}>+ Nuevo gasto</button>
      </div>

      {error && <p className="error">{error}</p>}

      {gastos.length === 0 ? (
        <p className="vacio">Todavía no hay gastos cargados.</p>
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
              {gastos.map((gasto) => (
                <tr key={gasto.id}>
                  <td>{dia(gasto.fecha)}</td>
                  <td>{gasto.categoria}</td>
                  <td>{gasto.descripcion}</td>
                  <td>{gasto.cantidad}</td>
                  <td>{moneda(gasto.precio)}</td>
                  <td>{gasto.pagadoPor}</td>
                  <td>{moneda(gasto.total)}</td>
                  <td>
                    <button
                      type="button"
                      className="texto"
                      onClick={() => {
                        setEditandoId(gasto.id);
                        setForm(gastoAForm(gasto));
                        dialog.current?.showModal();
                      }}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="texto"
                      onClick={() => {
                        if (!window.confirm("¿Eliminar este gasto?")) return;
                        setError("");
                        eliminarGasto(gasto.id)
                          .then(aplicarResumen)
                          .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo eliminar el gasto."));
                      }}
                    >
                      Eliminar
                    </button>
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
              <input type="date" value={form.fecha} onChange={(evento) => setForm({ ...form, fecha: evento.target.value })} required />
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
              <input inputMode="decimal" value={form.cantidad} onChange={(evento) => setForm({ ...form, cantidad: evento.target.value })} required />
            </label>
            <label>
              Precio
              <input inputMode="decimal" value={form.precio} onChange={(evento) => setForm({ ...form, precio: evento.target.value })} required />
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