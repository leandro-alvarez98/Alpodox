import { useEffect, useMemo, useState, type FormEvent } from "react";
import { cantidad, obtenerVerificacion, type FilaVerificacion } from "../api";
import { ayudaKpi } from "../ayudaKpis";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { EtiquetaKpi } from "../components/EtiquetaKpi";
import { OrdenMovil } from "../components/OrdenMovil";
import { ordenarFilas } from "../ordenar";
import { useOrden } from "../useOrden";

const CAMPOS_VERIFICAR = [
  { id: "nombre", etiqueta: "Producto" },
  { id: "comprado", etiqueta: "Comprado" },
  { id: "stock", etiqueta: "Stock" },
  { id: "vendido", etiqueta: "Vendido" },
  { id: "stockMasVendido", etiqueta: "Stock + vendido" },
  { id: "diferencia", etiqueta: "Diferencia" },
];

function valorVerificar(fila: FilaVerificacion, campo: string): unknown {
  if (campo === "nombre") return fila.nombre;
  if (campo === "comprado") return fila.comprado;
  if (fila.motivo) return null;
  if (campo === "stock") return fila.stockUnidades;
  if (campo === "vendido") return fila.vendido;
  if (campo === "stockMasVendido") return fila.stockMasVendido;
  if (campo === "diferencia") return fila.diferencia;
  return null;
}

function hrefProducto(fila: FilaVerificacion): string {
  return `/producto/${fila.productoId}`;
}

function textoNumero(fila: FilaVerificacion, valor: number | null): string {
  if (fila.motivo || valor == null) return "—";
  return cantidad(valor);
}

function textoDiferencia(fila: FilaVerificacion): string {
  if (fila.motivo) return fila.motivo;
  if (fila.diferencia == null) return "—";
  if (fila.diferencia > 0) return `+${cantidad(fila.diferencia)}`;
  return cantidad(fila.diferencia);
}

function claseDiferencia(fila: FilaVerificacion): string | undefined {
  if (fila.diferencia == null) return undefined;
  if (fila.diferencia > 0) return "numero-positivo";
  if (fila.diferencia < 0) return "numero-negativo";
  return undefined;
}

export function Verificar() {
  const [productos, setProductos] = useState<FilaVerificacion[]>([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [nombreBorrador, setNombreBorrador] = useState("");
  const [nombreAplicado, setNombreAplicado] = useState("");
  const { orden, setOrden, alternar } = useOrden();

  function cargar() {
    setCargando(true);
    setError("");
    return obtenerVerificacion()
      .then((datos) => setProductos(datos.productos))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "No se pudo verificar el stock."))
      .finally(() => setCargando(false));
  }

  useEffect(() => {
    void cargar();
  }, []);

  const pendientes = useMemo(
    () => productos.filter((fila) => fila.estado !== "coincide"),
    [productos],
  );
  const filas = useMemo(() => {
    const filtro = nombreAplicado.trim().toLowerCase();
    if (!filtro) return pendientes;
    return pendientes.filter((fila) => fila.nombre.toLowerCase().includes(filtro));
  }, [pendientes, nombreAplicado]);
  const filasOrdenadas = useMemo(() => ordenarFilas(filas, orden, valorVerificar), [filas, orden]);

  const noCoinciden = pendientes.filter((fila) => fila.estado === "de-mas" || fila.estado === "de-menos").length;
  const deMas = pendientes.filter((fila) => fila.estado === "de-mas").length;
  const deMenos = pendientes.filter((fila) => fila.estado === "de-menos").length;
  const hayFiltroActivo = Boolean(nombreAplicado.trim());
  const hayAlgoParaLimpiar = hayFiltroActivo || Boolean(nombreBorrador.trim());
  const sinCoincidencias = !cargando && pendientes.length > 0 && filas.length === 0 && hayFiltroActivo;

  function aplicarFiltros(evento: FormEvent) {
    evento.preventDefault();
    setNombreAplicado(nombreBorrador);
  }

  function limpiarFiltros() {
    setNombreBorrador("");
    setNombreAplicado("");
  }

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Verificar</h1>
          <p>Compara los paquetes comprados con el stock y lo vendido de las publicaciones, en packs. El stock suma solo las activas y las fichas publicadas. Una pausada no vende, por eso ese stock no entra. Si la suma es mayor que lo comprado, hay más cantidad de la que entró.</p>
        </div>
        <button type="button" className="boton" disabled={cargando} onClick={() => void cargar()}>
          {cargando ? "Leyendo…" : "Recargar"}
        </button>
        {!cargando && !error && (
          <div className="resumen">
            <article>
              <EtiquetaKpi nombre="No coinciden" ayuda={ayudaKpi.noCoinciden} />
              <strong>{cantidad(noCoinciden)}</strong>
            </article>
            <article>
              <EtiquetaKpi nombre="Hay de más" ayuda={ayudaKpi.hayDeMas} />
              <strong>{cantidad(deMas)}</strong>
            </article>
            <article>
              <EtiquetaKpi nombre="Hay de menos" ayuda={ayudaKpi.hayDeMenos} />
              <strong>{cantidad(deMenos)}</strong>
            </article>
          </div>
        )}
      </header>
      <form className="filtros filtros-stock" onSubmit={aplicarFiltros}>
        <label>
          Nombre
          <input
            value={nombreBorrador}
            onChange={(evento) => setNombreBorrador(evento.target.value)}
            placeholder="Dedales, Disco Grano…"
          />
        </label>
        <div className="filtros-acciones">
          <button type="submit" className="secundario">Buscar</button>
          <button type="button" className="secundario" onClick={limpiarFiltros} disabled={!hayAlgoParaLimpiar}>
            Limpiar filtros
          </button>
        </div>
      </form>
      <div className="cuerpo cuerpo-grilla">
        {cargando && <p>Leyendo compras, stock y ventas…</p>}
        {error && <p className="error">{error}</p>}
        {!cargando && !error && productos.length === 0 && <p>Todavía no hay productos comprados.</p>}
        {!cargando && !error && productos.length > 0 && pendientes.length === 0 && (
          <p>Todos los productos comprados coinciden.</p>
        )}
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
                <thead>
                  <tr>
                    <CabeceraOrden campo="nombre" orden={orden} onOrden={alternar}>Producto</CabeceraOrden>
                    <CabeceraOrden campo="comprado" orden={orden} onOrden={alternar}>Comprado</CabeceraOrden>
                    <CabeceraOrden campo="stock" orden={orden} onOrden={alternar}>Stock</CabeceraOrden>
                    <CabeceraOrden campo="vendido" orden={orden} onOrden={alternar}>Vendido</CabeceraOrden>
                    <CabeceraOrden campo="stockMasVendido" orden={orden} onOrden={alternar}>Stock + vendido</CabeceraOrden>
                    <CabeceraOrden campo="diferencia" orden={orden} onOrden={alternar}>Diferencia</CabeceraOrden>
                  </tr>
                </thead>
                <tbody>
                  {filasOrdenadas.map((fila) => (
                    <tr
                      key={fila.productoId}
                      className="fila-click"
                      onClick={() => { window.location.href = hrefProducto(fila); }}
                    >
                      <td>{fila.nombre}</td>
                      <td>{cantidad(fila.comprado)}</td>
                      <td>{textoNumero(fila, fila.stockUnidades)}</td>
                      <td>{textoNumero(fila, fila.vendido)}</td>
                      <td>{textoNumero(fila, fila.stockMasVendido)}</td>
                      <td className={claseDiferencia(fila)}>{textoDiferencia(fila)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <OrdenMovil campos={CAMPOS_VERIFICAR} orden={orden} onCambiar={setOrden} />
            <div className="tarjetas-registros">
              {filasOrdenadas.map((fila) => (
                <article
                  key={fila.productoId}
                  className="tarjeta-registro fila-click"
                  onClick={() => { window.location.href = hrefProducto(fila); }}
                >
                  <div className="tarjeta-titulo">
                    <span>Producto</span>
                    <strong>{fila.nombre}</strong>
                  </div>
                  <dl>
                    <div>
                      <dt>Comprado</dt>
                      <dd>{cantidad(fila.comprado)}</dd>
                    </div>
                    <div>
                      <dt>Stock</dt>
                      <dd>{textoNumero(fila, fila.stockUnidades)}</dd>
                    </div>
                    <div>
                      <dt>Vendido</dt>
                      <dd>{textoNumero(fila, fila.vendido)}</dd>
                    </div>
                    <div>
                      <dt>Stock + vendido</dt>
                      <dd>{textoNumero(fila, fila.stockMasVendido)}</dd>
                    </div>
                    <div>
                      <dt>Diferencia</dt>
                      <dd className={claseDiferencia(fila)}>{textoDiferencia(fila)}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
