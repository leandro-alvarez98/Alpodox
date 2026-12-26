import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent, type MouseEvent } from "react";
import { cantidad, obtenerInventario, type FilaInventario, type PublicacionInventario } from "../api";
import { ayudaKpi } from "../ayudaKpis";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { EtiquetaKpi } from "../components/EtiquetaKpi";
import { NumeroCopiable } from "../components/NumeroCopiable";
import { ordenarFilas } from "../ordenar";
import { claseEstadoAviso, estadoDeAviso } from "../stockPublicaciones";
import { useOrden } from "../useOrden";

function valorStock(fila: FilaInventario, campo: string): unknown {
  if (campo === "nombre") return fila.nombre;
  if (campo === "alpodox") {
    if (fila.publicacionesAlpodox === 0) return null;
    if (fila.faltaLeerAlpodox || fila.stockAlpodox == null) return null;
    return fila.stockAlpodox;
  }
  if (campo === "alp") {
    if (fila.publicacionesAlp === 0) return null;
    if (fila.faltaLeerAlp || fila.stockAlp == null) return null;
    return fila.stockAlp;
  }
  if (campo === "tienda") {
    if (!fila.vinculadoTienda) return null;
    if (fila.faltaLeerTienda || fila.stockTienda == null) return null;
    return fila.stockTienda;
  }
  if (campo === "total") {
    if (fila.faltaLeerMercadoLibre || fila.faltaLeerTienda || fila.stockTotal == null) return null;
    return fila.stockTotal;
  }
  return null;
}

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

function claseStock(texto: string, stock: number | null | undefined): string | undefined {
  if (texto === "—") return "pastilla-neutra";
  if (stock == null) return undefined;
  if (stock > 0) return "pastilla-positiva";
  if (stock === 0) return "pastilla-negativa";
  return undefined;
}

function stockCanal(publicaciones: number, faltaLeer: boolean, stock: number | null): number | null {
  if (publicaciones === 0 || faltaLeer || stock == null) return null;
  return stock;
}

function stockTienda(fila: FilaInventario): number | null {
  if (!fila.vinculadoTienda || fila.faltaLeerTienda || fila.stockTienda == null) return null;
  return fila.stockTienda;
}

function stockTotal(fila: FilaInventario): number | null {
  if (fila.faltaLeerMercadoLibre || fila.faltaLeerTienda || fila.stockTotal == null) return null;
  return fila.stockTotal;
}

function CeldaStock({ texto, stock }: { texto: string; stock: number | null }) {
  const clase = claseStock(texto, stock);
  return clase ? <span className={clase}>{texto}</span> : texto;
}

function estadoPublicacion(fila: PublicacionInventario): string {
  if (fila.canal === "Tienda Nube") {
    if (fila.faltaLeer) return "Falta leer";
    if (fila.estado === "active") return "Publicada";
    if (fila.estado === "unpublished") return "No publicada";
    return "Falta leer";
  }
  return estadoDeAviso({
    id: fila.id,
    cuenta: fila.canal,
    numeroPublicacion: fila.numeroPublicacion,
    titulo: fila.titulo,
    unidadesPorPaqueteVenta: 0,
    precioPublicado: 0,
    totalRecibido: 0,
    ganancia: 0,
    relacion: 0,
    estadoLeido: fila.estado,
  });
}

function claseEstadoPublicacion(fila: PublicacionInventario): string | undefined {
  if (fila.canal === "Tienda Nube") {
    if (fila.faltaLeer || !fila.estado) return undefined;
    if (fila.estado === "active") return "pastilla-positiva";
    return "pastilla-neutra";
  }
  return claseEstadoAviso({
    id: fila.id,
    cuenta: fila.canal,
    numeroPublicacion: fila.numeroPublicacion,
    titulo: fila.titulo,
    unidadesPorPaqueteVenta: 0,
    precioPublicado: 0,
    totalRecibido: 0,
    ganancia: 0,
    relacion: 0,
    estadoLeido: fila.estado,
  });
}

function textoStockPublicacion(fila: PublicacionInventario): string {
  if (!fila.numeroPublicacion && fila.canal !== "Tienda Nube") return "—";
  if (fila.faltaLeer || fila.stock == null) return fila.canal === "Tienda Nube" ? "Falta conectar" : "Falta leer";
  return cantidad(fila.stock);
}

function stockPublicacion(fila: PublicacionInventario): number | null {
  if (fila.faltaLeer || fila.stock == null) return null;
  if (!fila.numeroPublicacion && fila.canal !== "Tienda Nube") return null;
  return fila.stock;
}

function EstadoStock({ fila }: { fila: PublicacionInventario }) {
  const texto = estadoPublicacion(fila);
  const clase = claseEstadoPublicacion(fila);
  return clase ? <span className={clase}>{texto}</span> : texto;
}

function TituloProducto({ fila }: { fila: FilaInventario }) {
  return (
    <a
      className="stock-titulo-producto"
      href={hrefProducto(fila)}
      onClick={(evento) => evento.stopPropagation()}
    >
      <strong>{fila.nombre}</strong>
      <span>Ver producto</span>
    </a>
  );
}

function tituloPublicacion(fila: PublicacionInventario): string {
  return fila.titulo || (fila.numeroPublicacion ? "Falta leer" : "—");
}

function NumeroPublicacion({ fila }: { fila: PublicacionInventario }) {
  if (!fila.numeroPublicacion) return "—";
  return (
    <span onClick={(evento) => evento.stopPropagation()}>
      <NumeroCopiable numero={fila.numeroPublicacion} />
    </span>
  );
}

function DetallePublicacion({ fila }: { fila: PublicacionInventario }) {
  const texto = textoStockPublicacion(fila);
  const stock = stockPublicacion(fila);
  return (
    <dl className="stock-publicacion-campos">
      <div>
        <dt>Cuenta</dt>
        <dd className="fecha-celeste">{fila.canal}</dd>
      </div>
      <div>
        <dt>Número</dt>
        <dd><NumeroPublicacion fila={fila} /></dd>
      </div>
      <div>
        <dt>Título</dt>
        <dd className="stock-publicacion-titulo">{tituloPublicacion(fila)}</dd>
      </div>
      <div>
        <dt>Estado</dt>
        <dd><EstadoStock fila={fila} /></dd>
      </div>
      <div>
        <dt>Stock</dt>
        <dd><CeldaStock texto={texto} stock={stock} /></dd>
      </div>
    </dl>
  );
}

function celdasStockPublicacion(fila: PublicacionInventario) {
  const texto = textoStockPublicacion(fila);
  const stock = stockPublicacion(fila);
  const vacio = <CeldaStock texto="—" stock={null} />;
  return {
    alpodox: fila.canal === "Alpodox" ? <CeldaStock texto={texto} stock={stock} /> : vacio,
    alp: fila.canal === "ALP" ? <CeldaStock texto={texto} stock={stock} /> : vacio,
    tienda: fila.canal === "Tienda Nube" ? <CeldaStock texto={texto} stock={stock} /> : vacio,
  };
}

export function Stock() {
  const [productos, setProductos] = useState<FilaInventario[]>([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [nombreBorrador, setNombreBorrador] = useState("");
  const [nombreAplicado, setNombreAplicado] = useState("");
  const [proveedorBorrador, setProveedorBorrador] = useState("");
  const [proveedorAplicado, setProveedorAplicado] = useState("");
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set());
  const { orden, alternar } = useOrden();

  function cargar() {
    setCargando(true);
    setError("");
    return obtenerInventario()
      .then((datos) => setProductos(datos.productos.map((fila) => ({ ...fila, publicaciones: fila.publicaciones ?? [] }))))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "No se pudo leer el stock."))
      .finally(() => setCargando(false));
  }

  useEffect(() => {
    void cargar();
  }, []);

  const proveedores = useMemo(() => {
    const nombres = new Set<string>();
    for (const fila of productos) {
      for (const nombre of (fila.proveedor || "Sin asignar").split(",")) {
        const limpio = nombre.trim();
        if (limpio) nombres.add(limpio);
      }
    }
    return [...nombres].sort((a, b) => a.localeCompare(b, "es"));
  }, [productos]);

  const filas = useMemo(() => {
    const filtro = nombreAplicado.trim().toLowerCase();
    return productos.filter((fila) => {
      const coincideNombre = !filtro || fila.nombre.toLowerCase().includes(filtro);
      const proveedoresFila = (fila.proveedor || "Sin asignar").split(",").map((item) => item.trim());
      const coincideProveedor = !proveedorAplicado || proveedoresFila.includes(proveedorAplicado);
      return coincideNombre && coincideProveedor;
    });
  }, [productos, nombreAplicado, proveedorAplicado]);
  const filasOrdenadas = useMemo(() => ordenarFilas(filas, orden, valorStock), [filas, orden]);

  const hayFiltroActivo = Boolean(nombreAplicado.trim() || proveedorAplicado);
  const hayAlgoParaLimpiar = hayFiltroActivo || Boolean(nombreBorrador.trim() || proveedorBorrador);
  const sinCoincidencias = !cargando && productos.length > 0 && filas.length === 0 && hayFiltroActivo;

  function aplicarFiltros(evento: FormEvent) {
    evento.preventDefault();
    setNombreAplicado(nombreBorrador);
    setProveedorAplicado(proveedorBorrador);
  }

  function limpiarFiltros() {
    setNombreBorrador("");
    setNombreAplicado("");
    setProveedorBorrador("");
    setProveedorAplicado("");
  }

  function alternarFila(productoId: string) {
    setAbiertos((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(productoId)) siguiente.delete(productoId);
      else siguiente.add(productoId);
      return siguiente;
    });
  }

  function teclaFila(evento: KeyboardEvent, productoId: string) {
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      alternarFila(productoId);
    }
  }

  function clicFila(evento: MouseEvent, productoId: string) {
    const destino = evento.target as HTMLElement;
    if (destino.closest("a, button")) return;
    alternarFila(productoId);
  }

  return (
    <section className="pantalla pantalla-stock">
      <header className="encabezado">
        <div>
          <h1>Stock</h1>
          <p>Stock ofrecido al público: solo las publicaciones activas de Alpodox y ALP, y la ficha publicada de Tienda Nube. Una pausada no vende. Una venta descuenta esa publicación. Al abrir o recargar, se ve el número actual. Cada producto se despliega para ver todas sus publicaciones y el stock de cada una.</p>
        </div>
        <button type="button" className="boton" disabled={cargando} onClick={() => void cargar()}>
          {cargando ? "Leyendo…" : "Recargar"}
        </button>
        {!cargando && !error && (
          <div className="resumen">
            <article>
              <EtiquetaKpi nombre="Productos" ayuda={ayudaKpi.productosStock} />
              <strong>{cantidad(filas.length)}</strong>
            </article>
          </div>
        )}
      </header>
      <form className="filtros" onSubmit={aplicarFiltros}>
        <label>
          Nombre
          <input
            value={nombreBorrador}
            onChange={(evento) => setNombreBorrador(evento.target.value)}
            placeholder="Dedales, Disco Grano…"
          />
        </label>
        <label>
          Proveedor
          <select value={proveedorBorrador} onChange={(evento) => setProveedorBorrador(evento.target.value)}>
            <option value="">Todos</option>
            {proveedores.map((nombre) => (
              <option key={nombre} value={nombre}>{nombre}</option>
            ))}
          </select>
        </label>
        <div className="filtros-acciones">
          <button type="submit" className="secundario">Buscar</button>
          <button type="button" className="secundario" onClick={limpiarFiltros} disabled={!hayAlgoParaLimpiar}>
            Limpiar filtros
          </button>
        </div>
      </form>
      <div className="cuerpo cuerpo-grilla">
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
        {filasOrdenadas.length > 0 && (
          <>
            <div className="tabla-wrap tabla-ajusta tabla-stock solo-escritorio">
              <table>
                <colgroup>
                  <col className="col-foto" />
                  <col className="col-producto" />
                  <col className="col-cuenta" />
                  <col className="col-numero" />
                  <col className="col-titulo" />
                  <col className="col-estado" />
                  <col className="col-stock" />
                  <col className="col-stock" />
                  <col className="col-stock" />
                  <col className="col-total" />
                </colgroup>
                <thead>
                  <tr>
                    <th>Foto</th>
                    <CabeceraOrden campo="nombre" orden={orden} onOrden={alternar}>Producto</CabeceraOrden>
                    <th>Cuenta</th>
                    <th>Número</th>
                    <th>Título</th>
                    <th>Estado</th>
                    <CabeceraOrden campo="alpodox" orden={orden} onOrden={alternar}>Alpodox</CabeceraOrden>
                    <CabeceraOrden campo="alp" orden={orden} onOrden={alternar}>ALP</CabeceraOrden>
                    <CabeceraOrden campo="tienda" orden={orden} onOrden={alternar}>Tienda Nube</CabeceraOrden>
                    <CabeceraOrden campo="total" orden={orden} onOrden={alternar}>Total unificado</CabeceraOrden>
                  </tr>
                </thead>
                <tbody>
                  {filasOrdenadas.map((fila) => {
                    const abierto = abiertos.has(fila.productoId);
                    const publicaciones = fila.publicaciones ?? [];
                    return (
                      <FragmentoProducto
                        key={fila.productoId}
                        fila={fila}
                        abierto={abierto}
                        publicaciones={publicaciones}
                        onClic={(evento) => clicFila(evento, fila.productoId)}
                        onTecla={(evento) => teclaFila(evento, fila.productoId)}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="tarjetas-registros">
              {filasOrdenadas.map((fila) => {
                const abierto = abiertos.has(fila.productoId);
                const publicaciones = fila.publicaciones ?? [];
                return (
                  <article
                    key={fila.productoId}
                    className={`tarjeta-registro con-titulo fila-click stock-desplegable${abierto ? " abierto" : ""}`}
                    aria-expanded={abierto}
                    tabIndex={0}
                    onClick={(evento) => clicFila(evento, fila.productoId)}
                    onKeyDown={(evento) => teclaFila(evento, fila.productoId)}
                  >
                    <div className="stock-tarjeta-cabeza">
                      {fila.imagen ? <img className="foto" src={`/imagenes/${fila.imagen}`} alt="" /> : <span className="sin-foto">Sin foto</span>}
                      <div className="tarjeta-titulo">
                        <TituloProducto fila={fila} />
                      </div>
                      <div className="stock-tarjeta-total">
                        <span>Total unificado</span>
                        <strong className={`${claseStock(textoTotal(fila), stockTotal(fila)) ?? ""}${textoTotal(fila).startsWith("Falta") ? " falta" : ""}`.trim()}>
                          {textoTotal(fila)}
                        </strong>
                      </div>
                    </div>
                    <div className="stock-tarjeta-cuentas">
                      <div>
                        <span>Alpodox</span>
                        <CeldaStock texto={textoCanal(fila.publicacionesAlpodox, fila.faltaLeerAlpodox, fila.stockAlpodox)} stock={stockCanal(fila.publicacionesAlpodox, fila.faltaLeerAlpodox, fila.stockAlpodox)} />
                      </div>
                      <div>
                        <span>ALP</span>
                        <CeldaStock texto={textoCanal(fila.publicacionesAlp, fila.faltaLeerAlp, fila.stockAlp)} stock={stockCanal(fila.publicacionesAlp, fila.faltaLeerAlp, fila.stockAlp)} />
                      </div>
                      <div>
                        <span>Tienda Nube</span>
                        <CeldaStock texto={textoTienda(fila)} stock={stockTienda(fila)} />
                      </div>
                    </div>
                    {abierto && (
                      <div className="stock-publicaciones-movil">
                        {publicaciones.length === 0 ? (
                          <p>No hay publicaciones asociadas.</p>
                        ) : (
                          publicaciones.map((publicacion) => (
                            <div key={publicacion.id} className="stock-publicacion-tarjeta">
                              <DetallePublicacion fila={publicacion} />
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function FragmentoProducto({
  fila,
  abierto,
  publicaciones,
  onClic,
  onTecla,
}: {
  fila: FilaInventario;
  abierto: boolean;
  publicaciones: PublicacionInventario[];
  onClic: (evento: MouseEvent) => void;
  onTecla: (evento: KeyboardEvent) => void;
}) {
  return (
    <>
      <tr
        className={`fila-click stock-desplegable${abierto ? " abierto" : ""}`}
        aria-expanded={abierto}
        tabIndex={0}
        onClick={onClic}
        onKeyDown={onTecla}
      >
        <td>
          {fila.imagen ? <img className="foto" src={`/imagenes/${fila.imagen}`} alt="" /> : <span className="sin-foto">Sin foto</span>}
        </td>
        <td>
          <TituloProducto fila={fila} />
        </td>
        <td></td>
        <td></td>
        <td></td>
        <td></td>
        <td><CeldaStock texto={textoCanal(fila.publicacionesAlpodox, fila.faltaLeerAlpodox, fila.stockAlpodox)} stock={stockCanal(fila.publicacionesAlpodox, fila.faltaLeerAlpodox, fila.stockAlpodox)} /></td>
        <td><CeldaStock texto={textoCanal(fila.publicacionesAlp, fila.faltaLeerAlp, fila.stockAlp)} stock={stockCanal(fila.publicacionesAlp, fila.faltaLeerAlp, fila.stockAlp)} /></td>
        <td><CeldaStock texto={textoTienda(fila)} stock={stockTienda(fila)} /></td>
        <td><CeldaStock texto={textoTotal(fila)} stock={stockTotal(fila)} /></td>
      </tr>
      {abierto && publicaciones.length === 0 && (
        <tr className="fila-publicacion-stock">
          <td></td>
          <td colSpan={9}>No hay publicaciones asociadas.</td>
        </tr>
      )}
      {abierto && publicaciones.map((publicacion) => {
        const celdas = celdasStockPublicacion(publicacion);
        return (
          <tr key={publicacion.id} className="fila-publicacion-stock">
            <td></td>
            <td></td>
            <td><span className="fecha-celeste">{publicacion.canal}</span></td>
            <td><NumeroPublicacion fila={publicacion} /></td>
            <td className="stock-publicacion-titulo">{tituloPublicacion(publicacion)}</td>
            <td><EstadoStock fila={publicacion} /></td>
            <td>{celdas.alpodox}</td>
            <td>{celdas.alp}</td>
            <td>{celdas.tienda}</td>
            <td></td>
          </tr>
        );
      })}
    </>
  );
}
