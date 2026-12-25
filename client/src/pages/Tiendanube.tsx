import { useEffect, useMemo, useState } from "react";
import {
  cantidad,
  moneda,
  obtenerTableroTienda,
  publicarEnTienda,
  type PendienteTienda,
  type PublicadoTienda,
  type TableroTienda,
} from "../api";
import { CabeceraOrden } from "../components/CabeceraOrden";
import { ordenarFilas } from "../ordenar";
import { useOrden } from "../useOrden";

function valorPublicado(fila: PublicadoTienda, campo: string): unknown {
  if (campo === "nombre") return fila.nombre;
  if (campo === "titulo") return fila.titulo;
  if (campo === "pack") return fila.pack;
  if (campo === "precio") return fila.precio;
  if (campo === "stock") return fila.stock;
  return null;
}

function valorPendiente(fila: PendienteTienda, campo: string): unknown {
  if (campo === "nombre") return fila.nombre;
  if (campo === "motivo") return fila.motivo;
  return null;
}

export function Tiendanube() {
  const [datos, setDatos] = useState<TableroTienda | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [cargandoIds, setCargandoIds] = useState<string[]>([]);
  const [avance, setAvance] = useState("");
  const ordenPublicados = useOrden();
  const ordenPendientes = useOrden();

  function cargar() {
    return obtenerTableroTienda().then(setDatos);
  }

  useEffect(() => {
    cargar()
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "No se pudo leer la tienda."))
      .finally(() => setCargando(false));
  }, []);

  async function cargarUno(productoId: string) {
    setError("");
    setCargandoIds((lista) => [...lista, productoId]);
    try {
      await publicarEnTienda(productoId);
      await cargar();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo publicar en Tienda Nube.");
    } finally {
      setCargandoIds((lista) => lista.filter((id) => id !== productoId));
    }
  }

  async function cargarPendientes() {
    const listos = datos?.pendientes.filter((fila) => fila.puedeCargar) ?? [];
    setError("");
    for (let indice = 0; indice < listos.length; indice += 1) {
      const fila = listos[indice];
      setAvance(`Cargando ${indice + 1} de ${listos.length}: ${fila.nombre}`);
      setCargandoIds((lista) => [...lista, fila.productoId]);
      try {
        await publicarEnTienda(fila.productoId);
      } catch (causa: unknown) {
        setError(causa instanceof Error ? causa.message : "No se pudo publicar en Tienda Nube.");
        setCargandoIds((lista) => lista.filter((id) => id !== fila.productoId));
        break;
      }
      setCargandoIds((lista) => lista.filter((id) => id !== fila.productoId));
    }
    setAvance("");
    await cargar().catch((causa: unknown) => {
      setError(causa instanceof Error ? causa.message : "No se pudo leer la tienda.");
    });
  }

  const ocupado = cargandoIds.length > 0;
  const listos = datos?.pendientes.filter((fila) => fila.puedeCargar).length ?? 0;
  const publicadosOrdenados = useMemo(
    () => ordenarFilas(datos?.publicados ?? [], ordenPublicados.orden, valorPublicado),
    [datos, ordenPublicados.orden],
  );
  const pendientesOrdenados = useMemo(
    () => ordenarFilas(datos?.pendientes ?? [], ordenPendientes.orden, valorPendiente),
    [datos, ordenPendientes.orden],
  );

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Tienda Nube</h1>
          <p>
            Tablero de la tienda. Publica una ficha por producto y muestra precio y stock leídos de Tienda Nube. El stock de cada canal se lee en Stock.
            Los pedidos ya se pueden leer. Para el envío a cargo de la tienda hace falta la lectura de despachos.
            Ese permiso no entra en la conexión vieja: hay que sumarlo en la app y volver a autorizar la tienda.
            La comisión del medio de pago no la puede leer esta app.
          </p>
        </div>
      </header>
      <div className="cuerpo">
        {cargando && <p>Leyendo la tienda…</p>}
        {error && <p className="error">{error}</p>}
        {avance && <p>{avance}</p>}
        {datos && !datos.conectada && (
          <p>Todavía no hay una tienda conectada. Autorizá la app Alpodox desde el administrador de Tienda Nube.</p>
        )}
        {datos && datos.permisosFaltantes.length > 0 && (
          <p>
            Falta {datos.permisosFaltantes.join(" y ")}.
            {datos.conectada
              ? " Sumá ese permiso en la app y volvé a autorizar Alpodox desde el administrador de Tienda Nube."
              : " Cuando autorices la tienda, incluí la lectura de pedidos y de despachos."}
          </p>
        )}
        {datos?.conectada && (
          <>
            <p>
              Tienda conectada: <strong>{datos.tienda ?? "sin nombre"}</strong>
              {datos.storeId ? ` (${datos.storeId})` : ""}.
            </p>
            <div className="barra-grilla">
              <h2>Publicados</h2>
            </div>
            {datos.publicados.length === 0 ? (
              <p>Todavía no hay productos de Alpodox vinculados a la tienda.</p>
            ) : (
              <div className="tabla-wrap tabla-ajusta acotada">
                <table>
                  <thead>
                    <tr>
                      <CabeceraOrden campo="nombre" orden={ordenPublicados.orden} onOrden={ordenPublicados.alternar}>Producto</CabeceraOrden>
                      <CabeceraOrden campo="titulo" orden={ordenPublicados.orden} onOrden={ordenPublicados.alternar}>Título</CabeceraOrden>
                      <CabeceraOrden campo="pack" orden={ordenPublicados.orden} onOrden={ordenPublicados.alternar}>Pack</CabeceraOrden>
                      <CabeceraOrden campo="precio" orden={ordenPublicados.orden} onOrden={ordenPublicados.alternar}>Precio</CabeceraOrden>
                      <CabeceraOrden campo="stock" orden={ordenPublicados.orden} onOrden={ordenPublicados.alternar}>Stock</CabeceraOrden>
                    </tr>
                  </thead>
                  <tbody>
                    {publicadosOrdenados.map((fila) => (
                      <tr key={fila.productoId}>
                        <td><a href={`/producto/${fila.productoId}`}>{fila.nombre}</a></td>
                        <td>{fila.titulo}</td>
                        <td>{cantidad(fila.pack)}</td>
                        <td>{fila.precio == null ? "—" : moneda(fila.precio)}</td>
                        <td>{fila.stock == null ? "—" : cantidad(fila.stock)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="barra-grilla">
              <h2>Pendientes</h2>
              <button type="button" className="boton" disabled={ocupado || listos === 0} onClick={() => void cargarPendientes()}>
                {ocupado ? "Cargando…" : "Cargar en Tienda Nube"}
              </button>
            </div>
            {datos.pendientes.length === 0 ? (
              <p>No hay productos pendientes.</p>
            ) : (
              <div className="tabla-wrap tabla-ajusta acotada">
                <table>
                  <thead>
                    <tr>
                      <CabeceraOrden campo="nombre" orden={ordenPendientes.orden} onOrden={ordenPendientes.alternar}>Producto</CabeceraOrden>
                      <CabeceraOrden campo="motivo" orden={ordenPendientes.orden} onOrden={ordenPendientes.alternar}>Motivo</CabeceraOrden>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendientesOrdenados.map((fila) => (
                      <tr key={fila.productoId}>
                        <td><a href={`/producto/${fila.productoId}`}>{fila.nombre}</a></td>
                        <td>{fila.motivo}</td>
                        <td>
                          {fila.puedeCargar && (
                            <button
                              type="button"
                              className="texto"
                              disabled={ocupado}
                              onClick={() => void cargarUno(fila.productoId)}
                            >
                              Cargar
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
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
