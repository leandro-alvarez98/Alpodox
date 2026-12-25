import { useEffect, useMemo, useState } from "react";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { ModalDevoluciones } from "../components/ModalDevoluciones";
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

const CAMPOS_HISTORIAL = [
  { id: "fecha", etiqueta: "Fecha" },
  { id: "gasto", etiqueta: "Gasto" },
  { id: "monto", etiqueta: "Monto" },
  { id: "nota", etiqueta: "Nota" },
];

function valorHistorial(fila: DevolucionConsulta, campo: string): unknown {
  if (campo === "fecha") return fila.fecha;
  if (campo === "gasto") return fila.descripcion;
  if (campo === "monto") return fila.monto;
  if (campo === "nota") return fila.nota;
  return null;
}

export function Devolver() {
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [historial, setHistorial] = useState<DevolucionConsulta[]>([]);
  const [vista, setVista] = useState<Vista>("pendiente");
  const [persona, setPersona] = useState<string | null>(null);
  const [abierto, setAbierto] = useState<Gasto | null>(null);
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

  const personas = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const gasto of gastos) {
      if (!generaDeuda(gasto)) continue;
      mapa.set(gasto.pagadoPor, (mapa.get(gasto.pagadoPor) ?? 0) + pendienteDevolver(gasto));
    }
    return [...mapa.entries()]
      .map(([nombre, falta]) => ({ nombre, falta }))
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

  const gastoAbierto = abierto ? gastos.find((gasto) => gasto.id === abierto.id) ?? abierto : null;

  function abrirGasto(gastoId: string) {
    const gasto = gastos.find((item) => item.id === gastoId);
    if (gasto) setAbierto(gasto);
  }

  function volverAPersonas() {
    setPersona(null);
    setVista("pendiente");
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
            <button type="button" className="texto" onClick={volverAPersonas}>Volver a las personas</button>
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
                          <CabeceraOrden campo="monto" orden={orden} onOrden={alternar}>Monto</CabeceraOrden>
                          <CabeceraOrden campo="nota" orden={orden} onOrden={alternar}>Nota</CabeceraOrden>
                        </tr>
                      </thead>
                      <tbody>
                        {historialOrdenado.map((fila) => (
                          <tr key={fila.id} className="fila-click" onClick={() => abrirGasto(fila.gastoId)}>
                            <td>{dia(fila.fecha)}</td>
                            <td>{fila.descripcion}</td>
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
              <div className="tarjetas-fechas">
                {deLaPersona.map((gasto) => {
                  const pagado = yaPagado(gasto);
                  return (
                    <button key={gasto.id} type="button" className={pagado ? "tarjeta-fecha pagada" : "tarjeta-fecha"} onClick={() => setAbierto(gasto)}>
                      <span className="tarjeta-cabeza">
                        <span>{dia(gasto.fecha)}</span>
                        <strong>{pagado ? "Ya pagado" : moneda(pendienteDevolver(gasto))}</strong>
                      </span>
                      <span>{gasto.descripcion}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        ) : personas.length === 0 ? (
          <p className="vacio">No hay gastos de una persona para devolver.</p>
        ) : (
          <div className="tarjetas-fechas">
            {personas.map((item) => {
              const pagado = item.falta <= 0.009;
              return (
                <button key={item.nombre} type="button" className={pagado ? "tarjeta-fecha pagada" : "tarjeta-fecha"} onClick={() => setPersona(item.nombre)}>
                  <span className="tarjeta-cabeza">
                    <span>{item.nombre}</span>
                    <strong>{pagado ? "Ya pagado" : moneda(item.falta)}</strong>
                  </span>
                  <span>{pagado ? "Nada pendiente" : "Falta devolver"}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      {gastoAbierto && (
        <ModalDevoluciones
          gasto={gastoAbierto}
          onCerrar={() => setAbierto(null)}
          onActualizar={(resumen) => {
            setGastos(resumen.gastos);
            void listarTodasDevoluciones()
              .then(setHistorial)
              .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer las devoluciones."));
          }}
        />
      )}
    </section>
  );
}
