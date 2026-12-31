import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { abrirCuadro } from "../abrirCuadro";
import { ayudaKpi } from "../ayudaKpis";
import { IconoEditar } from "../components/AccionesFila";
import { EtiquetaKpi } from "../components/EtiquetaKpi";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { CampoMonto } from "../components/CampoMonto";
import { ordenarFilas } from "../ordenar";
import { useOrden } from "../useOrden";
import {
  actualizarGanancia,
  CAJAS_PAGADORAS,
  crearGanancia,
  hoy,
  moneda,
  obtenerGanancias,
  SOCIOS_GANANCIA,
  type Ganancia,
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

const vacio = { fecha: hoy(), persona: "", monto: "", cuenta: "", nota: "" };

function valorGanancia(fila: Ganancia, campo: string): unknown {
  if (campo === "fecha") return fila.fecha;
  if (campo === "persona") return fila.persona;
  if (campo === "cuenta") return fila.cuenta;
  if (campo === "monto") return fila.monto;
  if (campo === "nota") return fila.nota;
  return null;
}

function totalDe(lista: Ganancia[], campo: "persona" | "cuenta", valor: string): number {
  return lista.filter((fila) => fila[campo] === valor).reduce((suma, fila) => suma + fila.monto, 0);
}

export function Ganancias() {
  const [filas, setFilas] = useState<Ganancia[]>([]);
  const [form, setForm] = useState(vacio);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [persona, setPersona] = useState("");
  const [cuenta, setCuenta] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const { orden, alternar } = useOrden();

  useEffect(() => {
    obtenerGanancias()
      .then(setFilas)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer las ganancias."));
  }, []);

  function abrirNuevo() {
    setEditandoId(null);
    setForm({ ...vacio, fecha: hoy() });
    abrirCuadro(dialog.current);
  }

  function abrirEdicion(fila: Ganancia) {
    setEditandoId(fila.id);
    setForm({
      fecha: fila.fecha,
      persona: fila.persona,
      monto: String(fila.monto),
      cuenta: fila.cuenta,
      nota: fila.nota,
    });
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
      persona: form.persona,
      monto: form.monto,
      cuenta: form.cuenta,
      nota: form.nota,
    };
    try {
      const res = editandoId ? await actualizarGanancia(editandoId, payload) : await crearGanancia(payload);
      setFilas(res);
      cerrarModal();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar la ganancia.");
    } finally {
      setGuardando(false);
    }
  }

  const visibles = useMemo(() => {
    return filas.filter((fila) => {
      if (persona && fila.persona !== persona) return false;
      if (cuenta && fila.cuenta !== cuenta) return false;
      return true;
    });
  }, [filas, persona, cuenta]);
  const ordenadas = useMemo(() => ordenarFilas(visibles, orden, valorGanancia), [visibles, orden]);
  const hayFiltros = Boolean(persona || cuenta);

  function limpiarFiltros() {
    setPersona("");
    setCuenta("");
  }

  const total = useMemo(() => visibles.reduce((suma, fila) => suma + fila.monto, 0), [visibles]);
  const deCecilia = useMemo(() => totalDe(visibles, "persona", "Cecilia"), [visibles]);
  const deRicardo = useMemo(() => totalDe(visibles, "persona", "Ricardo"), [visibles]);
  const deLeandro = useMemo(() => totalDe(visibles, "persona", "Leandro"), [visibles]);
  const deAlpodox = useMemo(() => totalDe(visibles, "cuenta", CAJAS_PAGADORAS[0]), [visibles]);
  const deAlp = useMemo(() => totalDe(visibles, "cuenta", CAJAS_PAGADORAS[1]), [visibles]);
  const deTienda = useMemo(() => totalDe(visibles, "cuenta", CAJAS_PAGADORAS[2]), [visibles]);

  return (
    <section className="pantalla lista-gastos lista-ganancias">
      <header className="encabezado">
        <div className="titulo-accion">
          <div>
            <h1>Ganancias</h1>
            <p className="solo-escritorio">
              Cada fila es un retiro de Cecilia, Ricardo o Leandro. La cuenta dice de dónde salió la plata.
            </p>
          </div>
          <button type="button" className="boton solo-celular" onClick={abrirNuevo}>+ Ganancia</button>
        </div>
        <div className="resumen">
          <article>
            <EtiquetaKpi nombre="Total repartido" ayuda={ayudaKpi.totalRepartido} />
            <strong>{moneda(total)}</strong>
          </article>
          <article>
            <EtiquetaKpi nombre="Cecilia" ayuda={ayudaKpi.gananciaPersona("Cecilia")} />
            <strong>{moneda(deCecilia)}</strong>
          </article>
          <article>
            <EtiquetaKpi nombre="Ricardo" ayuda={ayudaKpi.gananciaPersona("Ricardo")} />
            <strong>{moneda(deRicardo)}</strong>
          </article>
          <article>
            <EtiquetaKpi nombre="Leandro" ayuda={ayudaKpi.gananciaPersona("Leandro")} />
            <strong>{moneda(deLeandro)}</strong>
          </article>
          <article className="solo-escritorio">
            <EtiquetaKpi nombre="Alpodox" ayuda={ayudaKpi.gananciaCuenta("Alpodox")} />
            <strong>{moneda(deAlpodox)}</strong>
          </article>
          <article className="solo-escritorio">
            <EtiquetaKpi nombre="ALP" ayuda={ayudaKpi.gananciaCuenta("ALP")} />
            <strong>{moneda(deAlp)}</strong>
          </article>
          <article className="solo-escritorio">
            <EtiquetaKpi nombre="Tienda Nube" ayuda={ayudaKpi.gananciaCuenta("Tienda Nube")} />
            <strong>{moneda(deTienda)}</strong>
          </article>
        </div>
      </header>

      <form className="filtros filtros-ganancias" onSubmit={(evento) => evento.preventDefault()}>
        <label>
          Persona
          <select value={persona} onChange={(evento) => setPersona(evento.target.value)}>
            <option value="">Todas</option>
            {SOCIOS_GANANCIA.map((nombre) => (
              <option key={nombre} value={nombre}>{nombre}</option>
            ))}
          </select>
        </label>
        <label>
          Cuenta
          <select value={cuenta} onChange={(evento) => setCuenta(evento.target.value)}>
            <option value="">Todas</option>
            {CAJAS_PAGADORAS.map((caja) => (
              <option key={caja} value={caja}>{caja}</option>
            ))}
          </select>
        </label>
        <button type="button" className="secundario" onClick={limpiarFiltros} disabled={!hayFiltros}>
          Limpiar filtros
        </button>
      </form>

      <div className="barra-nota">
        <div>
          <h2>Retiros</h2>
          <p className="nota nota-fija">Se anotan y se editan. No se borran: si hay un error, se corrige la misma fila.</p>
        </div>
        <button type="button" className="boton solo-escritorio" onClick={abrirNuevo}>+ Ganancia</button>
      </div>

      {error && <p className="error">{error}</p>}

      {filas.length === 0 ? (
        <p className="vacio">Todavía no hay ganancias cargadas.</p>
      ) : visibles.length === 0 ? (
        <p className="vacio">
          Ningún retiro coincide con los filtros.{" "}
          <button type="button" className="texto" onClick={limpiarFiltros}>
            Limpiar filtros
          </button>
        </p>
      ) : (
        <>
        <div className="tabla-wrap tabla-ganancias solo-escritorio">
          <table>
            <thead>
              <tr>
                <CabeceraOrden campo="fecha" orden={orden} onOrden={alternar}>Fecha</CabeceraOrden>
                <CabeceraOrden campo="persona" orden={orden} onOrden={alternar}>Persona</CabeceraOrden>
                <CabeceraOrden campo="cuenta" orden={orden} onOrden={alternar}>Cuenta</CabeceraOrden>
                <CabeceraOrden campo="monto" orden={orden} onOrden={alternar}>Monto</CabeceraOrden>
                <CabeceraOrden campo="nota" orden={orden} onOrden={alternar}>Nota</CabeceraOrden>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {ordenadas.map((fila) => (
                <tr key={fila.id}>
                  <td>{dia(fila.fecha)}</td>
                  <td>{fila.persona}</td>
                  <td>{fila.cuenta}</td>
                  <td>{moneda(fila.monto)}</td>
                  <td>{fila.nota}</td>
                  <td>
                    <span className="acciones-fila">
                      <button
                        type="button"
                        className="texto icono"
                        aria-label="Editar"
                        onClick={() => abrirEdicion(fila)}
                      >
                        <IconoEditar />
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="tarjetas-registros">
          {ordenadas.map((fila) => (
            <article key={fila.id} className="tarjeta-registro con-titulo">
              <div className="tarjeta-titulo">
                <span>Persona</span>
                <strong>{fila.persona}</strong>
              </div>
              <div className="tarjeta-columnas">
                <Campos
                  filas={[
                    { etiqueta: "Fecha", valor: dia(fila.fecha), clase: "fecha-celeste" },
                    { etiqueta: "Cuenta", valor: fila.cuenta },
                    { etiqueta: "Nota", valor: fila.nota || "—" },
                  ]}
                />
                <Campos
                  filas={[
                    { etiqueta: "Monto", valor: moneda(fila.monto), clase: "pastilla-positiva" },
                  ]}
                />
              </div>
              <div className="acciones-tarjeta">
                <span className="acciones-fila">
                  <button
                    type="button"
                    className="texto icono"
                    aria-label="Editar"
                    onClick={() => abrirEdicion(fila)}
                  >
                    <IconoEditar />
                  </button>
                </span>
              </div>
            </article>
          ))}
        </div>
        </>
      )}

      <dialog ref={dialog} className="modal" tabIndex={-1} onClick={(evento) => { if (evento.target === dialog.current) cerrarModal(); }}>
        <form className="formulario modal-contenido" onSubmit={enviar}>
          <header className="modal-cabeza">
            <h3>{editandoId ? "Editar ganancia" : "Nueva ganancia"}</h3>
          </header>
          <div className="grilla">
            <label>
              Fecha
              <input type="date" value={form.fecha} onChange={(evento) => setForm({ ...form, fecha: evento.target.value })} required />
            </label>
            <label>
              Persona
              <select value={form.persona} onChange={(evento) => setForm({ ...form, persona: evento.target.value })} required>
                <option value="">Elegí la persona</option>
                {SOCIOS_GANANCIA.map((nombre) => (
                  <option key={nombre} value={nombre}>{nombre}</option>
                ))}
              </select>
            </label>
            <label>
              Monto
              <CampoMonto value={form.monto} onChange={(monto) => setForm({ ...form, monto })} required />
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
              {guardando ? "Guardando…" : editandoId ? "Guardar cambios" : "Agregar ganancia"}
            </button>
            <button type="button" className="secundario" onClick={cerrarModal}>Cerrar</button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
