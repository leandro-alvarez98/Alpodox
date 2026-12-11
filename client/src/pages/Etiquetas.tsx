import { useState } from "react";
import { elegirCarpeta, recortarCarpetaEtiquetas } from "../api";

const CARPETA_INICIAL = "E:\\ALPODOX\\Etiquetas";

function enEstaPc(): boolean {
  return window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
}

export function Etiquetas() {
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

  async function recortar() {
    setError("");
    setAvisos([]);
    if (!local) return;
    if (!carpeta.trim()) {
      setError("Escribí la carpeta donde están las etiquetas.");
      return;
    }
    setOcupado(true);
    try {
      const archivos = await recortarCarpetaEtiquetas(carpeta);
      if (archivos.length === 0) {
        setError("En esa carpeta no hay PDF.");
        return;
      }
      setAvisos(archivos.map((archivo) => ({ nombre: archivo.nombre, texto: archivo.detalle })));
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo recortar la carpeta.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Recortar etiquetas</h1>
          <p>
            Los PDF de Mercado Libre traen la etiqueta en la primera página y una segunda que no se imprime. En esta PC,
            todos los PDF de la carpeta quedan en una sola página, del tamaño de la etiqueta, y el archivo original se
            reemplaza. El dibujo no se convierte a imagen, así la impresión no se pixela.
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
              <button className="boton" type="button" onClick={recortar} disabled={ocupado}>
                {ocupado ? "Recortando…" : "Recortar etiquetas"}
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
