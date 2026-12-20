import { useEffect, useState } from "react";
import { obtenerTiendanube, type LecturaTiendanube } from "../api";

export function Tiendanube() {
  const [datos, setDatos] = useState<LecturaTiendanube | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    obtenerTiendanube()
      .then(setDatos)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "No se pudo leer la tienda."))
      .finally(() => setCargando(false));
  }, []);

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Tienda Nube</h1>
          <p>Para confirmar que Alpodox ya puede leer la tienda. El stock y los pedidos se cargan después.</p>
        </div>
      </header>
      <div className="cuerpo">
        {cargando && <p>Leyendo la tienda…</p>}
        {error && <p className="error">{error}</p>}
        {datos && !datos.conectada && (
          <p>Todavía no hay una tienda conectada. Autorizá la app Alpodox desde el administrador de Tienda Nube.</p>
        )}
        {datos?.conectada && (
          <>
            <p>
              Tienda conectada: <strong>{datos.tienda ?? "sin nombre"}</strong>
              {datos.storeId ? ` (${datos.storeId})` : ""}.
            </p>
            {datos.productos.length === 0 ? (
              <p>La tienda no tiene productos cargados.</p>
            ) : (
              <ul>
                {datos.productos.map((producto) => (
                  <li key={producto.id}>{producto.nombre}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}
