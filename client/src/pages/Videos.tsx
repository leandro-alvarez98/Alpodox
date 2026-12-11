import { useState } from "react";
import { corregirCarpetaVideos, elegirCarpeta } from "../api";

const CARPETA_INICIAL = "E:\\ALPODOX\\Videos Alpodox";

function enEstaPc(): boolean {
  return window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
}

export function Videos() {
  const local = enEstaPc();
  const [carpeta, setCarpeta] = useState(CARPETA_INICIAL);
  const [avisos, setAvisos] = useState<{ nombre: string; texto: string }[]>([]);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [eligiendo, setEligiendo] = useState(false);

  async function buscarCarpeta() {
    setError("");
    setEligiendo(true);
    try {
      const elegida = await elegirCarpeta(carpeta);
      if (elegida) setCarpeta(elegida);
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo abrir el explorador.");
    } finally {
      setEligiendo(false);
    }
  }

  async function corregir() {
    setError("");
    setAvisos([]);
    if (!local) return;
    if (!carpeta.trim()) {
      setError("Escribí la carpeta donde están los videos.");
      return;
    }
    setOcupado(true);
    try {
      const archivos = await corregirCarpetaVideos(carpeta);
      if (archivos.length === 0) {
        setError("En esa carpeta no hay videos mp4.");
        return;
      }
      setAvisos(archivos.map((archivo) => ({ nombre: archivo.nombre, texto: archivo.detalle })));
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo corregir la carpeta.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Corregir videos</h1>
          <p>
            Los videos bajados de WhatsApp suelen quedar en 464×832 y Mercado Libre pide más de 480×854. En esta PC,
            los mp4 de la carpeta que no llegan a esa resolución pasan a 720×1292 y el archivo original se reemplaza.
          </p>
        </div>
      </header>
      <div className="cuerpo">
        {local ? (
          <>
            <label>
              Carpeta
              <input value={carpeta} onChange={(evento) => setCarpeta(evento.target.value)} disabled={ocupado || eligiendo} />
            </label>
            <div className="acciones">
              <button className="secundario" type="button" onClick={() => void buscarCarpeta()} disabled={ocupado || eligiendo}>
                {eligiendo ? "Abriendo…" : "Elegir carpeta"}
              </button>
              <button className="boton" type="button" onClick={corregir} disabled={ocupado}>
                {ocupado ? "Corrigiendo…" : "Corregir resolución"}
              </button>
            </div>
          </>
        ) : (
          <p className="error">Esta herramienta solo funciona con Alpodox abierto en esta PC.</p>
        )}
        {error && <p className="error">{error}</p>}
        {avisos.length > 0 && (
          <ul className="lista">
            {avisos.map((aviso) => (
              <li key={aviso.nombre}>
                {aviso.nombre}: {aviso.texto}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
