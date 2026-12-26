import { useEffect, useState, type FormEvent } from "react";
import { crearProveedor, listarProveedores, type Proveedor } from "../api";

type Props = {
  value: string;
  onChange: (nombre: string) => void;
  etiqueta?: string;
  permitirAlta?: boolean;
  requerido?: boolean;
};

export function SelectorProveedor({ value, onChange, etiqueta = "Proveedor", permitirAlta = true, requerido = true }: Props) {
  const [lista, setLista] = useState<Proveedor[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mostrarAlta, setMostrarAlta] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function recargar(): Promise<Proveedor[]> {
    const proveedores = await listarProveedores();
    setLista(proveedores);
    return proveedores;
  }

  useEffect(() => {
    recargar()
      .then((proveedores) => {
        if (requerido && !value && proveedores.length > 0) onChange(proveedores[0].nombre);
      })
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudieron cargar los proveedores."))
      .finally(() => setCargando(false));
  }, []);

  async function enviarAlta(evento: FormEvent) {
    evento.preventDefault();
    setError("");
    setGuardando(true);
    try {
      const proveedor = await crearProveedor(nuevoNombre);
      await recargar();
      onChange(proveedor.nombre);
      setNuevoNombre("");
      setMostrarAlta(false);
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar el proveedor.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="selector-proveedor">
      <label>
        {etiqueta}
        <select value={value} onChange={(evento) => onChange(evento.target.value)} required={requerido} disabled={cargando}>
          {cargando && <option value="">Cargando…</option>}
          {!cargando && lista.length === 0 && <option value="">No hay proveedores</option>}
          {!cargando && lista.length > 0 && !requerido && <option value="">Elegí un proveedor</option>}
          {lista.map((item) => (
            <option key={item.id} value={item.nombre}>
              {item.nombre}
            </option>
          ))}
        </select>
      </label>
      {permitirAlta && !mostrarAlta && (
        <button type="button" className="texto" onClick={() => setMostrarAlta(true)}>
          Agregar nuevo proveedor
        </button>
      )}
      {permitirAlta && mostrarAlta && (
        <form className="alta-proveedor" onSubmit={enviarAlta}>
          <label>
            Nombre del proveedor
            <input value={nuevoNombre} onChange={(evento) => setNuevoNombre(evento.target.value)} required autoFocus />
          </label>
          <button type="submit" className="secundario" disabled={guardando}>
            {guardando ? "Guardando…" : "Guardar proveedor"}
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
        </form>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}