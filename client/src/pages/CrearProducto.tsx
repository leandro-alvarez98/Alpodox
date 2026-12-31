import { useEffect, useState, type FormEvent } from "react";
import { achicarImagen } from "../achicarImagen";
import { CampoMonto } from "../components/CampoMonto";
import { SelectorProveedor } from "../components/SelectorProveedor";
import {
  compraVacia,
  crearProducto,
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
  const [disco, setDisco] = useState(true);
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
  const productoCompleto = nombre.trim() !== "" && detalle.trim() !== "";

  function compraEmpezada(compra: CompraForm): boolean {
    return Boolean(
      compra.proveedor.trim()
      || compra.unidadesPorPaquete.trim()
      || compra.cantidadPaquetes.trim()
      || compra.costoPorPaquete.trim(),
    );
  }

  function compraCompleta(compra: CompraForm): boolean {
    return Boolean(
      compra.fecha.trim()
      && compra.proveedor.trim()
      && compra.unidadesPorPaquete.trim()
      && compra.cantidadPaquetes.trim()
      && compra.costoPorPaquete.trim(),
    );
  }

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
    if (!productoCompleto) {
      setError("Completá el nombre y el detalle del producto.");
      return;
    }
    const comprasCargadas = fabricacion ? [] : compras.filter(compraEmpezada);
    if (comprasCargadas.some((compra) => !compraCompleta(compra))) {
      setError("Completá la compra: fecha, proveedor, unidades, cantidad y costo.");
      return;
    }
    const form = new FormData();
    form.set("nombre", nombre);
    form.set("detalle", detalle);
    form.set("origen", fabricacion ? "fabricacion" : "compra");
    if (fabricacion) {
      form.set("disco", disco ? "1" : "0");
      if (disco) {
        form.set("grano", grano);
        form.set("diametroMm", diametroMm);
        form.set("presentacionId", presentacionId);
      }
    } else {
      form.set(
        "compras",
        JSON.stringify(
          comprasCargadas.map((compra) => ({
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
      [publicacion.numeroPublicacion, publicacion.unidadesPorPaqueteVenta].some((valor) => valor.trim() !== ""),
    );
    form.set("publicaciones", JSON.stringify(publicacionesCargadas));
    setGuardando(true);
    try {
      if (imagen) form.set("imagen", await achicarImagen(imagen));
      await crearProducto(form);
      setGuardando(false);
      setNombre("");
      setDetalle("");
      setImagen(null);
      setClaveFoto((valor) => valor + 1);
      setFabricacion(false);
      setDisco(true);
      setGrano("");
      setDiametroMm("");
      setPresentacionId("");
      setCompras([compraVacia()]);
      setPublicaciones([publicacionVacia()]);
      setPublicacionesAbiertas(false);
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
            {fabricacion && (
              <label className="checkbox-fila">
                <input
                  type="checkbox"
                  checked={disco}
                  onChange={(evento) => setDisco(evento.target.checked)}
                />
                Discos abrasivos
              </label>
            )}
          </div>
        </fieldset>

        {productoCompleto && fabricacion && disco ? (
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
        ) : productoCompleto && !fabricacion ? (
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
                    />
                  </label>
                  <SelectorProveedor
                    value={compra.proveedor}
                    permitirAlta={false}
                    requerido={false}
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
                    />
                  </label>
                  <label>
                    Cantidad de paquetes
                    <input
                      inputMode="decimal"
                      value={compra.cantidadPaquetes}
                      onChange={(evento) => actualizarCompra(indice, "cantidadPaquetes", evento.target.value)}
                    />
                  </label>
                  <label>
                    Costo por paquete
                    <CampoMonto
                      value={compra.costoPorPaquete}
                      onChange={(costoPorPaquete) => actualizarCompra(indice, "costoPorPaquete", costoPorPaquete)}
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
        ) : null}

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
                  Unidades por paquete de venta
                  <input
                    inputMode="decimal"
                    value={publicacion.unidadesPorPaqueteVenta}
                    onChange={(evento) => actualizar(indice, "unidadesPorPaqueteVenta", evento.target.value)}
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
            Los productos de compra pueden crearse sin compras y sin publicaciones. La compra se carga después, cuando exista.
            Los de fabricación propia no llevan compras. Si son discos abrasivos, cargan grano, diámetro y envase. El costo se detalla después en la pantalla del producto.
          </p>
        </div>
      </header>
      {formulario}
    </section>
  );
}