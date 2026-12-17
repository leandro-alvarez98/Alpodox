import { useEffect, useState } from "react";
import type { ItemCatalogo } from "../api";

type Props = {
  etiqueta: string;
  value: string;
  onChange: (nombre: string) => void;
  cargar: () => Promise<ItemCatalogo[]>;
  crear?: (nombre: string) => Promise<ItemCatalogo>;
  textoAlta?: string;
  placeholderAlta?: string;
  elegirPrimero?: boolean;
};

export function SelectorCatalogo({
  etiqueta,
  value,
  onChange,
  cargar,
  crear,
  textoAlta,
  placeholderAlta,
  elegirPrimero = false,
}: Props) {
  const [lista, setLista] = useState<ItemCatalogo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mostrarAlta, setMostrarAlta] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function recargar(): Promise<ItemCatalogo[]> {
    const items = await cargar();
    setLista(items);
    return items;
  }

  useEffect(() => {
    recargar()
      .then((items) => {
        if (elegirPrimero && !value && items.length > 0) onChange(items[0].nombre);
      })
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo cargar el catálogo."))
      .finally(() => setCargando(false));
  }, []);

  const extra = value && !lista.some((item) => item.nombre === value) ? [{ id: `actual-${value}`, nombre: value }] : [];
  const opciones = [...extra, ...lista];

  async function enviarAlta() {
    setError("");
    setGuardando(true);
    if (!crear) return;
    try {
      const item = await crear(nuevoNombre);
      await recargar();
      onChange(item.nombre);
      setNuevoNombre("");
      setMostrarAlta(false);
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="selector-proveedor">
      <label>
        {etiqueta}
        <select value={value} onChange={(evento) => onChange(evento.target.value)} required disabled={cargando}>
          {cargando && <option value="">Cargando…</option>}
          {!cargando && opciones.length === 0 && <option value="">No hay opciones</option>}
          {!cargando && !value && <option value="">Elegí una opción</option>}
          {opciones.map((item) => (
            <option key={item.id} value={item.nombre}>
              {item.nombre}
            </option>
          ))}
        </select>
      </label>
      {crear && !mostrarAlta ? (
        <button type="button" className="texto" onClick={() => setMostrarAlta(true)}>
          {textoAlta}
        </button>
      ) : crear ? (
        <div className="alta-proveedor">
          <label>
            {placeholderAlta}
            <input value={nuevoNombre} onChange={(evento) => setNuevoNombre(evento.target.value)} autoFocus />
          </label>
          <button type="button" className="secundario" disabled={guardando || !nuevoNombre.trim()} onClick={() => void enviarAlta()}>
            {guardando ? "Guardando…" : "Guardar"}
          </button>
          <button
            type="button"
            className="texto"
            onClick={() => {
              setMostrarAlta(false);
              setNuevoNombre("");
              setError("");
            }}
          >
            Cancelar
          </button>
        </div>
      ) : null}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
