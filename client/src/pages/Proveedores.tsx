import { useCallback, useEffect, useMemo, useState } from "react";
import { cantidad, listarProveedores, moneda, type ProveedorResumen } from "../api";

export function Proveedores() {
  const [lista, setLista] = useState<ProveedorResumen[]>([]);
  const [error, setError] = useState("");

  const recargar = useCallback(() => {
    listarProveedores()
      .then(setLista)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo cargar."));
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  const totales = useMemo(() => {
    return lista.reduce(
      (acum, item) => ({
        compras: acum.compras + item.cantidadCompras,
        invertido: acum.invertido + item.totalInvertido,
      }),
      { compras: 0, invertido: 0 },
    );
  }, [lista]);

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Proveedores</h1>
          <p>Cada proveedor tiene su propia grilla de compras. Compras es la cantidad de fechas. El total invertido suma la mercadería, resta el descuento del día y suma el envío. El alta y el ocultar están en Parametrías.</p>
        </div>
      </header>

      {error && <p className="error">{error}</p>}

      <div className="resumen resumen-chico">
        <article>
          <span>Compras registradas</span>
          <strong>{cantidad(totales.compras)}</strong>
        </article>
        <article>
          <span>Total invertido</span>
          <strong>{moneda(totales.invertido)}</strong>
        </article>
      </div>

      <div className="cuerpo">
        {lista.length === 0 && <p className="vacio">No hay proveedores cargados.</p>}
        <div className="tarjetas-fechas">
          {lista.map((item) => (
            <a key={item.id} className="tarjeta-fecha" href={`/proveedor/${encodeURIComponent(item.nombre)}`}>
              <span className="tarjeta-cabeza">
                <span>{item.nombre}</span>
              </span>
              <strong>{moneda(item.totalInvertido)}</strong>
              <span>{cantidad(item.cantidadCompras)} compras</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
