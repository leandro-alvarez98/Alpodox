import { useEffect, useRef, useState } from "react";
import { cerrarSesion, EVENTO_SESION_VENCIDA, haySesion } from "./api";
import { IconoNav, type PantallaNav } from "./components/IconoNav";
import { ErrorBoundary } from "./ErrorBoundary";
import { guardarMenuCompacto, leerMenuCompacto } from "./menuCompacto";
import { guardarPreferencia, leerPreferencia, resolverTema, type PreferenciaTema } from "./tema";
import { Dashboard } from "./pages/Dashboard";
import { DetalleProducto } from "./pages/DetalleProducto";
import { Etiquetas } from "./pages/Etiquetas";
import { Videos } from "./pages/Videos";
import { Estadisticas } from "./pages/Estadisticas";
import { Relevamiento } from "./pages/Relevamiento";
import { VentasDia } from "./pages/VentasDia";
import { Facturas } from "./pages/Facturas";
import { Devolver } from "./pages/Devolver";
import { Ganancias } from "./pages/Ganancias";
import { Gastos } from "./pages/Gastos";
import { Login } from "./pages/Login";
import { Parametrias } from "./pages/Parametrias";
import { CompraProveedor, Proveedor } from "./pages/Proveedor";
import { Proveedores } from "./pages/Proveedores";
import { FabricacionProducto } from "./pages/FabricacionProducto";
import { Tiendanube } from "./pages/Tiendanube";
import { Mercadolibre } from "./pages/Mercadolibre";
import { Stock } from "./pages/Stock";
import { Verificar } from "./pages/Verificar";

type EstadoSesion = "verificando" | "activa" | "inactiva";

const DESTINOS_NAV: { href: string; etiqueta: string; pantalla: PantallaNav; actual: (ruta: string) => boolean }[] = [
  { href: "/productos", etiqueta: "Productos", pantalla: "productos", actual: (ruta) => ruta === "/productos" },
  { href: "/proveedores", etiqueta: "Proveedores", pantalla: "proveedores", actual: (ruta) => ruta.startsWith("/proveedor") },
  { href: "/gastos", etiqueta: "Gastos", pantalla: "gastos", actual: (ruta) => ruta === "/gastos" },
  { href: "/ventas", etiqueta: "Ventas del día", pantalla: "ventas", actual: (ruta) => ruta === "/ventas" },
  { href: "/stock", etiqueta: "Stock", pantalla: "stock", actual: (ruta) => ruta === "/stock" },
  { href: "/devolver", etiqueta: "Devoluciones", pantalla: "devolver", actual: (ruta) => ruta === "/devolver" },
  { href: "/ganancias", etiqueta: "Ganancias", pantalla: "ganancias", actual: (ruta) => ruta === "/ganancias" },
  { href: "/facturas", etiqueta: "Facturas", pantalla: "facturas", actual: (ruta) => ruta === "/facturas" },
  { href: "/estadisticas", etiqueta: "Estadísticas", pantalla: "estadisticas", actual: (ruta) => ruta === "/estadisticas" },
  { href: "/relevamiento", etiqueta: "Relevamiento", pantalla: "relevamiento", actual: (ruta) => ruta === "/relevamiento" },
  { href: "/parametrias", etiqueta: "Parametrías", pantalla: "parametrias", actual: (ruta) => ruta === "/parametrias" },
  { href: "/tiendanube", etiqueta: "Tienda Nube", pantalla: "tiendanube", actual: (ruta) => ruta === "/tiendanube" },
  { href: "/mercadolibre", etiqueta: "Mercado Libre", pantalla: "mercadolibre", actual: (ruta) => ruta === "/mercadolibre" },
  { href: "/verificar", etiqueta: "Verificar", pantalla: "verificar", actual: (ruta) => ruta === "/verificar" },
  { href: "/etiquetas", etiqueta: "Recortar etiquetas", pantalla: "etiquetas", actual: (ruta) => ruta === "/etiquetas" },
  { href: "/videos", etiqueta: "Corregir videos", pantalla: "videos", actual: (ruta) => ruta === "/videos" },
];

function rutaActual(): string {
  return window.location.pathname.replace(/\/$/, "") || "/";
}

function Contenido({ ruta }: { ruta: string }) {
  if (ruta === "/gastos") return <Gastos />;
  if (ruta === "/devolver") return <Devolver />;
  if (ruta === "/ganancias") return <Ganancias />;
  if (ruta === "/facturas") return <Facturas />;
  if (ruta === "/parametrias") return <Parametrias />;
  if (ruta === "/estadisticas") return <Estadisticas />;
  if (ruta === "/relevamiento") return <Relevamiento />;
  if (ruta === "/ventas") return <VentasDia />;
  if (ruta === "/etiquetas") return <Etiquetas />;
  if (ruta === "/videos") return <Videos />;
  if (ruta === "/proveedores") return <Proveedores />;
  if (ruta.startsWith("/proveedor/")) {
    const resto = decodeURIComponent(ruta.slice("/proveedor/".length));
    const marca = "/compra/";
    const corte = resto.indexOf(marca);
    if (corte > 0) {
      const nombre = resto.slice(0, corte);
      const fecha = resto.slice(corte + marca.length);
      if (nombre && fecha) return <CompraProveedor nombre={nombre} fecha={fecha} />;
    }
    if (resto) return <Proveedor nombre={resto} />;
  }
  if (ruta.startsWith("/producto/") && ruta.endsWith("/fabricacion")) {
    const base = "/producto/";
    const resto = ruta.slice(base.length, -"/fabricacion".length);
    const id = decodeURIComponent(resto);
    if (id) return <FabricacionProducto id={id} />;
  }
  if (ruta.startsWith("/producto/")) {
    const id = decodeURIComponent(ruta.slice("/producto/".length));
    if (id) return <DetalleProducto id={id} />;
  }
  if (ruta === "/tiendanube") return <Tiendanube />;
  if (ruta === "/mercadolibre") return <Mercadolibre />;
  if (ruta === "/stock") return <Stock />;
  if (ruta === "/verificar") return <Verificar />;
  if (ruta === "/productos") return <Dashboard />;
  return (
    <section>
      <h1>Página no encontrada</h1>
      <p>La ruta {ruta} no existe en Alpodox.</p>
      <a href="/productos">Volver a Productos</a>
    </section>
  );
}

export function App() {
  const [, tick] = useState(0);
  const [sesion, setSesion] = useState<EstadoSesion>("verificando");
  const [menuSesion, setMenuSesion] = useState(false);
  const [menuTema, setMenuTema] = useState(false);
  const [menuNav, setMenuNav] = useState(false);
  const [menuCompacto, setMenuCompacto] = useState(() => leerMenuCompacto());
  const [preferenciaTema, setPreferenciaTema] = useState<PreferenciaTema>(() => leerPreferencia());
  const [temaResuelto, setTemaResuelto] = useState(() => resolverTema(leerPreferencia()));
  const menuRef = useRef<HTMLDivElement>(null);
  const menuTemaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const alCambiar = () => tick((n) => n + 1);
    window.addEventListener("popstate", alCambiar);
    return () => window.removeEventListener("popstate", alCambiar);
  }, []);

  useEffect(() => {
    haySesion()
      .then((activa) => setSesion(activa ? "activa" : "inactiva"))
      .catch(() => setSesion("inactiva"));
    const alVencer = () => setSesion("inactiva");
    window.addEventListener(EVENTO_SESION_VENCIDA, alVencer);
    return () => window.removeEventListener(EVENTO_SESION_VENCIDA, alVencer);
  }, []);

  useEffect(() => {
    if (!menuSesion) return;
    function cerrar(evento: PointerEvent) {
      if (!menuRef.current?.contains(evento.target as Node)) setMenuSesion(false);
    }
    document.addEventListener("pointerdown", cerrar);
    return () => document.removeEventListener("pointerdown", cerrar);
  }, [menuSesion]);

  useEffect(() => {
    if (!menuTema) return;
    function cerrar(evento: PointerEvent) {
      if (!menuTemaRef.current?.contains(evento.target as Node)) setMenuTema(false);
    }
    document.addEventListener("pointerdown", cerrar);
    return () => document.removeEventListener("pointerdown", cerrar);
  }, [menuTema]);

  useEffect(() => {
    const medio = window.matchMedia("(prefers-color-scheme: dark)");
    const alCambiarSistema = () => {
      if (leerPreferencia() === "sistema") setTemaResuelto(resolverTema("sistema"));
    };
    medio.addEventListener("change", alCambiarSistema);
    return () => medio.removeEventListener("change", alCambiarSistema);
  }, []);

  function elegirTema(preferencia: PreferenciaTema) {
    guardarPreferencia(preferencia);
    setPreferenciaTema(preferencia);
    setTemaResuelto(resolverTema(preferencia));
    setMenuTema(false);
  }

  function alternarMenuCompacto() {
    setMenuCompacto((compacto) => {
      const siguiente = !compacto;
      guardarMenuCompacto(siguiente);
      return siguiente;
    });
    setMenuTema(false);
    setMenuSesion(false);
  }

  async function salir() {
    await cerrarSesion();
    setSesion("inactiva");
  }

  const ruta = rutaActual();
  if (ruta === "/nuevo") {
    window.location.replace("/productos");
    return null;
  }

  if (sesion === "verificando") return null;
  if (ruta === "/" || ruta === "/catalogo" || ruta === "/ingresar") {
    if (sesion === "activa") {
      window.location.replace("/productos");
      return null;
    }
    return <Login alEntrar={() => { setSesion("activa"); window.location.assign("/productos"); }} />;
  }
  if (sesion === "inactiva") return <Login alEntrar={() => setSesion("activa")} />;

  return (
    <div className={`app${menuCompacto ? " menu-compacto" : ""}`}>
      <nav className="barra-app">
        <div className="marca-fila">
          <a
            className="marca"
            href="/productos"
            onClick={(evento) => {
              if (!window.matchMedia("(max-width: 800px)").matches) return;
              evento.preventDefault();
              setMenuTema(false);
              setMenuSesion(false);
              setMenuNav((abierto) => !abierto);
            }}
          >
            <span className="marca-completa">Alpodox</span>
            <span className="marca-corta" aria-hidden="true">A</span>
          </a>
          <button
            className="texto icono boton-menu-compacto"
            type="button"
            aria-label={menuCompacto ? "Mostrar menú" : "Ocultar menú"}
            title={menuCompacto ? "Mostrar menú" : "Ocultar menú"}
            aria-pressed={menuCompacto}
            onClick={alternarMenuCompacto}
          >
            {menuCompacto ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8.6 5 7.2 6.4 12.8 12l-5.6 5.6L8.6 19l7-7z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M15.4 5 8.4 12l7 7 1.4-1.4L11.2 12l5.6-5.6z" />
              </svg>
            )}
          </button>
        </div>
        <div className={`menu-nav${menuNav ? " abierto" : ""}`}>
          <button type="button" className="velo" aria-label="Cerrar menú" onClick={() => setMenuNav(false)} />
          <nav className="panel-nav" aria-label="Pantallas">
            <div className="panel-nav-cabecera">
              <button type="button" className="marca-panel" onClick={() => setMenuNav(false)}>Alpodox</button>
              <button type="button" className="texto icono" aria-label="Cerrar menú" onClick={() => setMenuNav(false)}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6 6.4 5z" />
                </svg>
              </button>
            </div>
            <div className="panel-nav-lista" onClick={() => setMenuNav(false)}>
              {DESTINOS_NAV.map((destino) => (
                <a key={destino.href} href={destino.href} aria-current={destino.actual(ruta) ? "page" : undefined}>
                  <IconoNav pantalla={destino.pantalla} />
                  {destino.etiqueta}
                </a>
              ))}
            </div>
          </nav>
        </div>
        <div className="nav-pc-lista">
          {DESTINOS_NAV.map((destino) => (
            <a
              key={destino.href}
              href={destino.href}
              title={destino.etiqueta}
              aria-label={destino.etiqueta}
              aria-current={destino.actual(ruta) ? "page" : undefined}
            >
              <IconoNav pantalla={destino.pantalla} />
              <span className="etiqueta-nav">{destino.etiqueta}</span>
            </a>
          ))}
        </div>
        <div className="acciones-barra">
          <div className="menu-tema" ref={menuTemaRef}>
            <button
              className="texto icono"
              type="button"
              aria-label="Apariencia"
              aria-expanded={menuTema}
              onClick={() => {
                setMenuSesion(false);
                setMenuTema((abierto) => !abierto);
              }}
            >
              {temaResuelto === "oscuro" ? (
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0-5h1.5v3H12V2zm0 17h1.5v3H12v-3zM2 11h3v1.5H2V11zm17 0h3v1.5h-3V11zM4.2 4.2l2.1 2.1-1.1 1.1-2.1-2.1 1.1-1.1zm14.5 14.5 2.1 2.1-1.1 1.1-2.1-2.1 1.1-1.1zM19.8 4.2l1.1 1.1-2.1 2.1-1.1-1.1 2.1-2.1zM6.3 17.6l1.1 1.1-2.1 2.1-1.1-1.1 2.1-2.1z" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12.1 3a9 9 0 1 0 8.9 10.4A7 7 0 0 1 12.1 3z" />
                </svg>
              )}
            </button>
            {menuTema && (
              <div className="panel" role="menu" aria-label="Apariencia">
                <button className="texto" type="button" role="menuitemradio" aria-checked={preferenciaTema === "sistema"} onClick={() => elegirTema("sistema")}>Seguir el sistema</button>
                <button className="texto" type="button" role="menuitemradio" aria-checked={preferenciaTema === "claro"} onClick={() => elegirTema("claro")}>Claro</button>
                <button className="texto" type="button" role="menuitemradio" aria-checked={preferenciaTema === "oscuro"} onClick={() => elegirTema("oscuro")}>Nocturno</button>
              </div>
            )}
          </div>
          <div className="menu-sesion" ref={menuRef}>
            <button
              className="texto icono"
              type="button"
              aria-label="Cuenta"
              aria-expanded={menuSesion}
              onClick={() => {
                setMenuTema(false);
                setMenuSesion((abierto) => !abierto);
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5v-2H5V5h5V3zm3.3 4.3 1.4 1.4L12.4 11H21v2h-8.6l2.3 2.3-1.4 1.4L8.6 12l4.7-4.7z" />
              </svg>
            </button>
            {menuSesion && (
              <div className="panel">
                <button className="texto" type="button" onClick={() => void salir()}>Cerrar sesión</button>
              </div>
            )}
          </div>
        </div>
      </nav>
      <main>
        <ErrorBoundary>
          <Contenido ruta={ruta} />
        </ErrorBoundary>
      </main>
    </div>
  );
}