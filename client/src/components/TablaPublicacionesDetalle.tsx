import { AccionesFila } from "./AccionesFila";
import { CabeceraOrden } from "./CabeceraOrden";
import { EstadoPublicacion } from "./EstadoPublicacion";
import { NumeroCopiable } from "./NumeroCopiable";
import { TituloPublicacion } from "./TituloPublicacion";
import { cantidad, claseRelacion, moneda, type FilaPublicacionDetalle, type PublicacionTiendaDetalle } from "../api";
import type { EstadoOrden } from "../ordenar";
import {
  estadoTiendaAgrupada,
  vendidoTiendaAgrupada,
  type FilaPublicacionAgrupada,
} from "../publicacionesAgrupadas";
import {
  gananciaDeAviso,
  packDeAviso,
  precioDeAviso,
  recibidoDeAviso,
  relacionDeAviso,
  stockDeAviso,
  vendidoDeAviso,
} from "../stockPublicaciones";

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

function EstadoTienda({ publicacion }: { publicacion: PublicacionTiendaDetalle }) {
  const texto = estadoTiendaAgrupada(publicacion);
  const clase = publicacion.publicada ? "pastilla-positiva" : "pastilla-neutra";
  return <span className={clase}>{texto}</span>;
}

export function TablaPublicacionesDetalle({
  filas,
  orden,
  onOrden,
  onEditar,
  onEliminar,
  onNueva,
  cargandoTienda,
  errorTienda,
  tienda,
  tiendaLista,
}: {
  filas: FilaPublicacionAgrupada[];
  orden: EstadoOrden;
  onOrden: (campo: string) => void;
  onEditar: (fila: FilaPublicacionDetalle) => void;
  onEliminar: (fila: FilaPublicacionDetalle) => void;
  onNueva: () => void;
  cargandoTienda: boolean;
  errorTienda: string;
  tienda: PublicacionTiendaDetalle | null;
  tiendaLista: boolean;
}) {
  return (
    <>
      {cargandoTienda && <p>Leyendo Tienda Nube…</p>}
      {errorTienda && <p className="error">{errorTienda}</p>}
      {tiendaLista && !errorTienda && !tienda && <p>Este producto todavía no está en Tienda Nube.</p>}
      {tiendaLista && !errorTienda && tienda && !tienda.publicada && (
        <p>La ficha de Tienda Nube no está publicada.</p>
      )}
      <div className="tabla-wrap tabla-publicaciones-acotada tabla-ajusta">
        <table className="tabla-publicaciones">
          <colgroup>
            <col className="col-cuenta" />
            <col className="col-numero" />
            <col className="col-texto col-oculta-800" />
            <col className="col-estado" />
            <col className="col-pack" />
            <col className="col-monto" />
            <col className="col-pack" />
            <col className="col-pack" />
            <col className="col-monto" />
            <col className="col-monto" />
            <col className="col-relacion" />
            <col className="col-acciones" />
          </colgroup>
          <thead>
            <tr>
              <CabeceraOrden campo="cuenta" orden={orden} onOrden={onOrden}>Cuenta</CabeceraOrden>
              <CabeceraOrden campo="numero" orden={orden} onOrden={onOrden}>Número</CabeceraOrden>
              <CabeceraOrden campo="titulo" orden={orden} onOrden={onOrden} className="col-oculta-800">Título</CabeceraOrden>
              <CabeceraOrden campo="estado" orden={orden} onOrden={onOrden}>Estado</CabeceraOrden>
              <CabeceraOrden campo="pack" orden={orden} onOrden={onOrden}>Pack venta</CabeceraOrden>
              <CabeceraOrden campo="precio" orden={orden} onOrden={onOrden}>Precio publicado</CabeceraOrden>
              <CabeceraOrden campo="stock" orden={orden} onOrden={onOrden}>Stock</CabeceraOrden>
              <CabeceraOrden campo="vendido" orden={orden} onOrden={onOrden}>Vendido</CabeceraOrden>
              <CabeceraOrden campo="recibido" orden={orden} onOrden={onOrden}>Total recibido</CabeceraOrden>
              <CabeceraOrden campo="ganancia" orden={orden} onOrden={onOrden}>Ganancia</CabeceraOrden>
              <CabeceraOrden campo="relacion" orden={orden} onOrden={onOrden}>Ganancia / costo</CabeceraOrden>
              <th className="th-alta">
                <button type="button" className="boton-alta-cabecera" onClick={onNueva}>
                  + Publicación
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {filas.length === 0 && (
              <tr>
                <td colSpan={12}>No hay publicaciones.</td>
              </tr>
            )}
            {filas.map((fila) => {
              if (fila.tienda) {
                const tiendaFila = fila.tienda;
                return (
                  <tr key={fila.id} className="fila-publicacion-stock">
                    <td><span className="fecha-celeste">{fila.cuenta}</span></td>
                    <td>—</td>
                    <td className="celda-titulo col-oculta-800"><TituloTienda publicacion={tiendaFila} /></td>
                    <td><EstadoTienda publicacion={tiendaFila} /></td>
                    <td>{tiendaFila.pack > 0 ? cantidad(tiendaFila.pack) : "—"}</td>
                    <td>{tiendaFila.precio == null ? "—" : moneda(tiendaFila.precio)}</td>
                    <td>{tiendaFila.stock == null ? "—" : cantidad(tiendaFila.stock)}</td>
                    <td>{vendidoTiendaAgrupada(tiendaFila)}</td>
                    <td></td>
                    <td></td>
                    <td></td>
                    <td></td>
                  </tr>
                );
              }
              const ml = fila.ml;
              if (!ml) return null;
              return (
                <tr key={fila.id} className="fila-publicacion-stock">
                  <td><span className="fecha-celeste">{fila.cuenta}</span></td>
                  <td><NumeroCopiable numero={ml.numeroPublicacion} /></td>
                  <td className="celda-titulo col-oculta-800"><TituloPublicacion fila={ml} /></td>
                  <td><EstadoPublicacion fila={ml} /></td>
                  <td>{packDeAviso(ml)}</td>
                  <td>{precioDeAviso(ml)}</td>
                  <td>{stockDeAviso(ml)}</td>
                  <td>{vendidoDeAviso(ml)}</td>
                  <td>{recibidoDeAviso(ml)}</td>
                  <td>{gananciaDeAviso(ml)}</td>
                  <td className={ml.recibidoLeido == null || !(ml.unidadesPorPaqueteVenta > 0) ? undefined : claseRelacion(ml.relacion)}>{relacionDeAviso(ml)}</td>
                  <td className="celda-acciones">
                    <AccionesFila onEditar={() => onEditar(ml)} onEliminar={() => onEliminar(ml)} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
