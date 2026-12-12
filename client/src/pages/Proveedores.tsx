import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { cantidad, crearProveedor, eliminarProveedor, listarProveedores, moneda, type ProveedorResumen } from "../api";

export function Proveedores() {
  const [lista, setLista] = useState<ProveedorResumen[]>([]);
  const [error, setError] = useState("");
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [guardando, setGuardando] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const dialogBorrar = useRef<HTMLDialogElement>(null);
  const [aBorrar, setABorrar] = useState<ProveedorResumen | null>(null);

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

  function abrirAlta() {
    setNuevoNombre("");
    setError("");
    dialog.current?.showModal();
  }

  function cerrarAlta() {
    dialog.current?.close();
    setNuevoNombre("");
  }

  async function enviarAlta(evento: FormEvent) {
    evento.preventDefault();
    setError("");
    setGuardando(true);
    try {
      await crearProveedor(nuevoNombre);
      cerrarAlta();
      recargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo dar de alta el proveedor.");
    } finally {
      setGuardando(false);
    }
  }

  function pedirBorrar(item: ProveedorResumen) {
    setABorrar(item);
    setError("");
    dialogBorrar.current?.showModal();
  }

  function cerrarBorrar() {
    dialogBorrar.current?.close();
    setABorrar(null);
  }

  function confirmarBorrar() {
    if (!aBorrar) return;
    const id = aBorrar.id;
    cerrarBorrar();
    eliminarProveedor(id)
      .then(recargar)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo eliminar el proveedor."));
  }

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div className="titulo-accion">
          <div>
            <h1>Proveedores</h1>
            <p>Cada proveedor tiene su propia grilla de compras. Compras es la cantidad de fechas. El total invertido suma la mercadería, resta el descuento del día y suma el envío.</p>
          </div>
          <button type="button" className="boton" onClick={abrirAlta}>+ Proveedor</button>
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

      <div className="barra-grilla">
        <h2>Listado</h2>
      </div>

      <div className="tabla-wrap">
        <table>
          <thead>
            <tr>
              <th>Proveedor</th>
              <th>Compras</th>
              <th>Total invertido</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {lista.length === 0 && (
              <tr>
                <td colSpan={4}>No hay proveedores cargados.</td>
              </tr>
            )}
            {lista.map((item) => (
              <tr key={item.id}>
                <td>
                  <a href={`/proveedor/${encodeURIComponent(item.nombre)}`}>{item.nombre}</a>
                </td>
                <td>{cantidad(item.cantidadCompras)}</td>
                <td>{moneda(item.totalInvertido)}</td>
                <td>
                  <button type="button" className="texto tacho" aria-label="Eliminar" onClick={() => pedirBorrar(item)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M9 3h6l1 2h4v2H4V5h4l1-2zm1 6h2v9h-2V9zm4 0h2v9h-2V9zM7 9h2v9H7V9z" />
                    </svg>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dialog ref={dialog} className="modal" onClick={(evento) => { if (evento.target === dialog.current) cerrarAlta(); }}>
        <form className="formulario modal-contenido" onSubmit={enviarAlta}>
          <header className="modal-cabeza">
            <h3>Nuevo proveedor</h3>
          </header>
          <div className="grilla">
            <label>
              Nombre del proveedor
              <input value={nuevoNombre} onChange={(evento) => setNuevoNombre(evento.target.value)} required autoFocus />
            </label>
          </div>
          <div className="acciones">
            <button className="boton" type="submit" disabled={guardando}>
              {guardando ? "Guardando…" : "Guardar proveedor"}
            </button>
            <button type="button" className="secundario" onClick={cerrarAlta}>Cerrar</button>
          </div>
        </form>
      </dialog>

      <dialog
        ref={dialogBorrar}
        className="modal"
        onClick={(evento) => {
          if (evento.target === dialogBorrar.current) cerrarBorrar();
        }}
      >
        <form
          className="formulario modal-contenido"
          onSubmit={(evento) => {
            evento.preventDefault();
            confirmarBorrar();
          }}
        >
          <header className="modal-cabeza">
            <h3>Eliminar proveedor</h3>
          </header>
          <p>
            ¿Eliminar <strong>{aBorrar?.nombre}</strong>? Solo se puede si todavía no tiene compras.
          </p>
          <div className="acciones">
            <button className="boton peligro" type="submit">Eliminar</button>
            <button type="button" className="secundario" onClick={cerrarBorrar}>Cancelar</button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
