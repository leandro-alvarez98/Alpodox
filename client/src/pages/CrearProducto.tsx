import { useEffect, useState, type FormEvent } from "react";
import { achicarImagen } from "../achicarImagen";
import { SelectorProveedor } from "../components/SelectorProveedor";
import {
  compraVacia,
  crearProducto,
  obtenerMercadolibre,
  publicarEnTienda,
  listarPresentaciones,
  publicacionVacia,
  type CompraForm,
  type Presentacion,
  type PublicacionForm,
} from "../api";

export function CrearProducto({
  enModal = false,
  alGuardar,
  alCerrar,
}: {
  enModal?: boolean;
  alGuardar?: () => void;
  alCerrar?: () => void;
} = {}) {
  const [fabricacion, setFabricacion] = useState(false);
  const [nombre, setNombre] = useState("");
  const [detalle, setDetalle] = useState("");
  const [imagen, setImagen] = useState<File | null>(null);
  const [claveFoto, setClaveFoto] = useState(0);
  const [compras, setCompras] = useState<CompraForm[]>([compraVacia()]);
  const [publicaciones, setPublicaciones] = useState<PublicacionForm[]>([publicacionVacia()]);
  const [publicacionesAbiertas, setPublicacionesAbiertas] = useState(false);
  const [grano, setGrano] = useState("");
  const [diametroMm, setDiametroMm] = useState("");
  const [presentacionId, setPresentacionId] = useState("");
  const [presentaciones, setPresentaciones] = useState<Presentacion[]>([]);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [cargarTienda, setCargarTienda] = useState(false);
  const [motivoMl, setMotivoMl] = useState("La aplicación de Mercado Libre todavía no está operativa.");

  useEffect(() => {
    obtenerMercadolibre()
      .then((estado) => {
        if (!estado.operativa) {
          setMotivoMl(estado.motivo ?? "La aplicación de Mercado Libre todavía no está operativa.");
          return;
        }
        if (estado.cuentas.some((cuenta) => !cuenta.conectada)) {
          setMotivoMl("Hay que conectar las cuentas Alpodox y ALP antes de publicar en Mercado Libre.");
          return;
        }
        setMotivoMl("Publicar un aviso nuevo en Mercado Libre queda para después: pide categoría y otros datos que todavía no se cargan acá.");
      })
      .catch(() => setMotivoMl("No se pudo leer si Mercado Libre está listo para publicar."));
  }, []);

  useEffect(() => {
    if (!fabricacion) return;
    listarPresentaciones()
      .then((lista) => {
        setPresentaciones(lista);
        setPresentacionId((actual) => actual || lista[0]?.id || "");
      })
      .catch((causa: unknown) =>
        setError(causa instanceof Error ? causa.message : "No se pudieron leer los envases."),
      );
  }, [fabricacion]);

  function actualizarCompra(indice: number, campo: keyof CompraForm, valor: string) {
    setCompras((lista) => lista.map((item, i) => (i === indice ? { ...item, [campo]: valor } : item)));
  }

  function actualizar(indice: number, campo: keyof PublicacionForm, valor: string) {
    setPublicaciones((lista) => lista.map((item, i) => (i === indice ? { ...item, [campo]: valor } : item)));
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setError("");
    const form = new FormData();
    form.set("nombre", nombre);
    form.set("detalle", detalle);
    form.set("origen", fabricacion ? "fabricacion" : "compra");
    if (fabricacion) {
      form.set("grano", grano);
      form.set("diametroMm", diametroMm);
      form.set("presentacionId", presentacionId);
    } else {
      form.set(
        "compras",
        JSON.stringify(
          compras.map((compra) => ({
            fecha: compra.fecha,
            proveedor: compra.proveedor,
            unidadesPorPaquete: compra.unidadesPorPaquete,
            cantidadPaquetes: compra.cantidadPaquetes,
            costoPorPaquete: compra.costoPorPaquete,
          })),
        ),
      );
    }
    const publicacionesCargadas = publicaciones.filter((publicacion) =>
      [
        publicacion.numeroPublicacion,
        publicacion.titulo,
        publicacion.unidadesPorPaqueteVenta,
        publicacion.precioPublicado,
        publicacion.totalRecibido,
      ].some((valor) => valor.trim() !== ""),
    );
    form.set("publicaciones", JSON.stringify(publicacionesCargadas));
    setGuardando(true);
    try {
      if (imagen) form.set("imagen", await achicarImagen(imagen));
      const id = await crearProducto(form);
      if (cargarTienda) {
        try {
          await publicarEnTienda(id);
        } catch {
          // El producto ya quedó en Alpodox. Si falta un dato, el tablero lo marca.
        }
      }
      setGuardando(false);
      setNombre("");
      setDetalle("");
      setImagen(null);
      setClaveFoto((valor) => valor + 1);
      setFabricacion(false);
      setGrano("");
      setDiametroMm("");
      setPresentacionId("");
      setCompras([compraVacia()]);
      setPublicaciones([publicacionVacia()]);
      setPublicacionesAbiertas(false);
      setCargarTienda(false);
      setError("");
      if (alGuardar) alGuardar();
      else window.location.assign("/productos");
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar.");
      setGuardando(false);
    }
  }

  const formulario = (
      <form className={enModal ? "formulario modal-contenido" : "formulario cuerpo"} onSubmit={enviar}>
        {enModal && (
          <header className="modal-cabeza">
            <h3>Crear producto</h3>
          </header>
        )}
        <fieldset>
          <legend>Producto</legend>
          <div className="grilla dos">
            <label>
              Producto
              <input value={nombre} onChange={(evento) => setNombre(evento.target.value)} required />
            </label>
            <label>
              Detalle
              <input value={detalle} onChange={(evento) => setDetalle(evento.target.value)} required />
            </label>
            <label>
              Foto
              <input key={claveFoto} type="file" accept="image/*" onChange={(evento) => setImagen(evento.target.files?.[0] ?? null)} />
            </label>
            <label className="checkbox-fila">
              <input
                type="checkbox"
                checked={fabricacion}
                onChange={(evento) => setFabricacion(evento.target.checked)}
              />
              Fabricación propia
            </label>
          </div>
        </fieldset>

        {fabricacion ? (
          <fieldset>
            <legend>Discos abrasivos</legend>
            <div className="grilla tres">
              <label>
                Grano
                <input inputMode="numeric" value={grano} onChange={(evento) => setGrano(evento.target.value)} required />
              </label>
              <label>
                Diámetro (mm)
                <input
                  inputMode="decimal"
                  value={diametroMm}
                  onChange={(evento) => setDiametroMm(evento.target.value)}
                  required
                />
              </label>
              <label>
                Envase
                <select value={presentacionId} onChange={(evento) => setPresentacionId(evento.target.value)} required>
                  {presentaciones.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nombre} ({item.cantidadDiscos} discos)
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </fieldset>
        ) : (
          <fieldset>
            <legend>Compras</legend>
            {compras.map((compra, indice) => (
              <div className="publicacion" key={indice}>
                <div className="grilla dos">
                  <label>
                    Fecha
                    <input
                      type="date"
                      value={compra.fecha}
                      onChange={(evento) => actualizarCompra(indice, "fecha", evento.target.value)}
                      required
                    />
                  </label>
                  <SelectorProveedor
                    value={compra.proveedor}
                    permitirAlta={false}
                    onChange={(proveedor) => actualizarCompra(indice, "proveedor", proveedor)}
                  />
                </div>
                <div className="grilla tres">
                  <label>
                    Unidades por paquete
                    <input
                      inputMode="decimal"
                      value={compra.unidadesPorPaquete}
                      onChange={(evento) => actualizarCompra(indice, "unidadesPorPaquete", evento.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Cantidad de paquetes
                    <input
                      inputMode="decimal"
                      value={compra.cantidadPaquetes}
                      onChange={(evento) => actualizarCompra(indice, "cantidadPaquetes", evento.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Costo por paquete
                    <input
                      inputMode="decimal"
                      value={compra.costoPorPaquete}
                      onChange={(evento) => actualizarCompra(indice, "costoPorPaquete", evento.target.value)}
                      required
                    />
                  </label>
                </div>
                {compras.length > 1 && (
                  <button type="button" className="texto" onClick={() => setCompras((lista) => lista.filter((_, i) => i !== indice))}>
                    Quitar esta compra
                  </button>
                )}
              </div>
            ))}
            <button type="button" className="secundario" onClick={() => setCompras((lista) => [...lista, compraVacia()])}>
              Agregar otra compra
            </button>
          </fieldset>
        )}

        <fieldset className={enModal && !publicacionesAbiertas ? "publicaciones-cerradas" : undefined}>
          {enModal ? (
            <button
              type="button"
              className="publicaciones-toggle"
              aria-expanded={publicacionesAbiertas}
              onClick={() => setPublicacionesAbiertas((abierta) => !abierta)}
            >
              Publicaciones
            </button>
          ) : (
            <legend>Publicaciones</legend>
          )}
          {(!enModal || publicacionesAbiertas) && publicaciones.map((publicacion, indice) => (
            <div className="publicacion" key={indice}>
              <div className="grilla dos">
                <label>
                  Cuenta
                  <select value={publicacion.cuenta} onChange={(evento) => actualizar(indice, "cuenta", evento.target.value)}>
                    <option value="Alpodox">Alpodox</option>
                    <option value="ALP">ALP</option>
                  </select>
                </label>
                <label>
                  Número de publicación
                  <input
                    value={publicacion.numeroPublicacion}
                    onChange={(evento) => actualizar(indice, "numeroPublicacion", evento.target.value)}
                    placeholder="1871743749"
                  />
                </label>
                <label>
                  Título
                  <input
                    value={publicacion.titulo}
                    onChange={(evento) => actualizar(indice, "titulo", evento.target.value)}
                    placeholder="Disco grano 120"
                  />
                </label>
                <label>
                  Unidades por paquete de venta
                  <input
                    inputMode="decimal"
                    value={publicacion.unidadesPorPaqueteVenta}
                    onChange={(evento) => actualizar(indice, "unidadesPorPaqueteVenta", evento.target.value)}
                    required
                  />
                </label>
                <label>
                  Precio publicado
                  <input
                    inputMode="decimal"
                    value={publicacion.precioPublicado}
                    onChange={(evento) => actualizar(indice, "precioPublicado", evento.target.value)}
                    required
                  />
                </label>
                <label>
                  Total recibido
                  <input
                    inputMode="decimal"
                    value={publicacion.totalRecibido}
                    onChange={(evento) => actualizar(indice, "totalRecibido", evento.target.value)}
                    required
                  />
                </label>
              </div>
              {publicaciones.length > 1 && (
                <button
                  type="button"
                  className="texto"
                  onClick={() => setPublicaciones((lista) => lista.filter((_, i) => i !== indice))}
                >
                  Quitar esta publicación
                </button>
              )}
            </div>
          ))}
          {(!enModal || publicacionesAbiertas) && (
            <button type="button" className="secundario" onClick={() => setPublicaciones((lista) => [...lista, publicacionVacia()])}>
              Agregar otra publicación
            </button>
          )}
        </fieldset>

        <fieldset>
          <legend>Canales</legend>
          <label className="checkbox-fila">
            <input type="checkbox" checked={cargarTienda} onChange={(evento) => setCargarTienda(evento.target.checked)} />
            Cargar en Tienda Nube
          </label>
          <label className="checkbox-fila">
            <input type="checkbox" disabled />
            Cargar en Mercado Libre
          </label>
          <p className="nota">{motivoMl}</p>
        </fieldset>

        {error && <p className="error">{error}</p>}
        <div className="acciones">
          <button className="boton" type="submit" disabled={guardando}>
            {guardando ? "Guardando…" : "Guardar producto"}
          </button>
          {enModal && (
            <button type="button" className="secundario" onClick={alCerrar}>
              Cerrar
            </button>
          )}
        </div>
      </form>
  );

  if (enModal) return formulario;

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Crear producto</h1>
          <p>
            Los productos de compra llevan proveedor en cada compra. Los de fabricación propia cargan grano, diámetro y
            envase; el costo se detalla después en la pantalla del producto.
          </p>
        </div>
      </header>
      {formulario}
    </section>
  );
}