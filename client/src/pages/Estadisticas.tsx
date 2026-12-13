import { useEffect, useMemo, useState } from "react";
import {
  cantidad,
  claseRelacion,
  moneda,
  obtenerEstadisticas,
  type Estadisticas as Datos,
  type FilaEstadistica,
  type OrigenProducto,
} from "../api";

type Orden = "relacion" | "ganancia";

function hrefProducto(origen: OrigenProducto, productoId: string): string {
  const base = `/producto/${encodeURIComponent(productoId)}`;
  return origen === "fabricacion" ? `${base}/fabricacion` : base;
}

function ordenar(filas: FilaEstadistica[], orden: Orden): FilaEstadistica[] {
  return [...filas].sort((a, b) => {
    const delta = orden === "relacion" ? b.relacion - a.relacion : b.ganancia - a.ganancia;
    return delta || a.nombre.localeCompare(b.nombre, "es");
  });
}

function extremos(filas: FilaEstadistica[], orden: Orden): { altas: FilaEstadistica[]; bajas: FilaEstadistica[] } {
  const lista = ordenar(filas, orden);
  return { altas: lista.slice(0, 5), bajas: [...lista].reverse().slice(0, 5) };
}

function ListaCorta({ titulo, filas }: { titulo: string; filas: FilaEstadistica[] }) {
  if (filas.length === 0) return null;
  return (
    <article>
      <h3>{titulo}</h3>
      <ol>
        {filas.map((fila) => (
          <li key={`${titulo}-${fila.publicacionId}`}>
            <a href={hrefProducto(fila.origen, fila.productoId)}>{fila.nombre}</a>
            {" · "}
            {fila.titulo}
            {" · "}
            {moneda(fila.ganancia)}
            {" · "}
            <span className={claseRelacion(fila.relacion)}>{cantidad(fila.relacion)}</span>
          </li>
        ))}
      </ol>
    </article>
  );
}

export function Estadisticas() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [orden, setOrden] = useState<Orden>("relacion");

  useEffect(() => {
    obtenerEstadisticas()
      .then(setDatos)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer las estadísticas."));
  }, []);

  const filas = useMemo(() => (datos ? ordenar(datos.publicaciones, orden) : []), [datos, orden]);
  const porRelacion = useMemo(() => (datos ? extremos(datos.publicaciones, "relacion") : null), [datos]);
  const porGanancia = useMemo(() => (datos ? extremos(datos.publicaciones, "ganancia") : null), [datos]);

  return (
    <section className="pantalla">
      {error && <p className="error">{error}</p>}
      <header className="encabezado">
        <div>
          <h1>Estadísticas</h1>
          <p className="nota">
            Cada número es de una venta del pack: ganancia es el total recibido menos el costo de mercadería de esas unidades.
            Ganancia / costo dice cuántos pesos de ganancia hay por cada peso de ese costo. No es un porcentaje ni lo cobrado en el mes.
            El envío y el descuento del proveedor no entran.
          </p>
        </div>
        {datos && (
          <div className="resumen">
            <article>
              <span>Mercadería invertida</span>
              <strong>{moneda(datos.mercaderiaInvertida)}</strong>
            </article>
            <article>
              <span>Gastos sin compra</span>
              <strong>{moneda(datos.gastosSinCompra)}</strong>
            </article>
            <article>
              <span>Compras en gastos</span>
              <strong>{moneda(datos.gastosDeCompras)}</strong>
            </article>
          </div>
        )}
      </header>

      {datos && (
        <div className="cuerpo">
          {porRelacion && porGanancia && datos.publicaciones.length > 0 && (
            <div className="extremos">
              <ListaCorta titulo="Mayor ganancia / costo" filas={porRelacion.altas} />
              <ListaCorta titulo="Menor ganancia / costo" filas={porRelacion.bajas} />
              <ListaCorta titulo="Mayor ganancia en pesos" filas={porGanancia.altas} />
              <ListaCorta titulo="Menor ganancia en pesos" filas={porGanancia.bajas} />
            </div>
          )}

          <div className="barra-grilla">
            <h2>Publicaciones</h2>
            <div className="orden">
              <button type="button" className={orden === "relacion" ? "boton" : "secundario"} onClick={() => setOrden("relacion")}>
                Por ganancia / costo
              </button>
              <button type="button" className={orden === "ganancia" ? "boton" : "secundario"} onClick={() => setOrden("ganancia")}>
                Por ganancia
              </button>
            </div>
          </div>
          <div className="tabla-wrap tabla-ajusta acotada">
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Cuenta</th>
                  <th>Título</th>
                  <th>Pack</th>
                  <th>Costo del pack</th>
                  <th>Total recibido</th>
                  <th>Ganancia</th>
                  <th>Ganancia / costo</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((fila) => (
                  <tr key={fila.publicacionId} className="fila-click" onClick={() => { window.location.href = hrefProducto(fila.origen, fila.productoId); }}>
                    <td>{fila.nombre}</td>
                    <td>{fila.cuenta}</td>
                    <td>{fila.titulo}</td>
                    <td>{cantidad(fila.unidadesPorPaqueteVenta)}</td>
                    <td>{moneda(fila.costoPack)}</td>
                    <td>{moneda(fila.totalRecibido)}</td>
                    <td>{moneda(fila.ganancia)}</td>
                    <td className={claseRelacion(fila.relacion)}>{cantidad(fila.relacion)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {(datos.sinPublicacion.length > 0 || datos.costoCero.length > 0 || datos.variosPacks.length > 0) && (
            <div className="avisos">
              {datos.sinPublicacion.length > 0 && (
                <article>
                  <h2>Sin publicación</h2>
                  <ul>
                    {datos.sinPublicacion.map((item) => (
                      <li key={item.productoId}><a href={hrefProducto(item.origen, item.productoId)}>{item.nombre}</a></li>
                    ))}
                  </ul>
                </article>
              )}
              {datos.costoCero.length > 0 && (
                <article>
                  <h2>Costo del pack en cero</h2>
                  <ul>
                    {datos.costoCero.map((item) => (
                      <li key={item.publicacionId}>
                        <a href={hrefProducto(item.origen, item.productoId)}>{item.nombre}</a>
                        {" · "}
                        {item.titulo}
                      </li>
                    ))}
                  </ul>
                </article>
              )}
              {datos.variosPacks.length > 0 && (
                <article>
                  <h2>Varios packs del mismo producto</h2>
                  <ul>
                    {datos.variosPacks.map((item) => (
                      <li key={item.productoId}>
                        <a href={hrefProducto(item.origen, item.productoId)}>{item.nombre}</a>
                        {": "}
                        {item.mejorTitulo} ({cantidad(item.mejorRelacion)}) rinde más por peso de mercadería que {item.peorTitulo} ({cantidad(item.peorRelacion)}).
                      </li>
                    ))}
                  </ul>
                </article>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
