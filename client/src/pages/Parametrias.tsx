import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AccionesFila } from "../components/AccionesFila";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { ordenarFilas } from "../ordenar";
import { useOrden } from "../useOrden";
import {
  actualizarCategoriaGasto,
  actualizarConceptoFabricacion,
  actualizarPagador,
  actualizarPresentacion,
  crearCategoriaGasto,
  crearConceptoFabricacion,
  crearPagador,
  crearPresentacion,
  crearProveedor,
  eliminarCategoriaGasto,
  eliminarConceptoFabricacion,
  eliminarPagador,
  eliminarPresentacion,
  eliminarProveedor,
  listarCategoriasGasto,
  listarConceptosFabricacion,
  listarPagadores,
  listarPresentaciones,
  listarProveedores,
  renombrarProveedor,
  type ModoConceptoFabricacion,
} from "../api";

type Catalogo = "categorias" | "pagadores" | "proveedores" | "presentaciones" | "conceptos";

const opciones: { id: Catalogo; etiqueta: string }[] = [
  { id: "categorias", etiqueta: "Categorías de gasto" },
  { id: "pagadores", etiqueta: "Pagado por" },
  { id: "proveedores", etiqueta: "Proveedores" },
  { id: "presentaciones", etiqueta: "Presentaciones" },
  { id: "conceptos", etiqueta: "Conceptos de fabricación" },
];

const modos: { id: ModoConceptoFabricacion; etiqueta: string }[] = [
  { id: "prorrateo", etiqueta: "Se reparte entre todos los potes" },
  { id: "envase", etiqueta: "Aplica a un envase" },
  { id: "pote", etiqueta: "Es el envase" },
];

function textoModo(modo: string | undefined): string {
  return modos.find((item) => item.id === modo)?.etiqueta ?? "";
}

type Fila = { id: string; nombre: string; cantidadDiscos?: number; modo?: ModoConceptoFabricacion; fijo?: boolean };

export function Parametrias() {
  const [catalogo, setCatalogo] = useState<Catalogo>("categorias");
  const [filas, setFilas] = useState<Fila[]>([]);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [cantidadDiscos, setCantidadDiscos] = useState("1");
  const [modo, setModo] = useState<ModoConceptoFabricacion>("envase");
  const dialog = useRef<HTMLDialogElement>(null);
  const { orden, setOrden, alternar } = useOrden();

  const recargar = useCallback((cual: Catalogo) => {
    setError("");
    const listo = (items: Fila[]) => setFilas(items);
    const fallo = (causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo cargar.");
    if (cual === "categorias") {
      listarCategoriasGasto().then((items) => listo(items)).catch(fallo);
    } else if (cual === "pagadores") {
      listarPagadores().then((items) => listo(items.map((item) => ({ ...item, fijo: item.nombre === "Alpodox" || item.nombre === "ALP" || item.nombre === "Tienda Nube" })))).catch(fallo);
    } else if (cual === "proveedores") {
      listarProveedores().then((items) => listo(items.map((item) => ({ id: item.id, nombre: item.nombre })))).catch(fallo);
    } else if (cual === "conceptos") {
      listarConceptosFabricacion().then((items) => listo(items)).catch(fallo);
    } else {
      listarPresentaciones().then((items) => listo(items)).catch(fallo);
    }
  }, []);

  useEffect(() => {
    recargar(catalogo);
    setOrden(null);
  }, [catalogo, recargar, setOrden]);

  function abrirNuevo() {
    setEditandoId(null);
    setNombre("");
    setCantidadDiscos("1");
    setModo("envase");
    setError("");
    dialog.current?.showModal();
  }

  function abrirEditar(fila: Fila) {
    if (fila.fijo) {
      setError(`${fila.nombre} no se puede renombrar.`);
      return;
    }
    setEditandoId(fila.id);
    setNombre(fila.nombre);
    setCantidadDiscos(String(fila.cantidadDiscos ?? 1));
    setModo(fila.modo ?? "envase");
    setError("");
    dialog.current?.showModal();
  }

  function cerrar() {
    dialog.current?.close();
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setError("");
    setGuardando(true);
    try {
      if (catalogo === "categorias") {
        if (editandoId) await actualizarCategoriaGasto(editandoId, nombre);
        else await crearCategoriaGasto(nombre);
      } else if (catalogo === "pagadores") {
        if (editandoId) await actualizarPagador(editandoId, nombre);
        else await crearPagador(nombre);
      } else if (catalogo === "proveedores") {
        if (editandoId) await renombrarProveedor(editandoId, nombre);
        else await crearProveedor(nombre);
      } else if (catalogo === "presentaciones") {
        const discos = Number(cantidadDiscos);
        if (editandoId) await actualizarPresentacion(editandoId, nombre, discos);
        else await crearPresentacion(nombre, discos);
      } else if (editandoId) {
        await actualizarConceptoFabricacion(editandoId, nombre, modo);
      } else {
        await crearConceptoFabricacion(nombre, modo);
      }
      cerrar();
      recargar(catalogo);
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar.");
    } finally {
      setGuardando(false);
    }
  }

  function borrar(fila: Fila) {
    if (fila.fijo) {
      setError(`${fila.nombre} no se puede borrar.`);
      return;
    }
    const pregunta = catalogo === "proveedores"
      ? `¿Ocultar a ${fila.nombre}? Las compras ya cargadas se conservan.`
      : `¿Eliminar «${fila.nombre}»?`;
    if (!window.confirm(pregunta)) return;
    setError("");
    const hecho = () => recargar(catalogo);
    const fallo = (causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo eliminar.");
    if (catalogo === "categorias") eliminarCategoriaGasto(fila.id).then(hecho).catch(fallo);
    else if (catalogo === "pagadores") eliminarPagador(fila.id).then(hecho).catch(fallo);
    else if (catalogo === "proveedores") eliminarProveedor(fila.id).then(hecho).catch(fallo);
    else if (catalogo === "presentaciones") eliminarPresentacion(fila.id).then(hecho).catch(fallo);
    else eliminarConceptoFabricacion(fila.id).then(hecho).catch(fallo);
  }

  const etiqueta = opciones.find((opcion) => opcion.id === catalogo)?.etiqueta ?? "";
  const filasOrdenadas = useMemo(
    () => ordenarFilas(filas, orden, (fila, campo) => {
      if (campo === "nombre") return fila.nombre;
      if (campo === "discos") return fila.cantidadDiscos ?? null;
      if (campo === "modo") return textoModo(fila.modo);
      return null;
    }),
    [filas, orden],
  );

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div className="titulo-accion">
          <div>
            <h1>Parametrías</h1>
            <p>Listas que el resto de las pantallas solo elige. Un nombre nuevo se carga acá.</p>
          </div>
          <button type="button" className="boton boton-chico" onClick={abrirNuevo}>+ Nuevo</button>
        </div>
      </header>
      <div className="filtros">
        <label>
          Catálogo
          <select value={catalogo} onChange={(evento) => setCatalogo(evento.target.value as Catalogo)}>
            {opciones.map((opcion) => (
              <option key={opcion.id} value={opcion.id}>{opcion.etiqueta}</option>
            ))}
          </select>
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="tabla-wrap">
        <table>
          <thead>
            <tr>
              <CabeceraOrden campo="nombre" orden={orden} onOrden={alternar}>Nombre</CabeceraOrden>
              {catalogo === "presentaciones" && <CabeceraOrden campo="discos" orden={orden} onOrden={alternar}>Discos</CabeceraOrden>}
              {catalogo === "conceptos" && <CabeceraOrden campo="modo" orden={orden} onOrden={alternar}>Cómo se aplica</CabeceraOrden>}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filasOrdenadas.map((fila) => (
              <tr key={fila.id}>
                <td>{fila.nombre}</td>
                {catalogo === "presentaciones" && <td>{fila.cantidadDiscos}</td>}
                {catalogo === "conceptos" && <td>{textoModo(fila.modo)}</td>}
                <td>
                  <AccionesFila onEditar={() => abrirEditar(fila)} onEliminar={() => borrar(fila)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dialog ref={dialog} className="modal" onClick={(evento) => { if (evento.target === dialog.current) cerrar(); }}>
        <form className="formulario modal-contenido" onSubmit={enviar}>
          <header className="modal-cabeza">
            <h3>{editandoId ? `Editar ${etiqueta.toLowerCase()}` : `Nueva ${etiqueta.toLowerCase()}`}</h3>
          </header>
          <div className="grilla">
            <label>
              Nombre
              <input value={nombre} onChange={(evento) => setNombre(evento.target.value)} required autoFocus />
            </label>
            {catalogo === "presentaciones" && (
              <label>
                Cantidad de discos
                <input inputMode="numeric" value={cantidadDiscos} onChange={(evento) => setCantidadDiscos(evento.target.value)} required />
              </label>
            )}
            {catalogo === "conceptos" && (
              <label>
                Cómo se aplica
                <select value={modo} onChange={(evento) => setModo(evento.target.value as ModoConceptoFabricacion)}>
                  {modos.map((item) => (
                    <option key={item.id} value={item.id}>{item.etiqueta}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="acciones">
            <button className="boton" type="submit" disabled={guardando}>
              {guardando ? "Guardando…" : editandoId ? "Guardar cambios" : "Agregar"}
            </button>
            <button type="button" className="secundario" onClick={cerrar}>Cerrar</button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
