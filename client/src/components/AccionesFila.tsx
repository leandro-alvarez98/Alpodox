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

export function IconoClip() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M16.5 6v11.5a4 4 0 0 1-8 0V5a2.5 2.5 0 0 1 5 0v10.5a1 1 0 0 1-2 0V6H10v9.5a2.5 2.5 0 0 0 5 0V5a4 4 0 0 0-8 0v12.5a5.5 5.5 0 0 0 11 0V6h-1.5z" />
    </svg>
  );
}

export function IconoOjo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fillRule="evenodd" d="M12 5C7 5 2.7 7.6 1 12c1.7 4.4 6 7 11 7s9.3-2.6 11-7c-1.7-4.4-6-7-11-7zm0 11.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9zm0-2a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />
    </svg>
  );
}

export function IconoCarrito() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM1 3v2h2l3.6 7.6-1.3 2.4A2 2 0 0 0 7 18h12v-2H7.4l1.1-2h7.4a2 2 0 0 0 1.8-1.1L21.1 6A1 1 0 0 0 20.2 4.5H5.2L4.3 3H1z" />
    </svg>
  );
}

export function IconoFoto() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21 5H3a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zm-1 12H4V7h16v10zM8.5 10.5A1.5 1.5 0 1 0 8.5 7.5a1.5 1.5 0 0 0 0 3zM6 16l3.2-3.6 2.1 2.3 2.6-3.2L18 16H6z" />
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
