import { useEffect, useState, type FormEvent } from "react";
import { listarEtiquetas, recortarEtiquetas, subirEtiquetas } from "../api";

export function Etiquetas() {
  const [archivos, setArchivos] = useState<string[]>([]);
  const [elegidos, setElegidos] = useState<File[]>([]);
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    listarEtiquetas()
      .then(setArchivos)
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron leer los PDF."));
  }, []);

  async function cargar(evento: FormEvent) {
    evento.preventDefault();
    setError("");
    setMensaje("");
    if (elegidos.length === 0) {
      setError("Elegí al menos un PDF.");
      return;
    }
    try {
      const lista = await subirEtiquetas(elegidos);
      setArchivos(lista);
      setElegidos([]);
      setMensaje("Los PDF quedaron en la lista.");
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudieron subir.");
    }
  }

  async function recortar() {
    setMensaje("");
    try {
      await recortarEtiquetas();
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "El recorte todavía no está armado.");
    }
  }

  return (
    <section className="pantalla">
      <header className="encabezado">
        <div>
          <h1>Recortar etiquetas</h1>
          <p>Subí los PDF de Mercado Libre. El recorte se arma cuando haya un ejemplo de cómo tiene que quedar la etiqueta.</p>
        </div>
      </header>

      <div className="cuerpo">
      <form className="formulario" onSubmit={cargar}>
        <label>
          Etiquetas en PDF
          <input
            type="file"
            accept="application/pdf,.pdf"
            multiple
            onChange={(evento) => setElegidos([...(evento.target.files ?? [])])}
          />
        </label>
        {elegidos.length > 0 && (
          <ul className="lista">
            {elegidos.map((archivo) => (
              <li key={archivo.name}>{archivo.name}</li>
            ))}
          </ul>
        )}
        <div className="acciones">
          <button className="boton" type="submit">Agregar a la lista</button>
          <button className="secundario" type="button" onClick={recortar} disabled={archivos.length === 0}>
            Recortar
          </button>
        </div>
      </form>

      {mensaje && <p className="ok">{mensaje}</p>}
      {error && <p className="error">{error}</p>}

      <h2>Para imprimir</h2>
      {archivos.length === 0 ? (
        <p className="vacio">Todavía no hay etiquetas cargadas.</p>
      ) : (
        <ul className="lista">
          {archivos.map((archivo) => (
            <li key={archivo}>{archivo}</li>
          ))}
        </ul>
      )}
      </div>
    </section>
  );
}
