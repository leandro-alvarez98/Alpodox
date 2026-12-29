import { useEffect, useState } from "react";
import {
  descargarEtiquetasDia,
  obtenerVentasDia,
  type FalloEtiquetaDia,
  type OrigenProducto,
  type VentaDia,
  type VentasDia as Datos,
} from "../api";
import { ayudaKpi } from "../ayudaKpis";
import { EtiquetaKpi } from "../components/EtiquetaKpi";

function hrefProducto(origen: OrigenProducto | null, productoId: string | null): string | null {
  if (!productoId || !origen) return null;
  const base = `/producto/${encodeURIComponent(productoId)}`;
  return origen === "fabricacion" ? `${base}/fabricacion` : base;
}

function textoEnvio(venta: VentaDia): string {
  return venta.envio ?? "No se pudo leer";
}

function textoCuando(venta: VentaDia, hoy: string): string {
  if (!venta.fecha || venta.fecha === hoy) return venta.hora;
  const [anio, mes, dia] = venta.fecha.split("-");
  if (!anio || !mes || !dia) return venta.hora;
  return `${dia}/${mes} ${venta.hora}`.trim();
}

function notas(venta: VentaDia): string[] {
  const lista: string[] = [];
  if (venta.full) lista.push("Full");
  if (venta.sinCargar) lista.push("No está cargada");
  if (venta.etiqueta) lista.push(venta.etiqueta);
  return lista;
}

function aplicarFallos(datos: Datos, fallos: FalloEtiquetaDia[]): Datos {
  if (fallos.length === 0) return datos;
  return {
    ...datos,
    ventas: datos.ventas.map((venta) => {
      const fallo = fallos.find((item) => item.clave === venta.claveEtiqueta);
      return fallo ? { ...venta, etiqueta: fallo.motivo } : venta;
    }),
  };
}

function NombreProducto({ venta }: { venta: VentaDia }) {
  const href = hrefProducto(venta.origen, venta.productoId);
  return href ? <a href={href}>{venta.producto}</a> : <>{venta.producto}</>;
}

function FotoProducto({ venta }: { venta: VentaDia }) {
  return venta.imagen
    ? <img className="foto" src={`/imagenes/${venta.imagen}`} alt="" />
    : <span className="sin-foto">Sin foto</span>;
}

export function VentasDia() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [avisoDescarga, setAvisoDescarga] = useState("");
  const [cargando, setCargando] = useState(true);
  const [bajando, setBajando] = useState(false);

  async function cargar() {
    setCargando(true);
    setError("");
    try {
      setDatos(await obtenerVentasDia());
    } catch (causa: unknown) {
      setDatos(null);
      setError(causa instanceof Error ? causa.message : "No se pudieron leer las ventas del día.");
    } finally {
      setCargando(false);
    }
  }

  async function bajarEtiquetas() {
    setBajando(true);
    setError("");
    setAvisoDescarga("");
    try {
      const resultado = await descargarEtiquetasDia();
      setDatos((actual) => actual ? aplicarFallos(actual, resultado.fallos) : actual);
      if (resultado.avisos.length > 0) {
        setAvisoDescarga(`Se bajaron ${resultado.cantidad} etiquetas. ${resultado.avisos.join(" ")}`);
      } else {
        setAvisoDescarga(`Se bajaron ${resultado.cantidad} etiquetas, ya recortadas.`);
      }
    } catch (causa: unknown) {
      const fallos = causa && typeof causa === "object" && "fallos" in causa
        ? (causa as { fallos?: FalloEtiquetaDia[] }).fallos ?? []
        : [];
      setDatos((actual) => actual ? aplicarFallos(actual, fallos) : actual);
      setError(causa instanceof Error ? causa.message : "No se pudieron bajar las etiquetas del día.");
    } finally {
      setBajando(false);
    }
  }

  useEffect(() => {
    void cargar();
  }, []);

  return (
    <section className="pantalla pantalla-ventas">
      <header className="encabezado">
        <div>
          <h1>Ventas del día</h1>
          <p>
            Ventas pagadas de hoy y las de días anteriores que siguen pendientes de despacho, en Alpodox, ALP y Tienda Nube, con el estado del envío.
            Sirve para preparar los pedidos desde un solo lugar.
          </p>
        </div>
        {datos && (
          <div className="resumen">
            <article>
              <EtiquetaKpi nombre="Ventas" ayuda={ayudaKpi.ventasDia} />
              <strong>{datos.cantidad}</strong>
            </article>
            <article>
              <EtiquetaKpi nombre="Faltan despachar" ayuda={ayudaKpi.pendientesDia} />
              <strong>{datos.pendientes}</strong>
            </article>
            <article>
              <EtiquetaKpi nombre="En camino o entregadas" ayuda={ayudaKpi.enCaminoDia} />
              <strong>{datos.enCaminoOEntregadas}</strong>
            </article>
          </div>
        )}
      </header>

      <div className="acciones-ventas-dia">
        <button type="button" className="boton" disabled={cargando} onClick={() => void cargar()}>
          {cargando ? "Leyendo…" : "Recargar"}
        </button>
        <button type="button" className="boton solo-escritorio" disabled={bajando || cargando} onClick={() => void bajarEtiquetas()}>
          {bajando ? "Bajando…" : "Descargar etiquetas del día"}
        </button>
      </div>

      <div className="cuerpo cuerpo-grilla">
        {cargando && <p>Leyendo las ventas…</p>}
        {error && <p className="error">{error}</p>}
        {avisoDescarga && <p className="ok">{avisoDescarga}</p>}
        {datos && (
          <>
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

            {datos.ventas.length === 0 ? (
              <p>No hay ventas de hoy ni pendientes de días anteriores en las cuentas que se pudieron leer.</p>
            ) : (
              <>
                <div className="tabla-wrap tabla-ajusta solo-escritorio">
                  <table>
                    <thead>
                      <tr>
                        <th>Hora</th>
                        <th>Cuenta</th>
                        <th>Foto</th>
                        <th>Producto</th>
                        <th>Cantidad</th>
                        <th>Envío</th>
                        <th>Nota</th>
                      </tr>
                    </thead>
                    <tbody>
                      {datos.ventas.map((venta) => (
                        <tr key={venta.id}>
                          <td>{textoCuando(venta, datos.fecha)}</td>
                          <td>{venta.cuenta}</td>
                          <td><FotoProducto venta={venta} /></td>
                          <td><NombreProducto venta={venta} /></td>
                          <td>{venta.cantidad}</td>
                          <td>{textoEnvio(venta)}</td>
                          <td>{notas(venta).join(" · ") || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="tarjetas-registros">
                  {datos.ventas.map((venta) => (
                    <article key={venta.id} className="tarjeta-registro con-titulo">
                      <div className="venta-dia-cabeza">
                        <FotoProducto venta={venta} />
                        <div className="tarjeta-titulo">
                          <NombreProducto venta={venta} />
                        </div>
                      </div>
                      <p>{textoCuando(venta, datos.fecha)} · {venta.cuenta} · {venta.cantidad}</p>
                      <p>{textoEnvio(venta)}</p>
                      {notas(venta).length > 0 && <p>{notas(venta).join(" · ")}</p>}
                    </article>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
