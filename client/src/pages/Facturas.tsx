import { useEffect, useMemo, useRef, useState } from "react";
import {
  guardarNombreFactura,
  listarFacturas,
  listarPagadores,
  moneda,
  quitarFacturaDia,
  quitarFacturaGastoFabricacion,
  subirFacturaDia,
  subirFacturaGastoFabricacion,
  urlFacturaDia,
  urlFacturaGastoFabricacion,
  type FacturaAdjunta,
} from "../api";

const PROPIA = "propia";
const SIN_NOMBRE = new Set(["alpodox", "alp", "entre los 3"]);

function dia(fecha: string): string {
  const [anio, mes, diaMes] = fecha.split("-");
  if (!anio || !mes || !diaMes) return fecha;
  return `${diaMes}/${mes}/${anio}`;
}

function origen(fila: FacturaAdjunta): string {
  if (fila.clase === "fabricacion") return "Fabricación propia";
  return fila.proveedor;
}

function url(fila: FacturaAdjunta): string {
  if (fila.clase === "compra") return urlFacturaDia(fila.proveedor, fila.fecha);
  return urlFacturaGastoFabricacion(fila.id);
}

function AdjuntarCompra({
  subiendo,
  onElegir,
}: {
  subiendo: boolean;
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
      <button type="button" className="texto" disabled={subiendo} onClick={() => factura.current?.click()}>
        {subiendo ? "Subiendo…" : "Adjuntar"}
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
    <section className="pantalla">
      <header className="encabezado">
        <h1>Facturas</h1>
        <p>Cada compra de un proveedor, para adjuntar su factura, y los comprobantes de fabricación.</p>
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
      <div className="tabla-wrap">
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Origen</th>
              <th>Detalle</th>
              <th>A nombre de</th>
              <th>Total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {visibles.length === 0 && (
              <tr>
                <td colSpan={6}>{filtro === PROPIA ? "No hay facturas para este filtro." : "No hay compras para este filtro."}</td>
              </tr>
            )}
            {visibles.map((fila) => (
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
                    <AdjuntarCompra subiendo={subiendoId === fila.id} onElegir={(archivo) => void adjuntar(fila, archivo)} />
                    {fila.tieneFactura && (
                      <>
                        <a className="texto enlace" href={url(fila)} target="_blank" rel="noreferrer" title={fila.nombreFactura ?? undefined}>
                          Ver
                        </a>
                        <button type="button" className="texto" onClick={() => void quitar(fila)}>Quitar</button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
