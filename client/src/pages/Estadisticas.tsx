import { useEffect, useMemo, useState } from "react";
import {
  moneda,
  obtenerEstadisticas,
  type CuentaResultado,
  type Estadisticas as Datos,
  type FilaCuentaResultado,
  type OrigenProducto,
  type VentaResultado,
} from "../api";
import { ayudaKpi } from "../ayudaKpis";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { EtiquetaKpi } from "../components/EtiquetaKpi";
import { ordenarFilas } from "../ordenar";
import { useOrden } from "../useOrden";

function valorCuenta(fila: FilaCuentaResultado, campo: string): unknown {
  if (campo === "cuenta") return fila.cuenta;
  if (campo === "vendido") return fila.vendido;
  if (campo === "comision") return fila.comision;
  if (campo === "envio") return fila.envio;
  if (campo === "publicidad") return fila.publicidadYOtros;
  if (campo === "mercaderia") return fila.costoMercaderia;
  if (campo === "queda") return fila.queda;
  return null;
}

function valorVenta(fila: VentaResultado, campo: string): unknown {
  if (campo === "fecha") return fila.fecha;
  if (campo === "cuenta") return fila.cuenta;
  if (campo === "producto") return fila.producto;
  if (campo === "vendido") return fila.vendido;
  if (campo === "comision") return fila.comision;
  if (campo === "envio") return fila.envio;
  if (campo === "neto") return fila.neto;
  return null;
}

type Periodo = "este-mes" | "mes-anterior" | "rango";
type CuentaFiltro = "todas" | CuentaResultado;

function hoyLocal(): Date {
  return new Date();
}

function isoDia(fecha: Date): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

function rangoDe(periodo: Periodo, desde: string, hasta: string): { desde: string; hasta: string } {
  const ahora = hoyLocal();
  if (periodo === "este-mes") {
    return {
      desde: isoDia(new Date(ahora.getFullYear(), ahora.getMonth(), 1)),
      hasta: isoDia(ahora),
    };
  }
  if (periodo === "mes-anterior") {
    const inicio = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
    const fin = new Date(ahora.getFullYear(), ahora.getMonth(), 0);
    return { desde: isoDia(inicio), hasta: isoDia(fin) };
  }
  return { desde, hasta };
}

function plata(valor: number | null): string {
  return valor == null ? "—" : moneda(valor);
}

function hrefProducto(origen: OrigenProducto | null, productoId: string | null): string | null {
  if (!productoId || !origen) return null;
  const base = `/producto/${encodeURIComponent(productoId)}`;
  return origen === "fabricacion" ? `${base}/fabricacion` : base;
}

export function Estadisticas() {
  const inicial = rangoDe("este-mes", "", "");
  const [periodo, setPeriodo] = useState<Periodo>("este-mes");
  const [desde, setDesde] = useState(inicial.desde);
  const [hasta, setHasta] = useState(inicial.hasta);
  const [cuenta, setCuenta] = useState<CuentaFiltro>("todas");
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const ordenCuentas = useOrden();
  const ordenVentas = useOrden();

  const rango = useMemo(() => rangoDe(periodo, desde, hasta), [periodo, desde, hasta]);
  const cuentasOrdenadas = useMemo(
    () => ordenarFilas(datos?.cuentas ?? [], ordenCuentas.orden, valorCuenta),
    [datos, ordenCuentas.orden],
  );
  const ventasOrdenadas = useMemo(
    () => ordenarFilas(datos?.ventas ?? [], ordenVentas.orden, valorVenta),
    [datos, ordenVentas.orden],
  );

  async function cargar() {
    if (!rango.desde || !rango.hasta || rango.desde > rango.hasta) {
      setError("El período tiene que ser un rango de fechas.");
      return;
    }
    setCargando(true);
    setError("");
    try {
      setDatos(await obtenerEstadisticas({ desde: rango.desde, hasta: rango.hasta, cuenta }));
    } catch (causa: unknown) {
      setDatos(null);
      setError(causa instanceof Error ? causa.message : "No se pudo leer el resultado de las ventas.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    void cargar();
  }, [rango.desde, rango.hasta, cuenta]);

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Estadísticas</h1>
          <p>
            Resultado de las ventas del período en Alpodox, ALP y Tienda Nube.
            Al abrir o recargar, se leen los pedidos pagados, la comisión, el envío a cargo nuestro y los cargos de la plataforma.
            Los gastos del negocio salen de Gastos, sin volver a contar la mercadería.
          </p>
        </div>
        <button type="button" className="boton" disabled={cargando} onClick={() => void cargar()}>
          {cargando ? "Leyendo…" : "Recargar"}
        </button>
      </header>

      <div className="filtros filtros-resultado">
        <label>
          Período
          <select value={periodo} onChange={(evento) => setPeriodo(evento.target.value as Periodo)}>
            <option value="este-mes">Este mes</option>
            <option value="mes-anterior">El mes anterior</option>
            <option value="rango">Rango de fechas</option>
          </select>
        </label>
        {periodo === "rango" && (
          <>
            <label>
              Desde
              <input type="date" value={desde} onChange={(evento) => setDesde(evento.target.value)} />
            </label>
            <label>
              Hasta
              <input type="date" value={hasta} onChange={(evento) => setHasta(evento.target.value)} />
            </label>
          </>
        )}
        <label>
          Cuenta
          <select value={cuenta} onChange={(evento) => setCuenta(evento.target.value as CuentaFiltro)}>
            <option value="todas">Las tres</option>
            <option value="Alpodox">Alpodox</option>
            <option value="ALP">ALP</option>
            <option value="Tienda Nube">Tienda Nube</option>
          </select>
        </label>
      </div>

      <div className="cuerpo">
        {cargando && <p>Leyendo las ventas del período…</p>}
        {error && <p className="error">{error}</p>}
        {datos && (
          <>
            <div className="resumen resumen-resultado">
              <article>
                <EtiquetaKpi nombre="Vendido" ayuda={ayudaKpi.vendidoPeriodo} />
                <strong>{plata(datos.vendido)}</strong>
              </article>
              <article>
                <EtiquetaKpi nombre="Comisión" ayuda={ayudaKpi.comision} />
                <strong>{plata(datos.comision)}</strong>
              </article>
              <article>
                <EtiquetaKpi nombre="Envío a cargo nuestro" ayuda={ayudaKpi.envioNuestro} />
                <strong>{plata(datos.envio)}</strong>
              </article>
              <article>
                <EtiquetaKpi nombre="Publicidad y otros cargos" ayuda={ayudaKpi.publicidad} />
                <strong>{plata(datos.publicidadYOtros)}</strong>
              </article>
              <article>
                <EtiquetaKpi nombre="Costo de la mercadería" ayuda={ayudaKpi.costoMercaderia} />
                <strong>{plata(datos.costoMercaderia)}</strong>
              </article>
              <article>
                <EtiquetaKpi nombre="Gastos del negocio" ayuda={ayudaKpi.gastosNegocio} />
                <strong>{moneda(datos.gastosNegocio)}</strong>
              </article>
              <article>
                <EtiquetaKpi nombre="Queda" ayuda={ayudaKpi.queda} />
                <strong>{plata(datos.queda)}</strong>
              </article>
            </div>

            {datos.avisos.length > 0 && (
              <div className="avisos">
                <article>
                  <h2>Cuentas incompletas</h2>
                  <ul>
                    {datos.avisos.map((aviso) => <li key={aviso}>{aviso}</li>)}
                  </ul>
                </article>
              </div>
            )}

            <div className="barra-grilla">
              <h2>Por cuenta</h2>
            </div>
            <div className="tabla-wrap tabla-ajusta acotada">
              <table>
                <thead>
                  <tr>
                    <CabeceraOrden campo="cuenta" orden={ordenCuentas.orden} onOrden={ordenCuentas.alternar}>Cuenta</CabeceraOrden>
                    <CabeceraOrden campo="vendido" orden={ordenCuentas.orden} onOrden={ordenCuentas.alternar}>Vendido</CabeceraOrden>
                    <CabeceraOrden campo="comision" orden={ordenCuentas.orden} onOrden={ordenCuentas.alternar}>Comisión</CabeceraOrden>
                    <CabeceraOrden campo="envio" orden={ordenCuentas.orden} onOrden={ordenCuentas.alternar}>Envío</CabeceraOrden>
                    <CabeceraOrden campo="publicidad" orden={ordenCuentas.orden} onOrden={ordenCuentas.alternar}>Publicidad y otros</CabeceraOrden>
                    <CabeceraOrden campo="mercaderia" orden={ordenCuentas.orden} onOrden={ordenCuentas.alternar}>Mercadería</CabeceraOrden>
                    <CabeceraOrden campo="queda" orden={ordenCuentas.orden} onOrden={ordenCuentas.alternar}>Queda</CabeceraOrden>
                  </tr>
                </thead>
                <tbody>
                  {cuentasOrdenadas.map((fila) => (
                    <tr key={fila.cuenta}>
                      <td>
                        {fila.cuenta}
                        {fila.motivo ? ` · ${fila.motivo}` : ""}
                      </td>
                      <td>{plata(fila.vendido)}</td>
                      <td>{fila.cuenta === "Tienda Nube" && fila.vendido != null ? "No se lee" : plata(fila.comision)}</td>
                      <td>{plata(fila.envio)}</td>
                      <td>{plata(fila.publicidadYOtros)}</td>
                      <td>{plata(fila.costoMercaderia)}</td>
                      <td>{plata(fila.queda)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="barra-grilla">
              <h2>Ventas</h2>
            </div>
            {datos.ventas.length === 0 ? (
              <p>{datos.completo ? "No hay ventas pagadas en este período." : "Todavía no se pudieron leer todas las ventas de este período."}</p>
            ) : (
              <div className="tabla-wrap tabla-ajusta acotada">
                <table>
                  <thead>
                    <tr>
                      <CabeceraOrden campo="fecha" orden={ordenVentas.orden} onOrden={ordenVentas.alternar}>Fecha</CabeceraOrden>
                      <CabeceraOrden campo="cuenta" orden={ordenVentas.orden} onOrden={ordenVentas.alternar}>Cuenta</CabeceraOrden>
                      <CabeceraOrden campo="producto" orden={ordenVentas.orden} onOrden={ordenVentas.alternar}>Producto</CabeceraOrden>
                      <CabeceraOrden campo="vendido" orden={ordenVentas.orden} onOrden={ordenVentas.alternar}>Vendido</CabeceraOrden>
                      <CabeceraOrden campo="comision" orden={ordenVentas.orden} onOrden={ordenVentas.alternar}>Comisión</CabeceraOrden>
                      <CabeceraOrden campo="envio" orden={ordenVentas.orden} onOrden={ordenVentas.alternar}>Envío</CabeceraOrden>
                      <CabeceraOrden campo="neto" orden={ordenVentas.orden} onOrden={ordenVentas.alternar}>Neto</CabeceraOrden>
                    </tr>
                  </thead>
                  <tbody>
                    {ventasOrdenadas.map((venta) => {
                      const href = hrefProducto(venta.origen, venta.productoId);
                      return (
                        <tr key={venta.id}>
                          <td>{venta.fecha}</td>
                          <td>{venta.cuenta}</td>
                          <td>
                            {href ? <a href={href}>{venta.producto}</a> : venta.producto}
                            {venta.sinCargar ? " · No está cargada" : ""}
                          </td>
                          <td>{moneda(venta.vendido)}</td>
                          <td>{venta.comision == null ? "No se lee" : moneda(venta.comision)}</td>
                          <td>{plata(venta.envio)}</td>
                          <td>{plata(venta.neto)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
