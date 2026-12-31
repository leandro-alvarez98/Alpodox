import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { cantidad, guardarContactoProveedor, listarProveedores, moneda, type ContactoProveedor, type ProveedorResumen } from "../api";
import { ayudaKpi } from "../ayudaKpis";
import { CampoMonto } from "../components/CampoMonto";
import { EtiquetaKpi } from "../components/EtiquetaKpi";

const contactoVacio: ContactoProveedor = {
  mail: "",
  telefono: "",
  whatsapp: "",
  montoMinimo: "",
  aceptaTarjeta: null,
  tiempoEnvio: "",
  zona: "",
};

function contactoDe(item: ProveedorResumen): ContactoProveedor {
  return {
    mail: item.mail ?? "",
    telefono: item.telefono ?? "",
    whatsapp: item.whatsapp ?? "",
    montoMinimo: item.montoMinimo ?? "",
    aceptaTarjeta: item.aceptaTarjeta ?? null,
    tiempoEnvio: item.tiempoEnvio ?? "",
    zona: item.zona ?? "",
  };
}

function tieneContacto(item: ProveedorResumen): boolean {
  return Boolean(
    item.mail || item.telefono || item.whatsapp || item.montoMinimo || item.tiempoEnvio || item.zona || item.aceptaTarjeta != null,
  );
}

function textoTarjeta(valor: boolean | null): string {
  if (valor === true) return "Sí";
  if (valor === false) return "No";
  return "Sin dato";
}

function IconoOjo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
    </svg>
  );
}

export function Proveedores() {
  const [lista, setLista] = useState<ProveedorResumen[]>([]);
  const [error, setError] = useState("");
  const [nombreBorrador, setNombreBorrador] = useState("");
  const [nombreAplicado, setNombreAplicado] = useState("");
  const [abierto, setAbierto] = useState<ProveedorResumen | null>(null);
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState<ContactoProveedor>(contactoVacio);
  const [guardando, setGuardando] = useState(false);
  const [copiado, setCopiado] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  const recargar = useCallback(() => {
    listarProveedores()
      .then(setLista)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo cargar."));
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  useEffect(() => {
    const cuadro = dialog.current;
    if (!cuadro) return;
    if (abierto && !cuadro.open) cuadro.showModal();
    if (!abierto && cuadro.open) cuadro.close();
  }, [abierto]);

  const totales = useMemo(() => {
    return lista.reduce(
      (acum, item) => ({
        compras: acum.compras + item.cantidadCompras,
        invertido: acum.invertido + item.totalInvertido,
      }),
      { compras: 0, invertido: 0 },
    );
  }, [lista]);

  const visibles = useMemo(() => {
    const filtro = nombreAplicado.trim().toLowerCase();
    if (!filtro) return lista;
    return lista.filter((item) => item.nombre.toLowerCase().includes(filtro));
  }, [lista, nombreAplicado]);

  const hayFiltro = Boolean(nombreAplicado.trim() || nombreBorrador.trim());

  function aplicarBusqueda(evento: FormEvent) {
    evento.preventDefault();
    setNombreAplicado(nombreBorrador);
  }

  function limpiarBusqueda() {
    setNombreBorrador("");
    setNombreAplicado("");
  }

  function abrirContacto(item: ProveedorResumen) {
    setError("");
    setCopiado("");
    setAbierto(item);
    setForm(contactoDe(item));
    setEditando(!tieneContacto(item));
  }

  function cerrar() {
    setAbierto(null);
    setEditando(false);
    setCopiado("");
  }

  function copiar(texto: string) {
    const valor = texto.trim();
    if (!valor) return;
    const avisar = () => {
      setCopiado("Copiado");
      window.setTimeout(() => setCopiado(""), 1500);
    };
    const respaldo = () => {
      const area = document.createElement("textarea");
      area.value = valor;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    };
    void navigator.clipboard.writeText(valor).then(avisar).catch(() => {
      if (respaldo()) avisar();
    });
  }

  function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (!abierto) return;
    setGuardando(true);
    setError("");
    guardarContactoProveedor(abierto.id, form)
      .then((guardado) => {
        const actualizado: ProveedorResumen = { ...abierto, ...guardado };
        setLista((actual) => actual.map((item) => (item.id === guardado.id ? { ...item, ...guardado } : item)));
        setAbierto(actualizado);
        setForm(contactoDe(actualizado));
        setEditando(false);
      })
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo guardar el contacto."))
      .finally(() => setGuardando(false));
  }

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Proveedores</h1>
          <p>Cada proveedor tiene su propia grilla de compras. Compras es la cantidad de fechas. El total invertido suma la mercadería, resta el descuento del día y suma el envío. El alta y el ocultar están en Parametrías. El ojo abre el contacto.</p>
        </div>
        <div className="resumen">
          <article>
            <EtiquetaKpi nombre="Compras registradas" ayuda={ayudaKpi.comprasRegistradas} />
            <strong>{cantidad(totales.compras)}</strong>
          </article>
          <article>
            <EtiquetaKpi nombre="Total invertido" ayuda={ayudaKpi.totalInvertidoProveedores} />
            <strong>{moneda(totales.invertido)}</strong>
          </article>
        </div>
      </header>

      {error && !abierto && <p className="error">{error}</p>}

      <form className="filtros filtros-proveedores" onSubmit={aplicarBusqueda}>
        <label>
          Nombre
          <input
            value={nombreBorrador}
            onChange={(evento) => setNombreBorrador(evento.target.value)}
            placeholder="Proveedor"
          />
        </label>
        <div className="filtros-acciones">
          <button type="submit" className="secundario">Buscar</button>
          <button type="button" className="secundario" onClick={limpiarBusqueda} disabled={!hayFiltro}>
            Limpiar
          </button>
        </div>
      </form>

      <div className="cuerpo">
        {lista.length === 0 && <p className="vacio">No hay proveedores cargados.</p>}
        {lista.length > 0 && visibles.length === 0 && <p className="vacio">No hay proveedores con ese nombre.</p>}
        <div className="tarjetas-fechas">
          {visibles.map((item) => (
            <article key={item.id} className="tarjeta-fecha tarjeta-proveedor">
              <a href={`/proveedor/${encodeURIComponent(item.nombre)}`}>
                <span className="tarjeta-cabeza">
                  <span>{item.nombre}</span>
                </span>
                <strong>{moneda(item.totalInvertido)}</strong>
                <span>{cantidad(item.cantidadCompras)} compras</span>
              </a>
              <button
                type="button"
                className="texto icono ojo-contacto"
                aria-label="Ver contacto"
                onClick={() => abrirContacto(item)}
              >
                <IconoOjo />
              </button>
            </article>
          ))}
        </div>
      </div>

      <dialog ref={dialog} className="modal" onClick={(evento) => { if (evento.target === dialog.current) cerrar(); }} onClose={cerrar}>
        {abierto && (
          editando ? (
            <form className="formulario modal-contenido" onSubmit={guardar}>
              <header className="modal-cabeza">
                <h3>{tieneContacto(abierto) ? "Editar contacto" : "Cargar contacto"}</h3>
                <p>{abierto.nombre}</p>
              </header>
              {error && <p className="error">{error}</p>}
              <div className="grilla">
                <label>
                  Mail
                  <input type="email" value={form.mail} onChange={(evento) => setForm({ ...form, mail: evento.target.value })} />
                </label>
                <label>
                  Teléfono
                  <input value={form.telefono} onChange={(evento) => setForm({ ...form, telefono: evento.target.value })} />
                </label>
                <label>
                  WhatsApp
                  <input value={form.whatsapp} onChange={(evento) => setForm({ ...form, whatsapp: evento.target.value })} />
                </label>
                <label>
                  Monto mínimo
                  <CampoMonto value={form.montoMinimo} onChange={(montoMinimo) => setForm({ ...form, montoMinimo })} />
                </label>
                <label>
                  Acepta tarjeta
                  <select
                    value={form.aceptaTarjeta === true ? "si" : form.aceptaTarjeta === false ? "no" : ""}
                    onChange={(evento) => {
                      const valor = evento.target.value;
                      setForm({ ...form, aceptaTarjeta: valor === "si" ? true : valor === "no" ? false : null });
                    }}
                  >
                    <option value="">Sin dato</option>
                    <option value="si">Sí</option>
                    <option value="no">No</option>
                  </select>
                </label>
                <label>
                  Preparación y envío
                  <input value={form.tiempoEnvio} onChange={(evento) => setForm({ ...form, tiempoEnvio: evento.target.value })} placeholder="Por ejemplo, 3 a 5 días" />
                </label>
                <label>
                  Zona
                  <input value={form.zona} onChange={(evento) => setForm({ ...form, zona: evento.target.value })} />
                </label>
              </div>
              <div className="acciones">
                <button className="boton" type="submit" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
                <button type="button" className="secundario" onClick={() => (tieneContacto(abierto) ? setEditando(false) : cerrar())}>Cancelar</button>
              </div>
            </form>
          ) : (
            <div className="formulario modal-contenido">
              <header className="modal-cabeza">
                <h3>Contacto</h3>
                <p>{abierto.nombre}</p>
              </header>
              {copiado && <p className="nota-copiado">{copiado}</p>}
              <dl className="contacto-lista">
                <div>
                  <dt>Mail</dt>
                  <dd>{abierto.mail ? <button type="button" className="copiable" onClick={() => copiar(abierto.mail ?? "")}>{abierto.mail}</button> : "—"}</dd>
                </div>
                <div>
                  <dt>Teléfono</dt>
                  <dd>{abierto.telefono ? <button type="button" className="copiable" onClick={() => copiar(abierto.telefono ?? "")}>{abierto.telefono}</button> : "—"}</dd>
                </div>
                <div>
                  <dt>WhatsApp</dt>
                  <dd>{abierto.whatsapp ? <button type="button" className="copiable" onClick={() => copiar(abierto.whatsapp ?? "")}>{abierto.whatsapp}</button> : "—"}</dd>
                </div>
                <div>
                  <dt>Monto mínimo</dt>
                  <dd>{abierto.montoMinimo || "—"}</dd>
                </div>
                <div>
                  <dt>Acepta tarjeta</dt>
                  <dd>{textoTarjeta(abierto.aceptaTarjeta ?? null)}</dd>
                </div>
                <div>
                  <dt>Preparación y envío</dt>
                  <dd>{abierto.tiempoEnvio || "—"}</dd>
                </div>
                <div>
                  <dt>Zona</dt>
                  <dd>{abierto.zona || "—"}</dd>
                </div>
              </dl>
              <div className="acciones">
                <button type="button" className="boton" onClick={() => setEditando(true)}>Editar</button>
                <button type="button" className="secundario" onClick={cerrar}>Cerrar</button>
              </div>
            </div>
          )
        )}
      </dialog>
    </section>
  );
}
