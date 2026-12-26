import { cantidad, moneda, type PublicacionTiendaDetalle } from "../api";
import { vendidoDeTienda } from "../stockPublicaciones";

function TituloTienda({ publicacion }: { publicacion: PublicacionTiendaDetalle }) {
  const titulo = publicacion.titulo || "—";
  const href = publicacion.permalink?.trim();
  if (!href) return titulo;
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {titulo}
    </a>
  );
}

export function PublicacionTienda({
  publicacion,
  cargando,
  error,
}: {
  publicacion: PublicacionTiendaDetalle | null;
  cargando: boolean;
  error: string;
}) {
  return (
    <>
      {cargando && <p>Leyendo la publicación…</p>}
      {error && <p className="error">{error}</p>}
      {!cargando && !error && !publicacion && <p>Este producto todavía no está en Tienda Nube.</p>}
      {publicacion && (
        <>
          <div className="tabla-wrap tabla-ajusta solo-escritorio">
            <table className="tabla-publicaciones">
              <thead>
                <tr>
                  <th>Título</th>
                  <th>Pack venta</th>
                  <th>Precio publicado</th>
                  <th>Stock</th>
                  <th>Vendido</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="celda-titulo"><TituloTienda publicacion={publicacion} /></td>
                  <td>{cantidad(publicacion.pack)}</td>
                  <td>{publicacion.precio == null ? "—" : moneda(publicacion.precio)}</td>
                  <td>{publicacion.stock == null ? "—" : cantidad(publicacion.stock)}</td>
                  <td>{vendidoDeTienda(publicacion)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="tarjetas-registros">
            <article className="tarjeta-registro con-titulo">
              <div className="tarjeta-titulo">
                <span>Título</span>
                <strong><TituloTienda publicacion={publicacion} /></strong>
              </div>
              <dl>
                <div>
                  <dt>Pack venta</dt>
                  <dd className="fecha-celeste">{cantidad(publicacion.pack)}</dd>
                </div>
                <div>
                  <dt>Precio publicado</dt>
                  <dd>{publicacion.precio == null ? "—" : moneda(publicacion.precio)}</dd>
                </div>
                <div>
                  <dt>Stock</dt>
                  <dd>{publicacion.stock == null ? "—" : cantidad(publicacion.stock)}</dd>
                </div>
                <div>
                  <dt>Vendido</dt>
                  <dd>{vendidoDeTienda(publicacion)}</dd>
                </div>
              </dl>
            </article>
          </div>
        </>
      )}
    </>
  );
}
