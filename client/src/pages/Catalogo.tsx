import { useEffect, useState } from "react";
import { CORREO, TELEFONO, WHATSAPP } from "../contacto";

type Item = {
  id: string;
  nombre: string;
  detalle: string;
  origen: "compra" | "fabricacion";
  imagen: string | null;
  precioPublicado: number | null;
  unidades: number | null;
};

const GRUPOS = [
  "Discos de podología",
  "Fresas y repuestos",
  "Cuidado de uñas",
  "Pies y callos",
  "Medias",
  "Otros",
] as const;

type Grupo = (typeof GRUPOS)[number];

const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

function sinTilde(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function grupoDe(item: Item): Grupo {
  const nombre = sinTilde(item.nombre);
  if (item.origen === "fabricacion" || nombre.startsWith("disco")) return "Discos de podología";
  if (/fresa|broca|vastago|banda de lijado|repuesto de callo|repuesto de lima|torno/.test(nombre)) return "Fresas y repuestos";
  if (/alicate|corta una|lima|escofina|pinza/.test(nombre)) return "Cuidado de uñas";
  if (/media|soquete/.test(nombre)) return "Medias";
  if (/almohadilla|callo|plantilla|separador|protector|dedal|talonera|puntera|metatarso|dedo|talon/.test(nombre)) return "Pies y callos";
  return "Otros";
}

function enlaceCorreo(asunto: string, cuerpo: string): string {
  return `mailto:${CORREO}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
}

function enlaceWhatsapp(texto: string): string | null {
  const numero = WHATSAPP.replace(/\D/g, "");
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

function precioDe(item: Item): string {
  if (item.precioPublicado == null) return "Consultar";
  const monto = pesos.format(item.precioPublicado);
  if (item.unidades != null && item.unidades > 1) return `${monto} · pack de ${item.unidades}`;
  return monto;
}

export function Catalogo() {
  const [productos, setProductos] = useState<Item[] | null>(null);
  const [error, setError] = useState("");
  const [grupo, setGrupo] = useState<Grupo | "Todos">("Todos");
  const textoGeneral = "Hola, quiero consultar por los productos de Alpodox.";
  const pedidoGeneral = enlaceWhatsapp(textoGeneral);
  const correoGeneral = enlaceCorreo("Consulta Alpodox", textoGeneral);

  useEffect(() => {
    fetch("/api/catalogo")
      .then(async (respuesta) => {
        if (!respuesta.ok) throw new Error("No se pudo cargar el catálogo.");
        const cuerpo = (await respuesta.json()) as { productos: Item[] };
        setProductos(cuerpo.productos);
      })
      .catch((causa: unknown) => {
        setError(causa instanceof Error ? causa.message : "No se pudo cargar el catálogo.");
        setProductos([]);
      });
  }, []);

  return (
    <div className="catalogo-publico">
      <header className="catalogo-portada">
        <a className="catalogo-ingresar" href="/ingresar">Ingresar</a>
        <img src="/marca-alpodox.png" alt="Alpodox. Productos y Servicios podológicos" />
      </header>
      <section className="catalogo-intro">
        <h1>Fabricamos discos para podología</h1>
        <p>
          En distintos granos. También vendemos cuidado de pies, uñas y medias.
          El pedido es directo, por fuera de Mercado Libre.
        </p>
        <div className="catalogo-contactos">
          {TELEFONO && <a className="catalogo-tel" href={`tel:${TELEFONO.replace(/\s/g, "")}`}>{TELEFONO}</a>}
          {pedidoGeneral && (
            <a className="boton" href={pedidoGeneral} target="_blank" rel="noreferrer">
              Escribinos por WhatsApp
            </a>
          )}
          <a className="boton catalogo-correo" href={correoGeneral}>Escribinos por correo</a>
        </div>
      </section>
      {error && <p className="error">{error}</p>}
      {productos === null && <p>Cargando productos…</p>}
      {productos && productos.length === 0 && !error && <p>Todavía no hay productos para mostrar.</p>}
      {productos && productos.length > 0 && (
        <div className="catalogo-filtros" role="group" aria-label="Categorías">
          <button type="button" className={grupo === "Todos" ? "activo" : ""} onClick={() => setGrupo("Todos")}>
            Todos
          </button>
          {GRUPOS.filter((nombre) => productos.some((item) => grupoDe(item) === nombre)).map((nombre) => (
            <button key={nombre} type="button" className={grupo === nombre ? "activo" : ""} onClick={() => setGrupo(nombre)}>
              {nombre}
            </button>
          ))}
        </div>
      )}
      <ul className="catalogo-grilla">
        {productos?.filter((item) => grupo === "Todos" || grupoDe(item) === grupo).map((item) => {
          const texto = `Hola, quiero consultar: ${item.nombre}`;
          const pedido = enlaceWhatsapp(texto);
          const correo = enlaceCorreo(`Consulta: ${item.nombre}`, texto);
          return (
            <li key={item.id} className="catalogo-card">
              {item.imagen ? (
                <img src={`/api/catalogo/fotos/${encodeURIComponent(item.imagen)}`} alt="" />
              ) : (
                <div className="catalogo-sin-foto">Sin foto</div>
              )}
              <div className="catalogo-cuerpo">
                {item.origen === "fabricacion" && <p className="catalogo-origen">Fabricación propia</p>}
                <h2>{item.nombre}</h2>
                {item.detalle && <p>{item.detalle}</p>}
                <p className="catalogo-precio">{precioDe(item)}</p>
                <div className="catalogo-pedidos">
                  {pedido && (
                    <a className="boton" href={pedido} target="_blank" rel="noreferrer">
                      Pedir por WhatsApp
                    </a>
                  )}
                  <a className="boton catalogo-correo" href={correo}>Pedir por correo</a>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <footer className="catalogo-pie">
        <p>Alpodox · pedidos directos al fabricante y al local.</p>
        {TELEFONO && <p>{TELEFONO}</p>}
        {pedidoGeneral && (
          <p>
            <a href={pedidoGeneral} target="_blank" rel="noreferrer">WhatsApp</a>
            {" · "}
            <a href={correoGeneral}>{CORREO}</a>
          </p>
        )}
      </footer>
    </div>
  );
}
