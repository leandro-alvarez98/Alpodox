import { useEffect, useMemo, useState } from "react";
import {
  marcarRelevamiento,
  obtenerRelevamiento,
  type EstadoRelevamiento,
  type FilaRelevamiento,
  type OrigenProducto,
  type Relevamiento as Datos,
} from "../api";
import { ayudaKpi } from "../ayudaKpis";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { EtiquetaKpi } from "../components/EtiquetaKpi";
import { ordenarFilas } from "../ordenar";
import { claseEstadoAviso, nombreEstadoAviso } from "../stockPublicaciones";
import { useOrden } from "../useOrden";

type Filtro = "revisar" | "curso" | "vendieron" | "revisadas" | "todas";

function dia(fecha: string | null): string {
  if (!fecha) return "—";
  const [anio, mes, diaMes] = fecha.split("-");
  if (!anio || !mes || !diaMes) return fecha;
  return `${diaMes}/${mes}/${anio}`;
}

function hrefProducto(origen: OrigenProducto, productoId: string): string {
  const base = `/producto/${encodeURIComponent(productoId)}`;
  return origen === "fabricacion" ? `${base}/fabricacion` : base;
}

function textoNumero(valor: number | null): string {
  return valor == null ? "Falta leer" : String(valor);
}

function pasaFiltro(fila: FilaRelevamiento, filtro: Filtro): boolean {
  if (filtro === "todas") return true;
  if (filtro === "revisar") return fila.estado === "Revisar" || fila.estado === "Revisar de nuevo";
  if (filtro === "curso") return fila.estado === "En curso";
  if (filtro === "vendieron") return fila.estado === "Vendió";
  return fila.estado === "Revisada";
}

function claseEstado(estado: EstadoRelevamiento): string {
  if (estado === "Vendió" || estado === "Revisada") return "pastilla-positiva";
  if (estado === "Revisar" || estado === "Revisar de nuevo") return "pastilla-dorado";
  if (estado === "Falta leer") return "pastilla-negativa";
  return "pastilla-neutra";
}

function textoEstadoAviso(fila: FilaRelevamiento): string {
  return fila.estadoAviso ? nombreEstadoAviso(fila.estadoAviso) : "Falta leer";
}

function claseAviso(fila: FilaRelevamiento): string {
  return claseEstadoAviso({
    id: fila.publicacionId,
    cuenta: fila.cuenta,
    numeroPublicacion: fila.numero,
    titulo: fila.titulo,
    unidadesPorPaqueteVenta: 0,
    precioPublicado: 0,
    totalRecibido: 0,
    ganancia: 0,
    relacion: 0,
    estadoLeido: fila.estadoAviso,
  }) ?? "pastilla-neutra";
}

function valorOrden(fila: FilaRelevamiento, campo: string): unknown {
  if (campo === "producto") return fila.producto;
  if (campo === "cuenta") return fila.cuenta;
  if (campo === "publicacion") return fila.titulo;
  if (campo === "publicada") return fila.fechaPublicacion;
  if (campo === "dias") return fila.dias;
  if (campo === "visitas") return fila.visitas;
  if (campo === "visitasTotales") return fila.visitasTotales;
  if (campo === "vendidos") return fila.vendidos;
  if (campo === "estado") return textoEstadoAviso(fila);
  if (campo === "relevamiento") return fila.estado;
  return null;
}

function FotoProducto({ fila }: { fila: FilaRelevamiento }) {
  return fila.imagen
    ? <img className="foto" src={`/imagenes/${fila.imagen}`} alt="" />
    : <span className="sin-foto">Sin foto</span>;
}

export function Relevamiento() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [filtro, setFiltro] = useState<Filtro>("revisar");
  const [cuenta, setCuenta] = useState<"todas" | "Alpodox" | "ALP">("todas");
  const [estadoAviso, setEstadoAviso] = useState("todos");
  const [marcando, setMarcando] = useState<string | null>(null);
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);
  const { orden, alternar } = useOrden();

  async function cargar() {
    setCargando(true);
    setError("");
    try {
      setDatos(await obtenerRelevamiento());
    } catch (causa: unknown) {
      setDatos(null);
      setError(causa instanceof Error ? causa.message : "No se pudo leer el relevamiento.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    void cargar();
  }, []);

  const estadosAviso = useMemo(() => {
    const vistos = new Map<string, string>();
    for (const fila of datos?.filas ?? []) {
      const clave = fila.estadoAviso?.trim() || "falta";
      if (!vistos.has(clave)) vistos.set(clave, textoEstadoAviso(fila));
    }
    const peso = (clave: string) => {
      if (clave === "active") return 0;
      if (clave === "paused") return 1;
      if (clave === "closed" || clave === "inactive") return 2;
      if (clave === "falta") return 9;
      return 3;
    };
    return [...vistos.entries()].sort((a, b) => peso(a[0]) - peso(b[0]) || a[1].localeCompare(b[1], "es"));
  }, [datos]);

  useEffect(() => {
    if (estadoAviso !== "todos" && !estadosAviso.some(([clave]) => clave === estadoAviso)) {
      setEstadoAviso("todos");
    }
  }, [estadoAviso, estadosAviso]);

  const visibles = useMemo(() => {
    const filtradas = (datos?.filas ?? []).filter((fila) => {
      if (!pasaFiltro(fila, filtro)) return false;
      if (cuenta !== "todas" && fila.cuenta !== cuenta) return false;
      if (estadoAviso === "todos") return true;
      return (fila.estadoAviso?.trim() || "falta") === estadoAviso;
    });
    return ordenarFilas(filtradas, orden, valorOrden);
  }, [datos, filtro, cuenta, estadoAviso, orden]);

  async function guardar(fila: FilaRelevamiento) {
    if (fila.hito !== 30 && fila.hito !== 45) return;
    setGuardando(true);
    setError("");
    try {
      const marca = await marcarRelevamiento(fila.publicacionId, fila.hito, nota);
      setDatos((actual) => {
        if (!actual) return actual;
        const filas = actual.filas.map((item) => item.publicacionId === marca.publicacionId
          ? { ...item, estado: "Revisada" as const, revisadaEn: marca.revisadoEn, notaRevision: marca.nota, hito: marca.hito }
          : item);
        return {
          ...actual,
          filas,
          paraRevisar: filas.filter((item) => item.estado === "Revisar" || item.estado === "Revisar de nuevo").length,
          vendieron: filas.filter((item) => item.estado === "Vendió").length,
          revisadas: filas.filter((item) => item.estado === "Revisada").length,
        };
      });
      setMarcando(null);
      setNota("");
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo marcar la publicación como revisada.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="pantalla pantalla-ventas">
      <header className="encabezado">
        <div>
          <h1>Relevamiento</h1>
          <p>
            A los 30 y a los 45 días se mira si la publicación de Mercado Libre tuvo visitas y ventas.
            Si no vendió, conviene ajustar el aviso.
          </p>
        </div>
        {datos && (
          <div className="resumen">
            <article>
              <EtiquetaKpi nombre="Para revisar" ayuda={ayudaKpi.relevamientoRevisar} />
              <strong>{datos.paraRevisar}</strong>
            </article>
            <article>
              <EtiquetaKpi nombre="Vendieron" ayuda={ayudaKpi.relevamientoVendieron} />
              <strong>{datos.vendieron}</strong>
            </article>
            <article>
              <EtiquetaKpi nombre="Revisadas" ayuda={ayudaKpi.relevamientoRevisadas} />
              <strong>{datos.revisadas}</strong>
            </article>
          </div>
        )}
      </header>

      <div className="acciones-ventas-dia">
        <button type="button" className="boton" disabled={cargando} onClick={() => void cargar()}>
          {cargando ? "Leyendo…" : "Recargar"}
        </button>
      </div>

      <div className="filtros">
        <label>
          Ver
          <select value={filtro} onChange={(evento) => setFiltro(evento.target.value as Filtro)}>
            <option value="revisar">Para revisar</option>
            <option value="curso">En curso</option>
            <option value="vendieron">Vendieron</option>
            <option value="revisadas">Revisadas</option>
            <option value="todas">Todas</option>
          </select>
        </label>
        <label>
          Cuenta
          <select value={cuenta} onChange={(evento) => setCuenta(evento.target.value as "todas" | "Alpodox" | "ALP")}>
            <option value="todas">Las dos</option>
            <option value="Alpodox">Alpodox</option>
            <option value="ALP">ALP</option>
          </select>
        </label>
        <label>
          Estado
          <select value={estadoAviso} onChange={(evento) => setEstadoAviso(evento.target.value)}>
            <option value="todos">Todos</option>
            {estadosAviso.map(([clave, nombre]) => (
              <option key={clave} value={clave}>{nombre}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="cuerpo cuerpo-grilla">
        {cargando && <p>Leyendo las publicaciones…</p>}
        {error && <p className="error">{error}</p>}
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
            {visibles.length === 0 ? (
              <p>No hay publicaciones en este filtro.</p>
            ) : (
              <>
                <div className="tabla-wrap tabla-relevamiento solo-escritorio">
                  <table>
                    <colgroup>
                      <col className="col-foto" />
                      <col className="col-producto" />
                      <col className="col-cuenta" />
                      <col className="col-titulo" />
                      <col className="col-fecha" />
                      <col className="col-dias" />
                      <col className="col-visitas" />
                      <col className="col-visitas-totales" />
                      <col className="col-vendidos" />
                      <col className="col-estado" />
                      <col className="col-relevamiento" />
                      <col className="col-acciones" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th>Foto</th>
                        <CabeceraOrden campo="producto" orden={orden} onOrden={alternar}>Producto</CabeceraOrden>
                        <CabeceraOrden campo="cuenta" orden={orden} onOrden={alternar}>Cuenta</CabeceraOrden>
                        <CabeceraOrden campo="publicacion" orden={orden} onOrden={alternar}>Publicación</CabeceraOrden>
                        <CabeceraOrden campo="publicada" orden={orden} onOrden={alternar}>Publicada</CabeceraOrden>
                        <CabeceraOrden campo="dias" orden={orden} onOrden={alternar}>Días</CabeceraOrden>
                        <CabeceraOrden campo="visitas" orden={orden} onOrden={alternar}>Visitas</CabeceraOrden>
                        <CabeceraOrden campo="visitasTotales" orden={orden} onOrden={alternar}>Visitas totales</CabeceraOrden>
                        <CabeceraOrden campo="vendidos" orden={orden} onOrden={alternar}>Vendidos</CabeceraOrden>
                        <CabeceraOrden campo="estado" orden={orden} onOrden={alternar}>Estado</CabeceraOrden>
                        <CabeceraOrden campo="relevamiento" orden={orden} onOrden={alternar}>Relevamiento</CabeceraOrden>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibles.map((fila) => (
                        <tr key={fila.publicacionId}>
                          <td><FotoProducto fila={fila} /></td>
                          <td><a href={hrefProducto(fila.origen, fila.productoId)}>{fila.producto}</a></td>
                          <td>{fila.cuenta}</td>
                          <td className="celda-titulo">
                            {fila.permalink
                              ? <a href={fila.permalink} target="_blank" rel="noreferrer">{fila.titulo}</a>
                              : fila.titulo}
                          </td>
                          <td><span className="fecha-celeste">{dia(fila.fechaPublicacion)}</span></td>
                          <td>{fila.dias == null ? "—" : fila.dias}</td>
                          <td className="celda-visitas">{fila.visitasParciales && fila.visitas != null ? `${fila.visitas} en 150 días` : textoNumero(fila.visitas)}</td>
                          <td>{textoNumero(fila.visitasTotales)}</td>
                          <td>{textoNumero(fila.vendidos)}</td>
                          <td><span className={claseAviso(fila)}>{textoEstadoAviso(fila)}</span></td>
                          <td>
                            <span className={claseEstado(fila.estado)}>{fila.estado}</span>
                            {fila.notaLectura && <div>{fila.notaLectura}</div>}
                            {fila.revisadaEn && <div>Revisada el {dia(fila.revisadaEn)}{fila.notaRevision ? ` · ${fila.notaRevision}` : ""}</div>}
                          </td>
                          <td>
                            {(fila.estado === "Revisar" || fila.estado === "Revisar de nuevo") && (
                              marcando === fila.publicacionId ? (
                                <div className="relevamiento-nota">
                                  <input value={nota} onChange={(evento) => setNota(evento.target.value)} placeholder="Nota" />
                                  <button type="button" className="boton" disabled={guardando} onClick={() => void guardar(fila)}>
                                    {guardando ? "Guardando…" : "Guardar"}
                                  </button>
                                  <button type="button" className="texto" onClick={() => { setMarcando(null); setNota(""); }}>Cancelar</button>
                                </div>
                              ) : (
                                <button type="button" className="boton" onClick={() => { setMarcando(fila.publicacionId); setNota(fila.notaRevision); }}>
                                  Marcar revisada
                                </button>
                              )
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="tarjetas-registros">
                  {visibles.map((fila) => (
                    <article key={fila.publicacionId} className="tarjeta-registro con-titulo">
                      <div className="venta-dia-cabeza">
                        <FotoProducto fila={fila} />
                        <div className="tarjeta-titulo">
                          <a href={hrefProducto(fila.origen, fila.productoId)}>{fila.producto}</a>
                        </div>
                      </div>
                      <p>
                        {fila.permalink
                          ? <a href={fila.permalink} target="_blank" rel="noreferrer">{fila.titulo}</a>
                          : fila.titulo}
                      </p>
                      <p>{fila.cuenta} · {dia(fila.fechaPublicacion)} · {fila.dias == null ? "—" : `${fila.dias} días`}</p>
                      <p>Visitas {fila.visitasParciales && fila.visitas != null ? `${fila.visitas} en 150 días` : textoNumero(fila.visitas)} · Visitas totales {textoNumero(fila.visitasTotales)} · Vendidos {textoNumero(fila.vendidos)}</p>
                      <p>
                        <span className={claseAviso(fila)}>{textoEstadoAviso(fila)}</span>
                        {" · "}
                        <span className={claseEstado(fila.estado)}>{fila.estado}</span>
                      </p>
                      {fila.notaLectura && <p>{fila.notaLectura}</p>}
                      {fila.revisadaEn && <p>Revisada el {dia(fila.revisadaEn)}{fila.notaRevision ? ` · ${fila.notaRevision}` : ""}</p>}
                      {(fila.estado === "Revisar" || fila.estado === "Revisar de nuevo") && (
                        marcando === fila.publicacionId ? (
                          <div className="relevamiento-nota">
                            <input value={nota} onChange={(evento) => setNota(evento.target.value)} placeholder="Nota" />
                            <button type="button" className="boton" disabled={guardando} onClick={() => void guardar(fila)}>
                              {guardando ? "Guardando…" : "Guardar"}
                            </button>
                            <button type="button" className="texto" onClick={() => { setMarcando(null); setNota(""); }}>Cancelar</button>
                          </div>
                        ) : (
                          <button type="button" className="boton" onClick={() => { setMarcando(fila.publicacionId); setNota(""); }}>
                            Marcar revisada
                          </button>
                        )
                      )}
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
