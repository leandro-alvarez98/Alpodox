export function IconoEditar() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
    </svg>
  );
}

export function IconoEliminar() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 3h6l1 2h4v2H4V5h4l1-2zm1 6h2v9h-2V9zm4 0h2v9h-2V9zM7 9h2v9H7V9z" />
    </svg>
  );
}

export function AccionesFila({
  onEditar,
  onEliminar,
}: {
  onEditar: () => void;
  onEliminar: () => void;
}) {
  return (
    <span className="acciones-fila">
      <button type="button" className="texto icono" aria-label="Editar" onClick={onEditar}>
        <IconoEditar />
      </button>
      <button type="button" className="texto icono" aria-label="Eliminar" onClick={onEliminar}>
        <IconoEliminar />
      </button>
    </span>
  );
}
