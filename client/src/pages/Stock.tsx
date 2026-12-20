import { useEffect, useMemo, useState, type FormEvent } from "react";
import { cantidad, obtenerInventario, type FilaInventario } from "../api";

function hrefProducto(fila: FilaInventario): string {
  return fila.origen === "fabricacion" ? `/producto/${fila.productoId}/fabricacion` : `/producto/${fila.productoId}`;
}

function textoCanal(publicaciones: number, faltaLeer: boolean, stock: number | null): string {
  if (publicaciones === 0) return "—";
  if (faltaLeer || stock == null) return "Falta conectar";
  return cantidad(stock);
}

function textoTienda(fila: FilaInventario): string {
  if (!fila.vinculadoTienda) return "—";
  if (fila.faltaLeerTienda || fila.stockTienda == null) return "Falta conectar";
  return cantidad(fila.stockTienda);
}

function textoTotal(fila: FilaInventario): string {
  if (fila.faltaLeerMercadoLibre) return "Falta leer Mercado Libre";
  if (fila.faltaLeerTienda) return "Falta leer Tienda Nube";
  if (fila.stockTotal == null) return "—";
  return cantidad(fila.stockTotal);
}

export function Stock() {
  const [productos, setProductos] = useState<FilaInventario[]>([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [nombreBorrador, setNombreBorrador] = useState("");
  const [nombreAplicado, setNombreAplicado] = useState("");

  function cargar() {
    setCargando(true);
    setError("");
    return obtenerInventario()
      .then((datos) => setProductos(datos.productos))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "No se pudo leer el stock."))
      .finally(() => setCargando(false));
  }

  useEffect(() => {
    void cargar();
  }, []);

  const filas = useMemo(() => {
    const filtro = nombreAplicado.trim().toLowerCase();
    if (!filtro) return productos;
    return productos.filter((fila) => fila.nombre.toLowerCase().includes(filtro));
  }, [productos, nombreAplicado]);

  const hayFiltroActivo = Boolean(nombreAplicado.trim());
  const hayAlgoParaLimpiar = hayFiltroActivo || Boolean(nombreBorrador.trim());
  const sinCoincidencias = !cargando && productos.length > 0 && filas.length === 0 && hayFiltroActivo;

  function aplicarFiltros(evento: FormEvent) {
    evento.preventDefault();
    setNombreAplicado(nombreBorrador);
  }

  function limpiarFiltros() {
    setNombreBorrador("");
    setNombreAplicado("");
  }

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Stock</h1>
          <p>Stock leído de las publicaciones de Alpodox, ALP y Tienda Nube. Una venta descuenta esa publicación. Al abrir o recargar, se ve el número actual.</p>
        </div>
        <button type="button" className="boton" disabled={cargando} onClick={() => void cargar()}>
          {cargando ? "Leyendo…" : "Recargar"}
        </button>
      </header>
      <form className="filtros filtros-stock" onSubmit={aplicarFiltros}>
        <label>
          Nombre
          <input
            value={nombreBorrador}
            onChange={(evento) => setNombreBorrador(evento.target.value)}
            placeholder="Dedales, Disco Grano…"
          />
        </label>
        <div className="filtros-acciones">
          <button type="submit" className="secundario">Buscar</button>
          <button type="button" className="secundario" onClick={limpiarFiltros} disabled={!hayAlgoParaLimpiar}>
            Limpiar filtros
          </button>
        </div>
      </form>
      <div className="cuerpo">
        {cargando && <p>Leyendo el stock…</p>}
        {error && <p className="error">{error}</p>}
        {!cargando && productos.length === 0 && <p>Todavía no hay productos.</p>}
        {sinCoincidencias && (
          <p>
            Ningún producto coincide con los filtros.{" "}
            <button type="button" className="texto" onClick={limpiarFiltros}>
              Limpiar filtros
            </button>
          </p>
        )}
        {filas.length > 0 && (
          <>
            <div className="tabla-wrap tabla-ajusta solo-escritorio">
              <table>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Alpodox</th>
                    <th>ALP</th>
                    <th>Tienda Nube</th>
                    <th>Stock total unificado</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map((fila) => (
                    <tr
                      key={fila.productoId}
                      className="fila-click"
                      onClick={() => { window.location.href = hrefProducto(fila); }}
                    >
                      <td>{fila.nombre}</td>
                      <td>{textoCanal(fila.publicacionesAlpodox, fila.faltaLeerAlpodox, fila.stockAlpodox)}</td>
                      <td>{textoCanal(fila.publicacionesAlp, fila.faltaLeerAlp, fila.stockAlp)}</td>
                      <td>{textoTienda(fila)}</td>
                      <td>{textoTotal(fila)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="tarjetas-registros">
              {filas.map((fila) => (
                <article
                  key={fila.productoId}
                  className="tarjeta-registro fila-click"
                  onClick={() => { window.location.href = hrefProducto(fila); }}
                >
                  <div className="tarjeta-titulo">
                    <span>Producto</span>
                    <strong>{fila.nombre}</strong>
                  </div>
                  <dl>
                    <div>
                      <dt>Alpodox</dt>
                      <dd>{textoCanal(fila.publicacionesAlpodox, fila.faltaLeerAlpodox, fila.stockAlpodox)}</dd>
                    </div>
                    <div>
                      <dt>ALP</dt>
                      <dd>{textoCanal(fila.publicacionesAlp, fila.faltaLeerAlp, fila.stockAlp)}</dd>
                    </div>
                    <div>
                      <dt>Tienda Nube</dt>
                      <dd>{textoTienda(fila)}</dd>
                    </div>
                    <div>
                      <dt>Stock total unificado</dt>
                      <dd>{textoTotal(fila)}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
