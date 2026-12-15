import { useEffect, useMemo, useState } from "react";
import { ModalDevoluciones } from "../components/ModalDevoluciones";
import { moneda, obtenerGastos, pendienteDevolver, type Gasto } from "../api";

function dia(fecha: string): string {
  const [anio, mes, diaMes] = fecha.split("-");
  if (!anio || !mes || !diaMes) return fecha;
  return `${diaMes}/${mes}/${anio}`;
}

export function Devolver() {
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [persona, setPersona] = useState<string | null>(null);
  const [abierto, setAbierto] = useState<Gasto | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    obtenerGastos()
      .then((res) => setGastos(res.gastos))
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer los gastos."));
  }, []);

  const personas = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const gasto of gastos) {
      const falta = pendienteDevolver(gasto);
      if (falta <= 0.009) continue;
      mapa.set(gasto.pagadoPor, (mapa.get(gasto.pagadoPor) ?? 0) + falta);
    }
    return [...mapa.entries()]
      .map(([nombre, falta]) => ({ nombre, falta }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [gastos]);

  const deLaPersona = useMemo(() => {
    if (!persona) return [];
    return gastos.filter((gasto) => gasto.pagadoPor === persona && pendienteDevolver(gasto) > 0.009);
  }, [gastos, persona]);

  const gastoAbierto = abierto ? gastos.find((gasto) => gasto.id === abierto.id) ?? abierto : null;

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>A devolver</h1>
          <p>Lo que una persona adelantó y todavía no se le devolvió.</p>
        </div>
      </header>
      {error && <p className="error">{error}</p>}
      <div className="cuerpo">
        {persona ? (
          <>
            <button type="button" className="texto" onClick={() => setPersona(null)}>Volver a las personas</button>
            <h2>{persona}</h2>
            {deLaPersona.length === 0 ? (
              <p className="vacio">No queda saldo de {persona}.</p>
            ) : (
              <div className="tarjetas-fechas">
                {deLaPersona.map((gasto) => (
                  <button key={gasto.id} type="button" className="tarjeta-fecha" onClick={() => setAbierto(gasto)}>
                    <span className="tarjeta-cabeza">
                      <span>{dia(gasto.fecha)}</span>
                      <strong>{moneda(pendienteDevolver(gasto))}</strong>
                    </span>
                    <span>{gasto.descripcion}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        ) : personas.length === 0 ? (
          <p className="vacio">No hay plata pendiente de devolver.</p>
        ) : (
          <div className="tarjetas-fechas">
            {personas.map((item) => (
              <button key={item.nombre} type="button" className="tarjeta-fecha" onClick={() => setPersona(item.nombre)}>
                <span className="tarjeta-cabeza">
                  <span>{item.nombre}</span>
                  <strong>{moneda(item.falta)}</strong>
                </span>
                <span>Falta devolver</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {gastoAbierto && (
        <ModalDevoluciones
          gasto={gastoAbierto}
          onCerrar={() => setAbierto(null)}
          onActualizar={(resumen) => setGastos(resumen.gastos)}
        />
      )}
    </section>
  );
}
