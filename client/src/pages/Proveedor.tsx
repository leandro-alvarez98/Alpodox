import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { SelectorProveedor } from "../components/SelectorProveedor";
import {
  actualizarCompra,
  cantidad,
  compraVacia,
  eliminarCompra,
  guardarEnvioCompra,
  moneda,
  obtenerProveedor,
  quitarFacturaDia,
  subirFacturaDia,
  urlFacturaDia,
  type CompraForm,
  type FilaCompraProveedor,
  type VistaProveedor,
} from "../api";

function dia(fecha: string): string {
  const [anio, mes, diaMes] = fecha.split("-");
  if (!anio || !mes || !diaMes) return fecha;
  return `${diaMes}/${mes}/${anio}`;
}

function celda(valor: number | null, comoMoneda = false): string {
  if (valor === null) return "";
  return comoMoneda ? moneda(valor) : cantidad(valor);
}

export function Proveedor({ nombre }: { nombre: string }) {
  const [datos, setDatos] = useState<VistaProveedor | null>(null);
  const [error, setError] = useState("");
  const [compra, setCompra] = useState<CompraForm>(compraVacia());
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [envios, setEnvios] = useState<Record<string, string>>({});
  const [descuentos, setDescuentos] = useState<Record<string, string>>({});
  const [guardandoEnvio, setGuardandoEnvio] = useState<string | null>(null);
  const [subiendoFactura, setSubiendoFactura] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const aplicar = useCallback((vista: VistaProveedor) => {
    setDatos(vista);
    setEnvios(Object.fromEntries(vista.bloques.map((bloque) => [bloque.fecha, bloque.envio ? String(bloque.envio) : ""])));
    setDescuentos(Object.fromEntries(vista.bloques.map((bloque) => [bloque.fecha, bloque.descuento ? String(bloque.descuento) : ""])));
  }, []);

  const recargar = useCallback(() => {
    obtenerProveedor(nombre)
      .then(aplicar)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo cargar."));
  }, [nombre, aplicar]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  function abrirEditar(fila: FilaCompraProveedor) {
    setEditandoId(fila.compraId);
    setCompra({
      fecha: fila.fecha,
      proveedor: nombre,
      unidadesPorPaquete: String(fila.unidadesPorPaquete),
      cantidadPaquetes: String(fila.cantidadPaquetes),
      costoPorPaquete: String(fila.costoPorPaquete),
    });
    dialog.current?.showModal();
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!editandoId) return;
    setError("");
    setGuardando(true);
    try {
      await actualizarCompra(editandoId, compra);
      setEditandoId(null);
      setCompra(compraVacia());
      dialog.current?.close();
      recargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar la compra.");
    } finally {
      setGuardando(false);
    }
  }

  async function guardarEnvio(fecha: string, evento: FormEvent) {
    evento.preventDefault();
    setError("");
    setGuardandoEnvio(fecha);
    try {
      const vista = await guardarEnvioCompra(nombre, fecha, envios[fecha] ?? "", descuentos[fecha] ?? "");
      aplicar(vista);
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar el envío.");
    } finally {
      setGuardandoEnvio(null);
    }
  }

  async function adjuntarFactura(fecha: string, archivo: File | undefined) {
    if (!archivo) return;
    setError("");
    setSubiendoFactura(fecha);
    try {
      await subirFacturaDia(nombre, fecha, archivo);
      recargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar la factura.");
    } finally {
      setSubiendoFactura(null);
    }
  }

  function pedirQuitarFactura(fecha: string) {
    if (!window.confirm("¿Quitar la factura de esta compra?")) return;
    setError("");
    quitarFacturaDia(nombre, fecha)
      .then(() => recargar())
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo quitar la factura."));
  }

  function pedirEliminar(fila: FilaCompraProveedor) {
    if (!window.confirm("¿Eliminar esta compra?")) return;
    setError("");
    eliminarCompra(fila.compraId)
      .then(() => recargar())
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo eliminar la compra."));
  }

  if (!datos && !error) return <p>Cargando…</p>;
  if (error && !datos) return <p className="error">{error}</p>;
  if (!datos) return null;

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Compras en {datos.proveedor}</h1>
          <p>Cada bloque es una fecha de compra. El total gastado suma el costo de los paquetes, resta el descuento del día y suma el envío. Ninguno de los dos se reparte en el costo de cada producto. La rentabilidad y las publicaciones están en el detalle de cada producto.</p>
        </div>
        <a className="secundario enlace" href="/proveedores">Volver</a>
      </header>

      <div className="resumen resumen-chico">
        <article>
          <span>Compras registradas</span>
          <strong>{cantidad(datos.cantidadCompras)}</strong>
        </article>
        <article>
          <span>Total invertido</span>
          <strong>{moneda(datos.totalInvertido)}</strong>
        </article>
      </div>
      <p className="nota">Suma del costo de los paquetes, menos los descuentos y más los envíos de cada fecha. El costo por unidad del producto no incluye el envío ni el descuento.</p>

      <div className="cuerpo">
      {error && <p className="error">{error}</p>}
      {datos.bloques.length === 0 && <p className="vacio">No hay compras de este proveedor.</p>}

      {datos.bloques.map((bloque) => (
        <article key={bloque.fecha}>
          <h2>
            Compra del {dia(bloque.fecha)} en {datos.proveedor}
            <span className="total-dia"> · total gastado = {moneda(bloque.total)}</span>
          </h2>
          <form className="envio-dia" onSubmit={(evento) => void guardarEnvio(bloque.fecha, evento)}>
            <label>
              Envío del día
              <input
                inputMode="decimal"
                value={envios[bloque.fecha] ?? ""}
                placeholder="0"
                onChange={(evento) => setEnvios({ ...envios, [bloque.fecha]: evento.target.value })}
              />
            </label>
            <label>
              Descuento del día
              <input
                inputMode="decimal"
                value={descuentos[bloque.fecha] ?? ""}
                placeholder="0"
                onChange={(evento) => setDescuentos({ ...descuentos, [bloque.fecha]: evento.target.value })}
              />
            </label>
            <button type="submit" className="texto" disabled={guardandoEnvio === bloque.fecha}>
              {guardandoEnvio === bloque.fecha ? "Guardando…" : "Guardar"}
            </button>
            <FacturaDia
              proveedor={datos.proveedor}
              fecha={bloque.fecha}
              tieneFactura={bloque.tieneFactura}
              nombreFactura={bloque.nombreFactura}
              subiendo={subiendoFactura === bloque.fecha}
              onAdjuntar={(archivo) => void adjuntarFactura(bloque.fecha, archivo)}
              onQuitar={() => pedirQuitarFactura(bloque.fecha)}
            />
          </form>
          <div className="tabla-wrap acotada">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Producto</th>
                  <th>Detalle</th>
                  <th>Unidades x paquete</th>
                  <th>Paquetes</th>
                  <th>Costo x paquete</th>
                  <th>Costo total paquetes</th>
                  <th>Unidades totales</th>
                  <th>Costo x unidad</th>
                  <th>Paquetes a vender</th>
                  <th>Unidades x pack venta</th>
                  <th>Costo base x pack</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {bloque.filas.map((fila) => (
                  <Fila
                    key={fila.compraId}
                    fila={fila}
                    onEditar={() => abrirEditar(fila)}
                    onEliminar={() => pedirEliminar(fila)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </article>
      ))}
      </div>

      <dialog ref={dialog} className="modal" onClick={(evento) => { if (evento.target === dialog.current) dialog.current?.close(); }}>
        <form className="formulario modal-contenido" onSubmit={enviar}>
          <fieldset>
            <legend>Editar compra</legend>
            <div className="grilla">
              <label>
                Fecha
                <input type="date" value={compra.fecha} onChange={(evento) => setCompra({ ...compra, fecha: evento.target.value })} required />
              </label>
              <SelectorProveedor value={compra.proveedor} onChange={(proveedor) => setCompra({ ...compra, proveedor })} />
              <label>
                Unidades por paquete
                <input inputMode="decimal" value={compra.unidadesPorPaquete} onChange={(evento) => setCompra({ ...compra, unidadesPorPaquete: evento.target.value })} required />
              </label>
              <label>
                Cantidad de paquetes
                <input inputMode="decimal" value={compra.cantidadPaquetes} onChange={(evento) => setCompra({ ...compra, cantidadPaquetes: evento.target.value })} required />
              </label>
              <label>
                Costo por paquete
                <input inputMode="decimal" value={compra.costoPorPaquete} onChange={(evento) => setCompra({ ...compra, costoPorPaquete: evento.target.value })} required />
              </label>
            </div>
          </fieldset>
          <div className="acciones">
            <button className="boton" type="submit" disabled={guardando}>{guardando ? "Guardando…" : "Guardar cambios"}</button>
            <button
              type="button"
              className="secundario"
              onClick={() => {
                setEditandoId(null);
                setCompra(compraVacia());
                dialog.current?.close();
              }}
            >
              Cerrar
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}

function FacturaDia({
  proveedor,
  fecha,
  tieneFactura,
  nombreFactura,
  subiendo,
  onAdjuntar,
  onQuitar,
}: {
  proveedor: string;
  fecha: string;
  tieneFactura: boolean;
  nombreFactura: string | null;
  subiendo: boolean;
  onAdjuntar: (archivo: File | undefined) => void;
  onQuitar: () => void;
}) {
  const factura = useRef<HTMLInputElement>(null);
  return (
    <div className="factura-dia">
      <input
        ref={factura}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        hidden
        onChange={(evento) => {
          onAdjuntar(evento.target.files?.[0]);
          evento.target.value = "";
        }}
      />
      <button type="button" className="texto" disabled={subiendo} onClick={() => factura.current?.click()}>
        {subiendo ? "Subiendo…" : "Adjuntar factura"}
      </button>
      {tieneFactura && (
        <>
          <a className="texto enlace" href={urlFacturaDia(proveedor, fecha)} target="_blank" rel="noreferrer" title={nombreFactura ?? undefined}>
            Ver
          </a>
          <button type="button" className="texto" onClick={onQuitar}>Quitar</button>
        </>
      )}
    </div>
  );
}

function Fila({
  fila,
  onEditar,
  onEliminar,
}: {
  fila: FilaCompraProveedor;
  onEditar: () => void;
  onEliminar: () => void;
}) {
  return (
    <tr>
      <td>{dia(fila.fecha)}</td>
      <td>
        <a className="enlace" href={`/producto/${fila.productoId}`} onClick={(evento) => evento.stopPropagation()}>
          {fila.nombre}
        </a>
      </td>
      <td>{fila.detalle}</td>
      <td>{cantidad(fila.unidadesPorPaquete)}</td>
      <td>{cantidad(fila.cantidadPaquetes)}</td>
      <td>{moneda(fila.costoPorPaquete)}</td>
      <td>{moneda(fila.costoTotal)}</td>
      <td>{cantidad(fila.unidadesTotales)}</td>
      <td>{moneda(fila.costoPorUnidad)}</td>
      <td>{celda(fila.paquetesPosibles)}</td>
      <td>{celda(fila.unidadesPorPaqueteVenta)}</td>
      <td>{celda(fila.costoBase, true)}</td>
      <td>
        <button type="button" className="texto" onClick={onEditar}>Editar</button>
        <button type="button" className="texto" onClick={onEliminar}>Eliminar</button>
      </td>
    </tr>
  );
}