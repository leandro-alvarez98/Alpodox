import { useEffect, useRef, useState, type FormEvent } from "react";
import { abrirCuadro } from "../abrirCuadro";
import { IconoEditar } from "../components/AccionesFila";
import {
  guardarInventario,
  obtenerInventario,
  vincularInventarioTienda,
  type FilaInventario,
  type VarianteParaVincular,
} from "../api";

export function Stock() {
  const [productos, setProductos] = useState<FilaInventario[]>([]);
  const [variantes, setVariantes] = useState<VarianteParaVincular[]>([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [editando, setEditando] = useState<FilaInventario | null>(null);
  const [unidades, setUnidades] = useState("0");
  const [vinculo, setVinculo] = useState("");
  const [packTienda, setPackTienda] = useState("1");
  const dialog = useRef<HTMLDialogElement>(null);

  function cargar() {
    return obtenerInventario().then((datos) => {
      setProductos(datos.productos);
      setVariantes(datos.variantes);
    });
  }

  useEffect(() => {
    cargar()
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "No se pudo leer el stock."))
      .finally(() => setCargando(false));
  }, []);

  function abrir(fila: FilaInventario) {
    setEditando(fila);
    setUnidades(String(fila.unidades));
    const actual = variantes.find((variante) => variante.productoId === fila.productoId);
    setVinculo(actual ? `${actual.productId}:${actual.variantId}` : "");
    setPackTienda("1");
    setError("");
    abrirCuadro(dialog.current);
  }

  function cerrar() {
    setEditando(null);
    dialog.current?.close();
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!editando) return;
    setError("");
    try {
      const lista = await guardarInventario(editando.productoId, Number(unidades.replace(",", ".")));
      setProductos(lista);
      if (vinculo) {
        const [productId, variantId] = vinculo.split(":");
        const actualizada = await vincularInventarioTienda(editando.productoId, productId, variantId, Number(packTienda.replace(",", ".")));
        setProductos(actualizada);
      }
      const datos = await obtenerInventario();
      setVariantes(datos.variantes);
      cerrar();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el stock.");
    }
  }

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Stock</h1>
          <p>Unidades disponibles para vender. El mismo número alimenta las publicaciones de stock propio en Alpodox y ALP, y Tienda Nube. Full se lee en Mercado Libre y no se pisa desde acá.</p>
        </div>
      </header>
      <div className="cuerpo">
        {cargando && <p>Leyendo el stock…</p>}
        {error && <p className="error">{error}</p>}
        {!cargando && productos.length === 0 && <p>Todavía no hay productos.</p>}
        {productos.length > 0 && (
          <div className="tabla-wrap">
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Unidades</th>
                  <th>Publicaciones</th>
                  <th>Tienda Nube</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {productos.map((fila) => (
                  <tr key={fila.productoId}>
                    <td>{fila.nombre}</td>
                    <td>{fila.unidades}</td>
                    <td>{fila.publicaciones}</td>
                    <td>{fila.vinculoTienda ? "Vinculado" : "Sin vincular"}</td>
                    <td>
                      <button type="button" className="texto icono" aria-label="Editar" onClick={() => abrir(fila)}>
                        <IconoEditar />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <dialog ref={dialog} className="modal" tabIndex={-1} onClick={(evento) => { if (evento.target === dialog.current) cerrar(); }}>
        <form className="formulario modal-contenido" onSubmit={enviar}>
          <header className="modal-cabeza">
            <h3>{editando ? `Stock de ${editando.nombre}` : "Stock"}</h3>
          </header>
          <div className="grilla">
            <label>
              Unidades
              <input value={unidades} onChange={(evento) => setUnidades(evento.target.value)} required />
            </label>
            <label>
              Producto de Tienda Nube
              <select value={vinculo} onChange={(evento) => setVinculo(evento.target.value)}>
                <option value="">Sin vincular</option>
                {variantes.map((variante) => (
                  <option key={`${variante.productId}:${variante.variantId}`} value={`${variante.productId}:${variante.variantId}`}>
                    {variante.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Unidades por pack en la tienda
              <input value={packTienda} onChange={(evento) => setPackTienda(evento.target.value)} />
            </label>
          </div>
          <div className="acciones">
            <button className="boton" type="submit">Guardar</button>
            <button type="button" className="secundario" onClick={cerrar}>Cerrar</button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
