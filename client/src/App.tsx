import { useEffect, useState } from "react";
import { cerrarSesion, EVENTO_SESION_VENCIDA, haySesion } from "./api";
import { ErrorBoundary } from "./ErrorBoundary";
import { CrearProducto } from "./pages/CrearProducto";
import { Dashboard } from "./pages/Dashboard";
import { DetalleProducto } from "./pages/DetalleProducto";
import { Etiquetas } from "./pages/Etiquetas";
import { Videos } from "./pages/Videos";
import { Gastos } from "./pages/Gastos";
import { Login } from "./pages/Login";
import { Proveedor } from "./pages/Proveedor";
import { Proveedores } from "./pages/Proveedores";
import { FabricacionProducto } from "./pages/FabricacionProducto";

type EstadoSesion = "verificando" | "activa" | "inactiva";

function rutaActual(): string {
  return window.location.pathname.replace(/\/$/, "") || "/";
}

function Contenido({ ruta }: { ruta: string }) {
  if (ruta === "/nuevo") return <CrearProducto />;
  if (ruta === "/gastos") return <Gastos />;
  if (ruta === "/etiquetas") return <Etiquetas />;
  if (ruta === "/videos") return <Videos />;
  if (ruta === "/proveedores") return <Proveedores />;
  if (ruta.startsWith("/proveedor/")) {
    const nombre = decodeURIComponent(ruta.slice("/proveedor/".length));
    if (nombre) return <Proveedor nombre={nombre} />;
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
  if (ruta === "/") return <Dashboard />;
  return (
    <section>
      <h1>Página no encontrada</h1>
      <p>La ruta {ruta} no existe en Alpodox.</p>
      <a href="/">Volver al dashboard</a>
    </section>
  );
}

export function App() {
  const [, tick] = useState(0);
  const [sesion, setSesion] = useState<EstadoSesion>("verificando");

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

  async function salir() {
    await cerrarSesion();
    setSesion("inactiva");
  }

  if (sesion === "verificando") return null;
  if (sesion === "inactiva") return <Login alEntrar={() => setSesion("activa")} />;

  const ruta = rutaActual();

  return (
    <div className="app">
      <nav>
        <a className="marca" href="/">Alpodox</a>
        <a href="/" aria-current={ruta === "/" ? "page" : undefined}>Dashboard</a>
        <a href="/nuevo" aria-current={ruta === "/nuevo" ? "page" : undefined}>Crear producto</a>
        <a href="/proveedores" aria-current={ruta.startsWith("/proveedor") ? "page" : undefined}>Proveedores</a>
        <a href="/gastos" aria-current={ruta === "/gastos" ? "page" : undefined}>Gastos</a>
        <a href="/etiquetas" aria-current={ruta === "/etiquetas" ? "page" : undefined}>Recortar etiquetas</a>
        <a href="/videos" aria-current={ruta === "/videos" ? "page" : undefined}>Corregir videos</a>
        <button className="texto" type="button" onClick={salir}>Salir</button>
      </nav>
      <main>
        <ErrorBoundary>
          <Contenido ruta={ruta} />
        </ErrorBoundary>
      </main>
    </div>
  );
}