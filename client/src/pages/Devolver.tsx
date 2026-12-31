import { useEffect, useMemo, useState } from "react";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { PanelDevoluciones } from "../components/PanelDevoluciones";
import { ordenarFilas } from "../ordenar";
import { useOrden } from "../useOrden";
import {
  generaDeuda,
  listarTodasDevoluciones,
  moneda,
  obtenerGastos,
  pendienteDevolver,
  SOCIOS_GANANCIA,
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

type PersonaDevolucion = {
  nombre: string;
  falta: number;
  pagado: number;
  cantidad: number;
};

function personaDeUrl(): string | null {
  const nombre = new URLSearchParams(window.location.search).get("persona")?.trim();
  return nombre || null;
}

function urlDePersona(nombre: string): string {
  return `/devolver?persona=${encodeURIComponent(nombre)}`;
}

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

function resumenPersonas(gastos: Gasto[]): PersonaDevolucion[] {
  const mapa = new Map<string, { falta: number; pagado: number; cantidad: number }>();
  for (const nombre of SOCIOS_GANANCIA) {
    mapa.set(nombre, { falta: 0, pagado: 0, cantidad: 0 });
  }
  for (const gasto of gastos) {
    if (!generaDeuda(gasto)) continue;
    const actual = mapa.get(gasto.pagadoPor) ?? { falta: 0, pagado: 0, cantidad: 0 };
    actual.falta += pendienteDevolver(gasto);
    actual.pagado += Number(gasto.devuelto);
    actual.cantidad += 1;
    mapa.set(gasto.pagadoPor, actual);
  }
  const socios = SOCIOS_GANANCIA.map((nombre) => ({ nombre, ...mapa.get(nombre)! }));
  const otras = [...mapa.entries()]
    .filter(([nombre]) => !SOCIOS_GANANCIA.includes(nombre as typeof SOCIOS_GANANCIA[number]))
    .map(([nombre, datos]) => ({ nombre, ...datos }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return [...socios, ...otras];
}

function personaInicial(personas: PersonaDevolucion[], pedida: string | null): string {
  if (pedida && personas.some((item) => item.nombre === pedida)) return pedida;
  return personas.find((item) => item.falta > 0.009)?.nombre ?? personas[0]?.nombre ?? SOCIOS_GANANCIA[0];
}

export function Devolver() {
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [historial, setHistorial] = useState<DevolucionConsulta[]>([]);
  const [vista, setVista] = useState<Vista>("pendiente");
  const [persona, setPersona] = useState<string | null>(personaDeUrl);
  const [abiertoId, setAbiertoId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [listo, setListo] = useState(false);
  const { orden, alternar } = useOrden();

  function cargar() {
    return Promise.all([obtenerGastos(), listarTodasDevoluciones()])
      .then(([res, devoluciones]) => {
        setGastos(res.gastos);
        setHistorial(devoluciones);
        setListo(true);
      })
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer los gastos."));
  }

  useEffect(() => {
    void cargar();
  }, []);

  const personas = useMemo(() => resumenPersonas(gastos), [gastos]);

  useEffect(() => {
    if (!listo) return;
    const elegida = personaInicial(personas, personaDeUrl() ?? persona);
    if (persona !== elegida) setPersona(elegida);
    const url = urlDePersona(elegida);
    if (`${window.location.pathname}${window.location.search}` !== url) {
      window.history.replaceState(null, "", url);
    }
  }, [listo, personas, persona]);

  useEffect(() => {
    const alVolver = () => {
      setPersona(personaDeUrl());
      setVista("pendiente");
      setAbiertoId(null);
    };
    window.addEventListener("popstate", alVolver);
    return () => window.removeEventListener("popstate", alVolver);
  }, []);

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

  function elegirPersona(nombre: string) {
    const url = urlDePersona(nombre);
    if (`${window.location.pathname}${window.location.search}` !== url) {
      window.history.replaceState(null, "", url);
    }
    setPersona(nombre);
    setVista("pendiente");
    setAbiertoId(null);
  }

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Devoluciones</h1>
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
        <div className="botones-persona" role="tablist">
          {personas.map((item) => {
            const activa = persona === item.nombre;
            const pagado = item.falta <= 0.009;
            return (
              <button
                key={item.nombre}
                type="button"
                role="tab"
                aria-selected={activa}
                className={activa ? "activo" : undefined}
                onClick={() => elegirPersona(item.nombre)}
              >
                <span>{item.nombre}</span>
                <strong className={pagado ? "pagado" : undefined}>
                  {pagado ? "Ya pagado" : moneda(item.falta)}
                </strong>
              </button>
            );
          })}
        </div>
        {persona && (
          <>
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
                          <strong className="tarjeta-titulo-devolucion">{gasto.descripcion.replaceAll(",", ",\u200b")}</strong>
                          <span className="tarjeta-montos">
                            <span className="tarjeta-monto">
                              <span>Total devuelto</span>
                              <strong className="monto-devuelto">{moneda(gasto.devuelto)}</strong>
                            </span>
                            <span className="tarjeta-monto">
                              {pagado ? (
                                <strong>Ya pagado</strong>
                              ) : (
                                <>
                                  <span>Falta devolver</span>
                                  <strong>{moneda(pendienteDevolver(gasto))}</strong>
                                </>
                              )}
                            </span>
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
        )}
      </div>
    </section>
  );
}
