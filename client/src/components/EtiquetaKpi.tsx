import { useEffect, useId, useRef, useState } from "react";

export function EtiquetaKpi({ nombre, ayuda }: { nombre: string; ayuda: string }) {
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!abierto) return;
    function cerrar(evento: PointerEvent) {
      if (!caja.current?.contains(evento.target as Node)) setAbierto(false);
    }
    document.addEventListener("pointerdown", cerrar);
    return () => document.removeEventListener("pointerdown", cerrar);
  }, [abierto]);

  return (
    <span className={`kpi-etiqueta${abierto ? " abierta" : ""}`} ref={caja}>
      <span className="kpi-nombre">{nombre}</span>
      <button
        type="button"
        className="kpi-info"
        aria-label={`Cómo se calcula ${nombre}`}
        aria-expanded={abierto}
        aria-describedby={id}
        onClick={(evento) => {
          evento.preventDefault();
          evento.stopPropagation();
          setAbierto((valor) => !valor);
        }}
      >
        i
      </button>
      <span id={id} className="kpi-ayuda" role="tooltip">
        {ayuda}
      </span>
    </span>
  );
}
