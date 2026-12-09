import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { cantidad, crearProveedor, listarProveedores, moneda, type ProveedorResumen } from "../api";

export function Proveedores() {
  const [lista, setLista] = useState<ProveedorResumen[]>([]);
  const [error, setError] = useState("");
  const [mostrarAlta, setMostrarAlta] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [guardando, setGuardando] = useState(false);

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

  async function enviarAlta(evento: FormEvent) {
    evento.preventDefault();
    setError("");
    setGuardando(true);
    try {
      await crearProveedor(nuevoNombre);
      setNuevoNombre("");
      setMostrarAlta(false);
      recargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo dar de alta el proveedor.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Proveedores</h1>
          <p>Cada proveedor tiene su propia grilla de compras. El total invertido es la suma del costo total de paquetes.</p>
        </div>
        <div className="acciones">
          {!mostrarAlta ? (
            <button type="button" className="secundario" onClick={() => setMostrarAlta(true)}>
              Agregar nuevo proveedor
            </button>
          ) : (
            <form className="formulario alta-proveedor-pagina" onSubmit={enviarAlta}>
              <label>
                Nombre del proveedor
                <input value={nuevoNombre} onChange={(evento) => setNuevoNombre(evento.target.value)} required autoFocus />
              </label>
              <button type="submit" className="boton" disabled={guardando}>
                {guardando ? "Guardando…" : "Guardar proveedor"}
              </button>
              <button
                type="button"
                className="secundario"
                onClick={() => {
                  setMostrarAlta(false);
                  setNuevoNombre("");
                }}
              >
                Cancelar
              </button>
            </form>
          )}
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

      <div className="tabla-wrap">
        <table>
          <thead>
            <tr>
              <th>Proveedor</th>
              <th>Compras</th>
              <th>Total invertido</th>
            </tr>
          </thead>
          <tbody>
            {lista.length === 0 && (
              <tr>
                <td colSpan={3}>No hay proveedores cargados.</td>
              </tr>
            )}
            {lista.map((item) => (
              <tr key={item.id}>
                <td>
                  <a href={`/proveedor/${encodeURIComponent(item.nombre)}`}>{item.nombre}</a>
                </td>
                <td>{cantidad(item.cantidadCompras)}</td>
                <td>{moneda(item.totalInvertido)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}