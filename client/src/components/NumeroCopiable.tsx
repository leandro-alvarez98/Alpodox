import { useState } from "react";

function copiarTexto(valor: string, alCopiar: () => void) {
  const respaldo = () => {
    const area = document.createElement("textarea");
    area.value = valor;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  };
  void navigator.clipboard.writeText(valor).then(alCopiar).catch(() => {
    if (respaldo()) alCopiar();
  });
}

export function NumeroCopiable({ numero }: { numero: string | null }) {
  const [aviso, setAviso] = useState("");
  if (!numero) return "—";
  return (
    <button
      type="button"
      className="copiable"
      aria-label={`Copiar número ${numero}`}
      onClick={() => copiarTexto(numero, () => {
        setAviso("Copiado");
        window.setTimeout(() => setAviso(""), 1500);
      })}
    >
      {aviso || numero}
    </button>
  );
}
