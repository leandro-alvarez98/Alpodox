import { useEffect, useMemo, useState, type FormEvent } from "react";
import { cantidad, obtenerInventario, type FilaInventario } from "../api";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { OrdenMovil } from "../components/OrdenMovil";
import { ordenarFilas } from "../ordenar";
import { useOrden } from "../useOrden";

const CAMPOS_STOCK = [
  { id: "nombre", etiqueta: "Producto" },
  { id: "alpodox", etiqueta: "Alpodox" },
  { id: "alp", etiqueta: "ALP" },
  { id: "tienda", etiqueta: "Tienda Nube" },
  { id: "total", etiqueta: "Stock total unificado" },
];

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

function Campos({ filas }: { filas: { etiqueta: string; valor: string; clase?: string }[] }) {
  return (
    <dl>
      {filas.map((fila) => (
        <div key={fila.etiqueta}>
          <dt>{fila.etiqueta}</dt>
          <dd className={fila.clase}>{fila.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Stock() {
  const [productos, setProductos] = useState<FilaInventario[]>([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [nombreBorrador, setNombreBorrador] = useState("");
  const [nombreAplicado, setNombreAplicado] = useState("");
  const [proveedorBorrador, setProveedorBorrador] = useState("");
  const [proveedorAplicado, setProveedorAplicado] = useState("");
  const { orden, setOrden, alternar } = useOrden();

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

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Stock</h1>
          <p>Stock ofrecido al público: solo las publicaciones activas de Alpodox y ALP, y la ficha publicada de Tienda Nube. Una pausada no vende. Una venta descuenta esa publicación. Al abrir o recargar, se ve el número actual.</p>
        </div>
        <button type="button" className="boton" disabled={cargando} onClick={() => void cargar()}>
          {cargando ? "Leyendo…" : "Recargar"}
        </button>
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
            <div className="tabla-wrap tabla-ajusta solo-escritorio">
              <table>
                <colgroup>
                  <col className="col-foto" />
                  <col />
                  <col />
                  <col />
                  <col />
                  <col />
                </colgroup>
                <thead>
                  <tr>
                    <th>Foto</th>
                    <CabeceraOrden campo="nombre" orden={orden} onOrden={alternar}>Producto</CabeceraOrden>
                    <CabeceraOrden campo="alpodox" orden={orden} onOrden={alternar}>Alpodox</CabeceraOrden>
                    <CabeceraOrden campo="alp" orden={orden} onOrden={alternar}>ALP</CabeceraOrden>
                    <CabeceraOrden campo="tienda" orden={orden} onOrden={alternar}>Tienda Nube</CabeceraOrden>
                    <CabeceraOrden campo="total" orden={orden} onOrden={alternar}>Stock total unificado</CabeceraOrden>
                  </tr>
                </thead>
                <tbody>
                  {filasOrdenadas.map((fila) => (
                    <tr
                      key={fila.productoId}
                      className="fila-click"
                      onClick={() => { window.location.href = hrefProducto(fila); }}
                    >
                      <td>
                        {fila.imagen ? <img className="foto" src={`/imagenes/${fila.imagen}`} alt="" /> : <span className="sin-foto">Sin foto</span>}
                      </td>
                      <td>{fila.nombre}</td>
                      <td><CeldaStock texto={textoCanal(fila.publicacionesAlpodox, fila.faltaLeerAlpodox, fila.stockAlpodox)} stock={stockCanal(fila.publicacionesAlpodox, fila.faltaLeerAlpodox, fila.stockAlpodox)} /></td>
                      <td><CeldaStock texto={textoCanal(fila.publicacionesAlp, fila.faltaLeerAlp, fila.stockAlp)} stock={stockCanal(fila.publicacionesAlp, fila.faltaLeerAlp, fila.stockAlp)} /></td>
                      <td><CeldaStock texto={textoTienda(fila)} stock={stockTienda(fila)} /></td>
                      <td><CeldaStock texto={textoTotal(fila)} stock={stockTotal(fila)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <OrdenMovil campos={CAMPOS_STOCK} orden={orden} onCambiar={setOrden} />
            <div className="tarjetas-registros">
              {filasOrdenadas.map((fila) => (
                <article
                  key={fila.productoId}
                  className="tarjeta-registro con-titulo fila-click"
                  onClick={() => { window.location.href = hrefProducto(fila); }}
                >
                  <div className="tarjeta-titulo">
                    <span>Producto</span>
                    <strong>{fila.nombre}</strong>
                  </div>
                  <div className="tarjeta-columnas con-foto">
                    <Campos
                      filas={[
                        { etiqueta: "Alpodox", valor: textoCanal(fila.publicacionesAlpodox, fila.faltaLeerAlpodox, fila.stockAlpodox), clase: claseStock(textoCanal(fila.publicacionesAlpodox, fila.faltaLeerAlpodox, fila.stockAlpodox), stockCanal(fila.publicacionesAlpodox, fila.faltaLeerAlpodox, fila.stockAlpodox)) },
                        { etiqueta: "ALP", valor: textoCanal(fila.publicacionesAlp, fila.faltaLeerAlp, fila.stockAlp), clase: claseStock(textoCanal(fila.publicacionesAlp, fila.faltaLeerAlp, fila.stockAlp), stockCanal(fila.publicacionesAlp, fila.faltaLeerAlp, fila.stockAlp)) },
                      ]}
                    />
                    <Campos
                      filas={[
                        { etiqueta: "Tienda Nube", valor: textoTienda(fila), clase: claseStock(textoTienda(fila), stockTienda(fila)) },
                        {
                          etiqueta: "Stock total unificado",
                          valor: textoTotal(fila),
                          clase: claseStock(textoTotal(fila), stockTotal(fila)),
                        },
                      ]}
                    />
                    {fila.imagen ? <img className="foto" src={`/imagenes/${fila.imagen}`} alt="" /> : <span className="sin-foto">Sin foto</span>}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
