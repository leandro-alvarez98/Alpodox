import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CabeceraOrden } from "./CabeceraOrden";
import { OrdenMovil } from "./OrdenMovil";
import { ordenarFilas } from "../ordenar";
import { useOrden } from "../useOrden";
import {
  actualizarDevolucion,
  CAJAS_PAGADORAS,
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

const vacio = { fecha: "", monto: "", nota: "", cuenta: "" };

const CAMPOS_DEVOLUCION = [
  { id: "fecha", etiqueta: "Fecha" },
  { id: "cuenta", etiqueta: "Cuenta" },
  { id: "monto", etiqueta: "Monto" },
  { id: "nota", etiqueta: "Nota" },
];

function valorDevolucion(fila: Devolucion, campo: string): unknown {
  if (campo === "fecha") return fila.fecha;
  if (campo === "cuenta") return fila.cuenta;
  if (campo === "monto") return fila.monto;
  if (campo === "nota") return fila.nota;
  return null;
}

function textoCuenta(cuenta: string | null): string {
  return cuenta?.trim() || "Falta cuenta";
}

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
  const { orden, setOrden, alternar } = useOrden();
  const filasOrdenadas = useMemo(() => ordenarFilas(filas, orden, valorDevolucion), [filas, orden]);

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
      cuenta: form.cuenta,
    };
    try {
      const res = editandoId
        ? await actualizarDevolucion(gasto.id, editandoId, datos)
        : await crearDevolucion(gasto.id, datos);
      setFilas(res.devolucionesDelGasto);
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
                <CabeceraOrden campo="fecha" orden={orden} onOrden={alternar}>Fecha</CabeceraOrden>
                <CabeceraOrden campo="cuenta" orden={orden} onOrden={alternar}>Cuenta</CabeceraOrden>
                <CabeceraOrden campo="monto" orden={orden} onOrden={alternar}>Monto</CabeceraOrden>
                <CabeceraOrden campo="nota" orden={orden} onOrden={alternar}>Nota</CabeceraOrden>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filas.length === 0 ? (
                <tr>
                  <td colSpan={5}>Todavía no hay devoluciones de este gasto.</td>
                </tr>
              ) : filasOrdenadas.map((fila) => (
                <tr key={fila.id}>
                  <td>{dia(fila.fecha)}</td>
                  <td>{textoCuenta(fila.cuenta)}</td>
                  <td>{moneda(fila.monto)}</td>
                  <td>{fila.nota}</td>
                  <td>
                    <button
                      type="button"
                      className="texto icono"
                      aria-label="Editar"
                      onClick={() => {
                        setEditandoId(fila.id);
                        setForm({ fecha: fila.fecha, monto: String(fila.monto), nota: fila.nota, cuenta: fila.cuenta ?? "" });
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
        <OrdenMovil campos={CAMPOS_DEVOLUCION} orden={orden} onCambiar={setOrden} />
        <div className="tarjetas-registros">
          {filasOrdenadas.length === 0 ? (
            <p>Todavía no hay devoluciones de este gasto.</p>
          ) : filasOrdenadas.map((fila) => (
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
                    <dt>Cuenta</dt>
                    <dd>{textoCuenta(fila.cuenta)}</dd>
                  </div>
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
                    setForm({ fecha: fila.fecha, monto: String(fila.monto), nota: fila.nota, cuenta: fila.cuenta ?? "" });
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
            Cuenta
            <select value={form.cuenta} onChange={(evento) => setForm({ ...form, cuenta: evento.target.value })} required>
              <option value="">Elegí la cuenta</option>
              {CAJAS_PAGADORAS.map((caja) => (
                <option key={caja} value={caja}>{caja}</option>
              ))}
            </select>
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
            <button type="button" className="secundario" onClick={() => { setEditandoId(null); setForm({ ...vacio, fecha: hoy() }); }}>
              Cancelar edición
            </button>
          )}
          <button type="button" className="secundario" onClick={onCerrar}>Cerrar</button>
        </div>
      </form>
    </dialog>
  );
}
