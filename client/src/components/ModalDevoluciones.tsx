import { useEffect, useRef } from "react";
import { moneda, pendienteDevolver, type Gasto, type ResumenGastos } from "../api";
import { abrirCuadro } from "../abrirCuadro";
import { PanelDevoluciones } from "./PanelDevoluciones";

function dia(fecha: string): string {
  const [anio, mes, diaMes] = fecha.split("-");
  if (!anio || !mes || !diaMes) return fecha;
  return `${diaMes}/${mes}/${anio}`;
}

export function ModalDevoluciones({
  gasto,
  onCerrar,
  onActualizar,
}: {
  gasto: Gasto;
  onCerrar: () => void;
  onActualizar: (resumen: ResumenGastos) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pendiente = pendienteDevolver(gasto);

  useEffect(() => {
    abrirCuadro(dialog.current);
  }, []);

  return (
    <dialog ref={dialog} className="modal" tabIndex={-1} onClick={(evento) => { if (evento.target === dialog.current) onCerrar(); }}>
      <div className="modal-contenido">
        <header className="modal-cabeza apilada">
          <h3>Devoluciones</h3>
          <p>
            {dia(gasto.fecha)} · {gasto.descripcion}. Lo puso {gasto.pagadoPor}. Total {moneda(gasto.total)}. Falta {moneda(pendiente)}.
          </p>
        </header>
        <PanelDevoluciones gasto={gasto} onActualizar={onActualizar} onCerrar={onCerrar} />
      </div>
    </dialog>
  );
}
