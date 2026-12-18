import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  actualizarDevolucion,
  crearDevolucion,
  hoy,
  listarDevoluciones,
  moneda,
  pendienteDevolver,
  type Devolucion,
  type Gasto,
  type ResumenGastos,
} from "../api";
import { abrirCuadro } from "../abrirCuadro";
import { IconoEditar } from "./AccionesFila";

function dia(fecha: string): string {
  const [anio, mes, diaMes] = fecha.split("-");
  if (!anio || !mes || !diaMes) return fecha;
  return `${diaMes}/${mes}/${anio}`;
}

const vacio = { fecha: "", monto: "", nota: "" };

export function ModalDevoluciones({
  gasto,
  onCerrar,
  onActualizar,
}: {
  gasto: Gasto;
  onCerrar: () => void;
  onActualizar: (resumen: ResumenGastos) => void;
}) {
  const [filas, setFilas] = useState<Devolucion[]>([]);
  const [form, setForm] = useState(vacio);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const pendiente = pendienteDevolver(gasto);

  useEffect(() => {
    abrirCuadro(dialog.current);
  }, []);

  useEffect(() => {
    listarDevoluciones(gasto.id)
      .then(setFilas)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer las devoluciones."));
  }, [gasto.id]);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setError("");
    setGuardando(true);
    const datos = {
      fecha: form.fecha || hoy(),
      monto: form.monto,
      nota: form.nota,
    };
    try {
      const res = editandoId
        ? await actualizarDevolucion(gasto.id, editandoId, datos)
        : await crearDevolucion(gasto.id, datos);
      setFilas(res.devoluciones);
      onActualizar(res);
      setEditandoId(null);
      setForm({ ...vacio, fecha: hoy() });
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar la devolución.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <dialog ref={dialog} className="modal" tabIndex={-1} onClick={(evento) => { if (evento.target === dialog.current) onCerrar(); }}>
      <form className="formulario modal-contenido" onSubmit={enviar}>
        <header className="modal-cabeza apilada">
          <h3>Devoluciones</h3>
          <p>
            {dia(gasto.fecha)} · {gasto.descripcion}. Lo puso {gasto.pagadoPor}. Total {moneda(gasto.total)}. Falta {moneda(pendiente)}.
          </p>
        </header>
        {error && <p className="error">{error}</p>}
        <div className="tabla-wrap acotada solo-escritorio">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Monto</th>
                <th>Nota</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filas.length === 0 ? (
                <tr>
                  <td colSpan={4}>Todavía no hay devoluciones de este gasto.</td>
                </tr>
              ) : filas.map((fila) => (
                <tr key={fila.id}>
                  <td>{dia(fila.fecha)}</td>
                  <td>{moneda(fila.monto)}</td>
                  <td>{fila.nota}</td>
                  <td>
                    <button
                      type="button"
                      className="texto icono"
                      aria-label="Editar"
                      onClick={() => {
                        setEditandoId(fila.id);
                        setForm({ fecha: fila.fecha, monto: String(fila.monto), nota: fila.nota });
                      }}
                    >
                      <IconoEditar />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="tarjetas-registros">
          {filas.length === 0 ? (
            <p>Todavía no hay devoluciones de este gasto.</p>
          ) : filas.map((fila) => (
            <article key={fila.id} className="tarjeta-registro">
              <div className="tarjeta-columnas">
                <dl>
                  <div>
                    <dt>Fecha</dt>
                    <dd className="fecha-celeste">{dia(fila.fecha)}</dd>
                  </div>
                </dl>
                <dl>
                  <div>
                    <dt>Monto</dt>
                    <dd className="pastilla-positiva">{moneda(fila.monto)}</dd>
                  </div>
                </dl>
              </div>
              <div className="tarjeta-nota">
                <span>Nota</span>
                <p>{fila.nota || "—"}</p>
              </div>
              <div className="acciones-tarjeta">
                <button
                  type="button"
                  className="texto icono"
                  aria-label="Editar"
                  onClick={() => {
                    setEditandoId(fila.id);
                    setForm({ fecha: fila.fecha, monto: String(fila.monto), nota: fila.nota });
                  }}
                >
                  <IconoEditar />
                </button>
              </div>
            </article>
          ))}
        </div>
        <div className="grilla">
          <label>
            Fecha
            <input type="date" value={form.fecha || hoy()} onChange={(evento) => setForm({ ...form, fecha: evento.target.value })} required />
          </label>
          <label>
            Monto
            <input inputMode="decimal" value={form.monto} onChange={(evento) => setForm({ ...form, monto: evento.target.value })} required />
          </label>
          <label>
            Nota
            <input value={form.nota} onChange={(evento) => setForm({ ...form, nota: evento.target.value })} />
          </label>
        </div>
        <div className="acciones">
          <button className="boton" type="submit" disabled={guardando}>
            {guardando ? "Guardando…" : editandoId ? "Guardar cambios" : "Agregar devolución"}
          </button>
          {editandoId && (
            <button type="button" className="secundario" onClick={() => { setEditandoId(null); setForm(vacio); }}>
              Cancelar edición
            </button>
          )}
          <button type="button" className="secundario" onClick={onCerrar}>Cerrar</button>
        </div>
      </form>
    </dialog>
  );
}
