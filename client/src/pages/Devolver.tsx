import { useEffect, useMemo, useState } from "react";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { PanelDevoluciones } from "../components/PanelDevoluciones";
import { OrdenMovil } from "../components/OrdenMovil";
import { ordenarFilas } from "../ordenar";
import { useOrden } from "../useOrden";
import {
  generaDeuda,
  listarTodasDevoluciones,
  moneda,
  obtenerGastos,
  pendienteDevolver,
  yaPagado,
  type DevolucionConsulta,
  type Gasto,
} from "../api";

function dia(fecha: string): string {
  const [anio, mes, diaMes] = fecha.split("-");
  if (!anio || !mes || !diaMes) return fecha;
  return `${diaMes}/${mes}/${anio}`;
}

type Vista = "pendiente" | "historial";

function personaDeUrl(): string | null {
  const nombre = new URLSearchParams(window.location.search).get("persona")?.trim();
  return nombre || null;
}

function urlDePersona(nombre: string | null): string {
  if (!nombre) return "/devolver";
  return `/devolver?persona=${encodeURIComponent(nombre)}`;
}

const CAMPOS_HISTORIAL = [
  { id: "fecha", etiqueta: "Fecha" },
  { id: "gasto", etiqueta: "Gasto" },
  { id: "cuenta", etiqueta: "Cuenta" },
  { id: "monto", etiqueta: "Monto" },
  { id: "nota", etiqueta: "Nota" },
];

function valorHistorial(fila: DevolucionConsulta, campo: string): unknown {
  if (campo === "fecha") return fila.fecha;
  if (campo === "gasto") return fila.descripcion;
  if (campo === "cuenta") return fila.cuenta;
  if (campo === "monto") return fila.monto;
  if (campo === "nota") return fila.nota;
  return null;
}

function textoCuenta(cuenta: string | null): string {
  return cuenta?.trim() || "Falta cuenta";
}

export function Devolver() {
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [historial, setHistorial] = useState<DevolucionConsulta[]>([]);
  const [vista, setVista] = useState<Vista>("pendiente");
  const [persona, setPersona] = useState<string | null>(personaDeUrl);
  const [abiertoId, setAbiertoId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const { orden, setOrden, alternar } = useOrden();

  function cargar() {
    return Promise.all([obtenerGastos(), listarTodasDevoluciones()])
      .then(([res, devoluciones]) => {
        setGastos(res.gastos);
        setHistorial(devoluciones);
      })
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer los gastos."));
  }

  useEffect(() => {
    void cargar();
  }, []);

  useEffect(() => {
    const alVolver = () => {
      setPersona(personaDeUrl());
      setVista("pendiente");
      setAbiertoId(null);
    };
    window.addEventListener("popstate", alVolver);
    return () => window.removeEventListener("popstate", alVolver);
  }, []);

  const personas = useMemo(() => {
    const mapa = new Map<string, { falta: number; pagado: number; cantidad: number }>();
    for (const gasto of gastos) {
      if (!generaDeuda(gasto)) continue;
      const actual = mapa.get(gasto.pagadoPor) ?? { falta: 0, pagado: 0, cantidad: 0 };
      actual.falta += pendienteDevolver(gasto);
      actual.pagado += Number(gasto.devuelto);
      actual.cantidad += 1;
      mapa.set(gasto.pagadoPor, actual);
    }
    return [...mapa.entries()]
      .map(([nombre, datos]) => ({ nombre, falta: datos.falta, pagado: datos.pagado, cantidad: datos.cantidad }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [gastos]);

  const deLaPersona = useMemo(() => {
    if (!persona) return [];
    return gastos
      .filter((gasto) => gasto.pagadoPor === persona && generaDeuda(gasto))
      .sort((a, b) => Number(yaPagado(a)) - Number(yaPagado(b)));
  }, [gastos, persona]);

  const historialDeLaPersona = useMemo(() => {
    if (!persona) return [];
    return historial.filter((fila) => fila.pagadoPor === persona);
  }, [historial, persona]);
  const historialOrdenado = useMemo(
    () => ordenarFilas(historialDeLaPersona, orden, valorHistorial),
    [historialDeLaPersona, orden],
  );

  function abrirGasto(gastoId: string) {
    setVista("pendiente");
    setAbiertoId(gastoId);
  }

  function alternarGasto(gastoId: string) {
    setAbiertoId((actual) => (actual === gastoId ? null : gastoId));
  }

  function abrirPersona(nombre: string) {
    const url = urlDePersona(nombre);
    if (`${window.location.pathname}${window.location.search}` !== url) {
      window.history.pushState(null, "", url);
    }
    setPersona(nombre);
    setVista("pendiente");
    setAbiertoId(null);
  }

  function volverAPersonas() {
    if (personaDeUrl()) {
      window.history.back();
      return;
    }
    setPersona(null);
    setVista("pendiente");
    setAbiertoId(null);
  }

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>{persona ? `Devoluciones ${persona}` : "Devoluciones"}</h1>
          <p>
            {persona && vista === "historial"
              ? `Devoluciones anotadas de ${persona}, de la más reciente a la más vieja.`
              : persona
                ? `Lo que ${persona} adelantó. Lo ya cubierto queda como ya pagado.`
                : "Lo que una persona adelantó y todavía no se le devolvió. Lo ya cubierto queda como ya pagado."}
          </p>
        </div>
      </header>
      {error && <p className="error">{error}</p>}
      <div className="cuerpo">
        {persona ? (
          <>
            <button type="button" className="texto volver-personas" onClick={volverAPersonas}>Volver a las personas</button>
            <div className="vistas-seccion">
              <button type="button" className={vista === "pendiente" ? "activo" : undefined} onClick={() => setVista("pendiente")}>
                Pendiente
              </button>
              <button type="button" className={vista === "historial" ? "activo" : undefined} onClick={() => setVista("historial")}>
                Historial
              </button>
            </div>
            {vista === "historial" ? (
              historialDeLaPersona.length === 0 ? (
                <p className="vacio">Todavía no hay devoluciones anotadas de {persona}.</p>
              ) : (
                <>
                  <div className="tabla-wrap acotada solo-escritorio">
                    <table>
                      <thead>
                        <tr>
                          <CabeceraOrden campo="fecha" orden={orden} onOrden={alternar}>Fecha</CabeceraOrden>
                          <CabeceraOrden campo="gasto" orden={orden} onOrden={alternar}>Gasto</CabeceraOrden>
                          <CabeceraOrden campo="cuenta" orden={orden} onOrden={alternar}>Cuenta</CabeceraOrden>
                          <CabeceraOrden campo="monto" orden={orden} onOrden={alternar}>Monto</CabeceraOrden>
                          <CabeceraOrden campo="nota" orden={orden} onOrden={alternar}>Nota</CabeceraOrden>
                        </tr>
                      </thead>
                      <tbody>
                        {historialOrdenado.map((fila) => (
                          <tr key={fila.id} className="fila-click" onClick={() => abrirGasto(fila.gastoId)}>
                            <td>{dia(fila.fecha)}</td>
                            <td>{fila.descripcion}</td>
                            <td>{textoCuenta(fila.cuenta)}</td>
                            <td>{moneda(fila.monto)}</td>
                            <td>{fila.nota}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <OrdenMovil campos={CAMPOS_HISTORIAL} orden={orden} onCambiar={setOrden} />
                  <div className="tarjetas-registros">
                    {historialOrdenado.map((fila) => (
                      <article key={fila.id} className="tarjeta-registro con-titulo tarjeta-click" onClick={() => abrirGasto(fila.gastoId)}>
                        <div className="tarjeta-titulo">
                          <span>Gasto</span>
                          <strong>{fila.descripcion}</strong>
                        </div>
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
                      </article>
                    ))}
                  </div>
                </>
              )
            ) : deLaPersona.length === 0 ? (
              <p className="vacio">No hay gastos de {persona} para devolver.</p>
            ) : (
              <div className="tarjetas-devoluciones">
                {deLaPersona.map((gasto) => {
                  const pagado = yaPagado(gasto);
                  const abierto = abiertoId === gasto.id;
                  return (
                    <article key={gasto.id} className={`${pagado ? "tarjeta-fecha pagada" : "tarjeta-fecha"} gasto-desplegable${abierto ? " abierto" : ""}`}>
                      <button
                        type="button"
                        className="gasto-desplegable-cabeza"
                        aria-expanded={abierto}
                        onClick={() => alternarGasto(gasto.id)}
                      >
                        <span className="tarjeta-cabeza">
                          <strong className="tarjeta-titulo-devolucion">{gasto.descripcion}</strong>
                          <span className="tarjeta-monto">
                            <span>{pagado ? "Ya pagado" : "Falta devolver"}</span>
                            <strong>{moneda(pagado ? gasto.devuelto : pendienteDevolver(gasto))}</strong>
                          </span>
                        </span>
                        <span className="fecha-celeste">{dia(gasto.fecha)}</span>
                      </button>
                      {abierto && (
                        <PanelDevoluciones
                          gasto={gasto}
                          camposAlPedir
                          onActualizar={(resumen) => {
                            setGastos(resumen.gastos);
                            setHistorial(resumen.devoluciones);
                          }}
                        />
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        ) : personas.length === 0 ? (
          <p className="vacio">No hay gastos de una persona para devolver.</p>
        ) : (
          <div className="tarjetas-devoluciones">
            {personas.map((item) => {
              const pagado = item.falta <= 0.009;
              return (
                <button key={item.nombre} type="button" className={pagado ? "tarjeta-fecha pagada" : "tarjeta-fecha"} onClick={() => abrirPersona(item.nombre)}>
                  <span className="tarjeta-cabeza">
                    <strong className="tarjeta-titulo-devolucion">{item.nombre}</strong>
                    <span className="tarjeta-monto">
                      <span>{pagado ? "Ya pagado" : "Falta devolver"}</span>
                      <strong>{moneda(pagado ? item.pagado : item.falta)}</strong>
                    </span>
                  </span>
                  <span>{item.cantidad === 1 ? "1 gasto" : `${item.cantidad} gastos`}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
