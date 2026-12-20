import { useEffect, useState } from "react";
import {
  obtenerMercadolibre,
  obtenerPublicacionesMl,
  type CuentaMl,
  type LecturaMercadolibre,
  type LecturaPublicacionesMl,
} from "../api";

const CUENTAS: CuentaMl[] = ["Alpodox", "ALP"];

export function Mercadolibre() {
  const [datos, setDatos] = useState<LecturaMercadolibre | null>(null);
  const [cuenta, setCuenta] = useState<CuentaMl>("Alpodox");
  const [publicaciones, setPublicaciones] = useState<LecturaPublicacionesMl | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [leyendo, setLeyendo] = useState(false);

  useEffect(() => {
    obtenerMercadolibre()
      .then(setDatos)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "No se pudo leer Mercado Libre."))
      .finally(() => setCargando(false));
  }, []);

  useEffect(() => {
    const estado = datos?.cuentas.find((fila) => fila.cuenta === cuenta);
    if (!estado?.conectada) {
      setPublicaciones(null);
      return;
    }
    setLeyendo(true);
    setError("");
    obtenerPublicacionesMl(cuenta)
      .then(setPublicaciones)
      .catch((err: unknown) => {
        setPublicaciones(null);
        setError(err instanceof Error ? err.message : "No se pudieron leer las publicaciones.");
      })
      .finally(() => setLeyendo(false));
  }, [cuenta, datos]);

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Mercado Libre</h1>
          <p>
            Para confirmar que Alpodox ya puede leer las cuentas Alpodox y ALP. El stock de cada aviso se lee en Stock.
            Para el resultado de las ventas hacen falta, en solo lectura, Ventas y envíos, Facturación y Publicidad.
            El permiso nuevo no entra en una conexión vieja: después de sumarlo en la aplicación, hay que reconectar cada cuenta.
          </p>
        </div>
      </header>
      <div className="cuerpo">
        {cargando && <p>Leyendo la conexión…</p>}
        {error && <p className="error">{error}</p>}
        {datos && !datos.operativa && <p>{datos.motivo}</p>}
        {datos && (
          <div className="cuentas-ml">
            {datos.cuentas.map((fila) => (
              <article key={fila.cuenta} className="tarjeta-registro">
                <div className="tarjeta-cabeza">
                  <strong>{fila.cuenta}</strong>
                  {datos.operativa && (
                    <a href={`/api/mercadolibre/autorizar?cuenta=${encodeURIComponent(fila.cuenta)}`}>
                      {fila.conectada ? "Reconectar" : "Conectar"}
                    </a>
                  )}
                </div>
                {fila.conectada ? (
                  <p>
                    Conectada{fila.nickname ? ` como ${fila.nickname}` : ""}
                    {fila.userId ? ` (${fila.userId})` : ""}.
                    {fila.reconectar && fila.permisosFaltantes.length === 0 ? " El permiso venció: hay que reconectar." : ""}
                  </p>
                ) : (
                  <p>Todavía no está conectada. Entrá con el usuario administrador de esa cuenta.</p>
                )}
                {fila.permisosFaltantes.length > 0 && (
                  <p>
                    Falta lectura de {fila.permisosFaltantes.join(", ")}.
                    {fila.conectada
                      ? " Reconectá esta cuenta después de sumar esos permisos en la aplicación."
                      : " Sumalos en la aplicación y después conectá esta cuenta."}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
        {datos?.cuentas.some((fila) => fila.conectada) && (
          <>
            <div className="filtros-acciones">
              {CUENTAS.map((nombre) => (
                <button
                  key={nombre}
                  type="button"
                  aria-pressed={cuenta === nombre}
                  onClick={() => setCuenta(nombre)}
                >
                  {nombre}
                </button>
              ))}
            </div>
            {leyendo && <p>Leyendo publicaciones de {cuenta}…</p>}
            {publicaciones && publicaciones.publicaciones.length === 0 && (
              <p>La cuenta {cuenta} no tiene publicaciones.</p>
            )}
            {publicaciones && publicaciones.publicaciones.length > 0 && (
              <div className="tabla-wrap acotada">
                <table>
                  <thead>
                    <tr>
                      <th>Publicación</th>
                      <th>Número</th>
                      <th>Logística</th>
                      <th>Stock</th>
                      <th>En Alpodox</th>
                    </tr>
                  </thead>
                  <tbody>
                    {publicaciones.publicaciones.map((fila) => (
                      <tr key={fila.id}>
                        <td>
                          {fila.permalink ? <a href={fila.permalink} target="_blank" rel="noreferrer">{fila.titulo}</a> : fila.titulo}
                        </td>
                        <td>{fila.id}</td>
                        <td>{fila.full ? "Full" : fila.logistica}</td>
                        <td>{fila.full ? (fila.stockFull ?? fila.stock ?? "—") : (fila.stock ?? "—")}</td>
                        <td>
                          {fila.enAlpodox
                            ? `${fila.productoNombre ?? "Sí"}${fila.packAlpodox ? ` · pack ${fila.packAlpodox}` : ""}`
                            : "No está cargada"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
