import { useEffect, useMemo, useRef, useState } from "react";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { IconoCarrito, IconoClip, IconoEliminar, IconoFoto, IconoOjo } from "../components/AccionesFila";
import { ordenarFilas } from "../ordenar";
import { useOrden } from "../useOrden";
import {
  guardarNombreFactura,
  listarFacturas,
  listarPagadores,
  moneda,
  quitarCarritoDia,
  quitarFacturaDia,
  quitarFacturaGastoFabricacion,
  subirCarritoDia,
  subirFacturaDia,
  subirFacturaGastoFabricacion,
  urlCarritoDia,
  urlFacturaDia,
  urlFacturaGastoFabricacion,
  type FacturaAdjunta,
} from "../api";

const PROPIA = "propia";
const SIN_NOMBRE = new Set(["alpodox", "alp", "tienda nube", "entre los 3"]);

function dia(fecha: string): string {
  const [anio, mes, diaMes] = fecha.split("-");
  if (!anio || !mes || !diaMes) return fecha;
  return `${diaMes}/${mes}/${anio}`;
}

function origen(fila: FacturaAdjunta): string {
  if (fila.clase === "fabricacion") return "Fabricación propia";
  return fila.proveedor;
}

function valorFactura(fila: FacturaAdjunta, campo: string): unknown {
  if (campo === "fecha") return fila.fecha;
  if (campo === "origen") return origen(fila);
  if (campo === "detalle") return fila.detalle;
  if (campo === "aNombreDe") return fila.aNombreDe;
  if (campo === "total") return fila.total;
  return null;
}

function url(fila: FacturaAdjunta): string {
  if (fila.clase === "compra") return urlFacturaDia(fila.proveedor, fila.fecha);
  return urlFacturaGastoFabricacion(fila.id);
}

function Carrito({
  subiendo,
  tiene,
  href,
  nombre,
  onElegir,
  onQuitar,
}: {
  subiendo: boolean;
  tiene: boolean;
  href: string;
  nombre: string | null;
  onElegir: (archivo: File | undefined) => void;
  onQuitar: () => void;
}) {
  const archivo = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={archivo}
        type="file"
        accept="image/*"
        hidden
        onChange={(evento) => {
          onElegir(evento.target.files?.[0]);
          evento.target.value = "";
        }}
      />
      <button
        type="button"
        className="texto icono"
        disabled={subiendo}
        aria-label={tiene ? "Reemplazar carrito" : "Carrito"}
        title={subiendo ? "Subiendo…" : tiene ? "Reemplazar carrito" : "Carrito"}
        onClick={() => {
          if (tiene && !window.confirm("Ya hay una foto del carrito. ¿Reemplazarla?")) return;
          archivo.current?.click();
        }}
      >
        <IconoCarrito />
      </button>
      {tiene && (
        <>
          <a className="texto icono enlace" href={href} target="_blank" rel="noreferrer" aria-label="Ver carrito" title={nombre ?? "Ver carrito"}>
            <IconoFoto />
          </a>
          <button type="button" className="texto icono" aria-label="Quitar carrito" title="Quitar carrito" onClick={onQuitar}>
            <IconoEliminar />
          </button>
        </>
      )}
    </>
  );
}

function AdjuntarCompra({
  subiendo,
  tiene,
  onElegir,
}: {
  subiendo: boolean;
  tiene: boolean;
  onElegir: (archivo: File | undefined) => void;
}) {
  const factura = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={factura}
        type="file"
        accept="application/pdf,image/*"
        hidden
        onChange={(evento) => {
          onElegir(evento.target.files?.[0]);
          evento.target.value = "";
        }}
      />
      <button
        type="button"
        className="texto icono"
        disabled={subiendo}
        aria-label={tiene ? "Reemplazar factura" : "Adjuntar"}
        title={subiendo ? "Subiendo…" : tiene ? "Reemplazar factura" : "Adjuntar"}
        onClick={() => {
          if (tiene && !window.confirm("Ya hay una factura. ¿Reemplazarla?")) return;
          factura.current?.click();
        }}
      >
        <IconoClip />
      </button>
    </>
  );
}

export function Facturas() {
  const [filas, setFilas] = useState<FacturaAdjunta[]>([]);
  const [personas, setPersonas] = useState<string[]>([]);
  const [filtro, setFiltro] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [subiendoId, setSubiendoId] = useState<string | null>(null);
  const [subiendoCarrito, setSubiendoCarrito] = useState<string | null>(null);
  const { orden, alternar } = useOrden();

  function cargar() {
    setError("");
    listarFacturas()
      .then((facturas) => {
        setFilas(facturas);
      })
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer las facturas."));
  }

  useEffect(() => {
    cargar();
    listarPagadores()
      .then((lista) => setPersonas(lista.map((item) => item.nombre).filter((nombre) => !SIN_NOMBRE.has(nombre.toLowerCase()))))
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo leer el catálogo de pagadores."));
  }, []);

  const proveedores = useMemo(() => {
    const nombres = new Set(filas.filter((fila) => fila.clase === "compra").map((fila) => fila.proveedor));
    return [...nombres].sort((a, b) => a.localeCompare(b, "es"));
  }, [filas]);

  const visibles = useMemo(() => {
    return filas.filter((fila) => {
      if (filtro === PROPIA) return fila.clase === "fabricacion";
      if (filtro) return fila.proveedor === filtro;
      return true;
    });
  }, [filas, filtro]);
  const ordenadas = useMemo(() => ordenarFilas(visibles, orden, valorFactura), [visibles, orden]);

  async function adjuntar(fila: FacturaAdjunta, archivo: File | undefined) {
    if (!archivo) return;
    setError("");
    setOk("");
    setSubiendoId(fila.id);
    try {
      if (fila.clase === "compra") await subirFacturaDia(fila.proveedor, fila.fecha, archivo);
      else await subirFacturaGastoFabricacion(fila.id, archivo);
      setOk("Adjuntada correctamente.");
      cargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo adjuntar.");
    } finally {
      setSubiendoId(null);
    }
  }

  async function adjuntarCarrito(fila: FacturaAdjunta, archivo: File | undefined) {
    if (!archivo || fila.clase !== "compra") return;
    setError("");
    setOk("");
    setSubiendoCarrito(fila.id);
    try {
      await subirCarritoDia(fila.proveedor, fila.fecha, archivo);
      setOk("Foto del carrito adjuntada.");
      cargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo adjuntar la foto del carrito.");
    } finally {
      setSubiendoCarrito(null);
    }
  }

  async function quitarCarrito(fila: FacturaAdjunta) {
    if (!window.confirm("¿Quitar la foto del carrito?")) return;
    setError("");
    setOk("");
    try {
      await quitarCarritoDia(fila.proveedor, fila.fecha);
      cargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo quitar la foto del carrito.");
    }
  }

  async function quitar(fila: FacturaAdjunta) {
    if (!window.confirm(`¿Quitar la factura de "${fila.detalle}"?`)) return;
    setError("");
    setOk("");
    try {
      if (fila.clase === "compra") await quitarFacturaDia(fila.proveedor, fila.fecha);
      else await quitarFacturaGastoFabricacion(fila.id);
      cargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo quitar la factura.");
    }
  }

  return (
    <section className="pantalla lista-facturas">
      <header className="encabezado">
        <div>
          <h1>Facturas</h1>
          <p>Cada compra de un proveedor, para adjuntar su factura, y los comprobantes de fabricación.</p>
        </div>
      </header>
      {error && <p className="error">{error}</p>}
      {ok && <p className="ok">{ok}</p>}
      <div className="filtros">
        <label>
          Origen
          <select value={filtro} onChange={(evento) => setFiltro(evento.target.value)}>
            <option value="">Todos</option>
            <option value={PROPIA}>Fabricación propia</option>
            {proveedores.map((nombre) => (
              <option key={nombre} value={nombre}>{nombre}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="tabla-wrap solo-escritorio">
        <table>
          <thead>
            <tr>
              <CabeceraOrden campo="fecha" orden={orden} onOrden={alternar}>Fecha</CabeceraOrden>
              <CabeceraOrden campo="origen" orden={orden} onOrden={alternar}>Origen</CabeceraOrden>
              <CabeceraOrden campo="detalle" orden={orden} onOrden={alternar}>Detalle</CabeceraOrden>
              <CabeceraOrden campo="aNombreDe" orden={orden} onOrden={alternar}>A nombre de</CabeceraOrden>
              <CabeceraOrden campo="total" orden={orden} onOrden={alternar}>Total</CabeceraOrden>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {ordenadas.length === 0 && (
              <tr>
                <td colSpan={6}>{filtro === PROPIA ? "No hay facturas para este filtro." : "No hay compras para este filtro."}</td>
              </tr>
            )}
            {ordenadas.map((fila) => (
              <tr key={`${fila.clase}-${fila.id}`}>
                <td>{dia(fila.fecha)}</td>
                <td>{origen(fila)}</td>
                <td>{fila.detalle}</td>
                <td>
                  <select
                    className="nombre-factura"
                    aria-label="A nombre de"
                    value={fila.aNombreDe ?? ""}
                    onChange={(evento) => {
                      const valor = evento.target.value;
                      setError("");
                      setOk("");
                      guardarNombreFactura(fila, valor)
                        .then(() => setFilas((lista) => lista.map((item) => (
                          item.clase === fila.clase && item.id === fila.id ? { ...item, aNombreDe: valor || null } : item
                        ))))
                        .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo guardar a nombre de quién es la factura."));
                    }}
                  >
                    <option value=""></option>
                    {personas.map((nombre) => (
                      <option key={nombre} value={nombre}>{nombre}</option>
                    ))}
                  </select>
                </td>
                <td>{moneda(fila.total)}</td>
                <td>
                  <div className="factura-dia">
                    <span className="factura-grupo">
                      <AdjuntarCompra subiendo={subiendoId === fila.id} tiene={fila.tieneFactura} onElegir={(archivo) => void adjuntar(fila, archivo)} />
                      {fila.tieneFactura && (
                        <>
                          <a className="texto icono enlace" href={url(fila)} target="_blank" rel="noreferrer" aria-label="Ver" title={fila.nombreFactura ?? "Ver"}>
                            <IconoOjo />
                          </a>
                          <button type="button" className="texto icono" aria-label="Quitar" title="Quitar" onClick={() => void quitar(fila)}>
                            <IconoEliminar />
                          </button>
                        </>
                      )}
                    </span>
                    {fila.clase === "compra" && (
                      <span className="factura-grupo">
                        <Carrito
                          subiendo={subiendoCarrito === fila.id}
                          tiene={fila.tieneCarrito}
                          href={urlCarritoDia(fila.proveedor, fila.fecha)}
                          nombre={fila.nombreCarrito}
                          onElegir={(archivo) => void adjuntarCarrito(fila, archivo)}
                          onQuitar={() => void quitarCarrito(fila)}
                        />
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="tarjetas-registros">
        {ordenadas.length === 0 && <p>{filtro === PROPIA ? "No hay facturas para este filtro." : "No hay compras para este filtro."}</p>}
        {ordenadas.map((fila) => (
          <article key={`${fila.clase}-${fila.id}`} className="tarjeta-registro con-titulo">
            <div className="tarjeta-titulo">
              <span>Detalle</span>
              <strong>{fila.detalle}</strong>
            </div>
            <div className="tarjeta-columnas">
              <dl>
                <div>
                  <dt>Fecha</dt>
                  <dd className="fecha-celeste">{dia(fila.fecha)}</dd>
                </div>
                <div>
                  <dt>Origen</dt>
                  <dd>{origen(fila)}</dd>
                </div>
              </dl>
              <dl>
                <div>
                  <dt>A nombre de</dt>
                  <dd>
                    <select
                      className="nombre-factura"
                      aria-label="A nombre de"
                      value={fila.aNombreDe ?? ""}
                      onChange={(evento) => {
                        const valor = evento.target.value;
                        setError("");
                        setOk("");
                        guardarNombreFactura(fila, valor)
                          .then(() => setFilas((lista) => lista.map((item) => (
                            item.clase === fila.clase && item.id === fila.id ? { ...item, aNombreDe: valor || null } : item
                          ))))
                          .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo guardar a nombre de quién es la factura."));
                      }}
                    >
                      <option value=""></option>
                      {personas.map((nombre) => (
                        <option key={nombre} value={nombre}>{nombre}</option>
                      ))}
                    </select>
                  </dd>
                </div>
                <div>
                  <dt>Total</dt>
                  <dd className="pastilla-positiva">{moneda(fila.total)}</dd>
                </div>
              </dl>
            </div>
            <div className="factura-dia">
              <span className="factura-grupo">
                <AdjuntarCompra subiendo={subiendoId === fila.id} tiene={fila.tieneFactura} onElegir={(archivo) => void adjuntar(fila, archivo)} />
                {fila.tieneFactura && (
                  <>
                    <a className="texto icono enlace" href={url(fila)} target="_blank" rel="noreferrer" aria-label="Ver" title={fila.nombreFactura ?? "Ver"}>
                      <IconoOjo />
                    </a>
                    <button type="button" className="texto icono" aria-label="Quitar" title="Quitar" onClick={() => void quitar(fila)}>
                      <IconoEliminar />
                    </button>
                  </>
                )}
              </span>
              {fila.clase === "compra" && (
                <span className="factura-grupo">
                  <Carrito
                    subiendo={subiendoCarrito === fila.id}
                    tiene={fila.tieneCarrito}
                    href={urlCarritoDia(fila.proveedor, fila.fecha)}
                    nombre={fila.nombreCarrito}
                    onElegir={(archivo) => void adjuntarCarrito(fila, archivo)}
                    onQuitar={() => void quitarCarrito(fila)}
                  />
                </span>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
