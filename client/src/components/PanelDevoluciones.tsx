import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CabeceraOrden } from "./CabeceraOrden";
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
import { IconoEditar } from "./AccionesFila";
import { CampoMonto } from "./CampoMonto";

function dia(fecha: string): string {
  const [anio, mes, diaMes] = fecha.split("-");
  if (!anio || !mes || !diaMes) return fecha;
  return `${diaMes}/${mes}/${anio}`;
}

const vacio = { fecha: "", monto: "", nota: "", cuenta: "" };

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

export function PanelDevoluciones({
  gasto,
  onActualizar,
  onCerrar,
  camposAlPedir = false,
}: {
  gasto: Gasto;
  onActualizar: (resumen: ResumenGastos) => void;
  onCerrar?: () => void;
  camposAlPedir?: boolean;
}) {
  const [filas, setFilas] = useState<Devolucion[]>([]);
  const [form, setForm] = useState(vacio);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [formularioAbierto, setFormularioAbierto] = useState(!camposAlPedir);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const { orden, alternar } = useOrden();
  const filasOrdenadas = useMemo(() => ordenarFilas(filas, orden, valorDevolucion), [filas, orden]);
  const filaEditada = editandoId ? filas.find((fila) => fila.id === editandoId) : undefined;
  const falta = pendienteDevolver(gasto);
  const sugerido = falta + Number(filaEditada?.monto ?? 0);
  const mostrarSugerido = falta > 0.009 && sugerido > 0.009;

  useEffect(() => {
    setCargando(true);
    setError("");
    listarDevoluciones(gasto.id)
      .then(setFilas)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer las devoluciones."))
      .finally(() => setCargando(false));
  }, [gasto.id]);

  function abrirAlta() {
    setEditandoId(null);
    setForm({ ...vacio, fecha: hoy() });
    setFormularioAbierto(true);
    setError("");
  }

  function abrirEdicion(fila: Devolucion) {
    setEditandoId(fila.id);
    setForm({ fecha: fila.fecha, monto: String(fila.monto), nota: fila.nota, cuenta: fila.cuenta ?? "" });
    setFormularioAbierto(true);
    setError("");
  }

  function cerrarFormulario() {
    setEditandoId(null);
    setForm({ ...vacio, fecha: hoy() });
    if (camposAlPedir) setFormularioAbierto(false);
  }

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
      cerrarFormulario();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar la devolución.");
    } finally {
      setGuardando(false);
    }
  }

  const lista = (
    <>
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
            {cargando ? (
              <tr>
                <td colSpan={5}>Cargando…</td>
              </tr>
            ) : filas.length === 0 ? (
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
                    onClick={() => abrirEdicion(fila)}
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
        {cargando ? (
          <p>Cargando…</p>
        ) : filas.length === 0 ? (
          <p>Todavía no hay devoluciones de este gasto.</p>
        ) : filas.map((fila) => (
          <article key={fila.id} className="tarjeta-registro tarjeta-devolucion">
            <div className="tarjeta-devolucion-fila">
              <div>
                <span>Fecha</span>
                <strong className="fecha-celeste">{dia(fila.fecha)}</strong>
              </div>
              <div>
                <span>Cuenta</span>
                <strong>{textoCuenta(fila.cuenta)}</strong>
              </div>
              <div className="tarjeta-devolucion-monto">
                <span>Monto</span>
                <strong className="pastilla-positiva">{moneda(fila.monto)}</strong>
              </div>
              <button
                type="button"
                className="texto icono tarjeta-devolucion-editar"
                aria-label="Editar"
                onClick={() => abrirEdicion(fila)}
              >
                <IconoEditar />
              </button>
            </div>
            <div className="tarjeta-nota">
              <span>Nota</span>
              <p>{fila.nota || "—"}</p>
            </div>
          </article>
        ))}
      </div>
    </>
  );

  const campos = (
    <div className="grilla">
      <label>
        Fecha
        <input type="date" value={form.fecha || hoy()} onChange={(evento) => setForm({ ...form, fecha: evento.target.value })} required />
      </label>
      <div className="campo-monto">
        <span className="campo-monto-titulo">
          <label htmlFor={`monto-devolucion-${gasto.id}`}>Monto</label>
          {mostrarSugerido && (
            <button
              type="button"
              className="texto completar-gasto solo-celular"
              onClick={() => setForm({ ...form, monto: String(sugerido) })}
            >
              Completar gasto {moneda(sugerido)}
            </button>
          )}
        </span>
        <CampoMonto id={`monto-devolucion-${gasto.id}`} value={form.monto} onChange={(monto) => setForm({ ...form, monto })} required />
      </div>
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
  );

  if (camposAlPedir) {
    return (
      <div className="panel-devoluciones">
        {lista}
        {formularioAbierto ? (
          <form className="formulario" onSubmit={enviar}>
            {campos}
            <div className="acciones">
              <button className="boton" type="submit" disabled={guardando}>
                {guardando ? "Guardando…" : editandoId ? "Guardar cambios" : "Agregar devolución"}
              </button>
              <button type="button" className="secundario" onClick={cerrarFormulario}>
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <div className="acciones">
            <button type="button" className="boton" onClick={abrirAlta}>
              Agregar devolución
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <form className="formulario" onSubmit={enviar}>
      {lista}
      {campos}
      <div className="acciones">
        <button className="boton" type="submit" disabled={guardando}>
          {guardando ? "Guardando…" : editandoId ? "Guardar cambios" : "Agregar devolución"}
        </button>
        {editandoId && (
          <button type="button" className="secundario" onClick={cerrarFormulario}>
            Cancelar edición
          </button>
        )}
        {onCerrar && (
          <button type="button" className="secundario" onClick={onCerrar}>Cerrar</button>
        )}
      </div>
    </form>
  );
}
