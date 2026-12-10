import { useState } from "react";
import { corregirVideo } from "../api";

type Elegido = FileSystemFileHandle;

type Aviso = { nombre: string; texto: string };

type AbrirVideos = (opciones: {
  multiple?: boolean;
  mode?: "read" | "readwrite";
  types?: { description: string; accept: Record<string, string[]> }[];
}) => Promise<FileSystemFileHandle[]>;

function selectorLocal(): AbrirVideos | undefined {
  return (window as unknown as { showOpenFilePicker?: AbrirVideos }).showOpenFilePicker;
}

export function Videos() {
  const [elegidos, setElegidos] = useState<Elegido[]>([]);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function seleccionar() {
    setError("");
    const abrir = selectorLocal();
    if (!abrir) {
      setError("Abrí Alpodox en Chrome o Edge para elegir los videos y reemplazarlos.");
      return;
    }
    try {
      const handles = await abrir({
        multiple: true,
        mode: "readwrite",
        types: [{ description: "Videos", accept: { "video/mp4": [".mp4"] } }],
      });
      setElegidos(handles);
      setAvisos([]);
    } catch (causa: unknown) {
      if (causa instanceof DOMException && causa.name === "AbortError") return;
      setError(causa instanceof Error ? causa.message : "No se pudieron elegir los videos.");
    }
  }

  async function corregir() {
    setError("");
    setAvisos([]);
    if (elegidos.length === 0) {
      setError("Elegí al menos un video.");
      return;
    }
    setOcupado(true);
    const resultado: Aviso[] = [];
    try {
      for (const handle of elegidos) {
        try {
          const archivo = await handle.getFile();
          const estado = await corregirVideo(archivo);
          if (estado.estado === "corregido") {
            const destino = await handle.createWritable();
            await destino.write(estado.blob);
            await destino.close();
            resultado.push({ nombre: handle.name, texto: "Resolución corregida. El archivo original quedó reemplazado." });
          } else {
            resultado.push({ nombre: handle.name, texto: "Ya supera 480×854. No se modificó." });
          }
        } catch (causa: unknown) {
          resultado.push({
            nombre: handle.name,
            texto: causa instanceof Error ? causa.message : "No se pudo corregir.",
          });
        }
      }
      setAvisos(resultado);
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
            Los videos bajados de WhatsApp suelen quedar en 464×832 y Mercado Libre pide más de 480×854. Elegí los mp4
            y corregí la resolución. El archivo original se reemplaza. Tiene que estar Alpodox abierto en esta PC.
          </p>
        </div>
      </header>
      <div className="cuerpo">
        <div className="acciones">
          <button className="boton" type="button" onClick={seleccionar} disabled={ocupado}>
            Seleccionar videos
          </button>
          <button className="secundario" type="button" onClick={corregir} disabled={ocupado || elegidos.length === 0}>
            {ocupado ? "Corrigiendo…" : "Corregir resolución"}
          </button>
        </div>
        {elegidos.length > 0 && (
          <ul className="lista">
            {elegidos.map((handle) => (
              <li key={handle.name}>{handle.name}</li>
            ))}
          </ul>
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
