import type { EstadoOrden } from "../ordenar";

export function OrdenMovil({
  campos,
  orden,
  onCambiar,
}: {
  campos: { id: string; etiqueta: string }[];
  orden: EstadoOrden;
  onCambiar: (orden: EstadoOrden) => void;
}) {
  return (
    <div className="orden-movil">
      <label>
        Ordenar por
        <select
          value={orden?.campo ?? ""}
          onChange={(evento) => {
            const campo = evento.target.value;
            onCambiar(campo ? { campo, dir: orden?.dir ?? "asc" } : null);
          }}
        >
          <option value="">Orden original</option>
          {campos.map((campo) => (
            <option key={campo.id} value={campo.id}>{campo.etiqueta}</option>
          ))}
        </select>
      </label>
      <label>
        Sentido
        <select
          value={orden?.dir ?? "asc"}
          disabled={!orden}
          onChange={(evento) => {
            if (!orden) return;
            onCambiar({ campo: orden.campo, dir: evento.target.value === "desc" ? "desc" : "asc" });
          }}
        >
          <option value="asc">Ascendente</option>
          <option value="desc">Descendente</option>
        </select>
      </label>
    </div>
  );
}
