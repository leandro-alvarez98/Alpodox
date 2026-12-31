import { useLayoutEffect, useRef, useState } from "react";
import { formatearMontoEnCurso, formatearMontoFinal } from "../api";

type Props = {
  value: string;
  onChange: (valor: string) => void;
  required?: boolean;
  readOnly?: boolean;
  id?: string;
  placeholder?: string;
};

function cantidadSignificativa(texto: string): number {
  return (texto.match(/[\d,]/g) ?? []).length;
}

function cursorDesdeSignificativos(texto: string, cantidad: number): number {
  if (cantidad <= 0) return texto.startsWith("$") ? Math.min(2, texto.length) : 0;
  let vistos = 0;
  for (let i = 0; i < texto.length; i += 1) {
    if (/[\d,]/.test(texto[i])) {
      vistos += 1;
      if (vistos >= cantidad) return i + 1;
    }
  }
  return texto.length;
}

export function CampoMonto({ value, onChange, required, readOnly, id, placeholder }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const cursor = useRef<number | null>(null);
  const [enfocado, setEnfocado] = useState(false);
  const mostrado = !value.trim()
    ? ""
    : enfocado
      ? formatearMontoEnCurso(value)
      : (formatearMontoFinal(value) || value);

  useLayoutEffect(() => {
    if (cursor.current == null || !ref.current) return;
    const pos = cursor.current;
    cursor.current = null;
    ref.current.setSelectionRange(pos, pos);
  }, [mostrado]);

  return (
    <input
      ref={ref}
      id={id}
      inputMode="decimal"
      value={mostrado}
      required={required}
      readOnly={readOnly}
      placeholder={placeholder}
      onFocus={() => setEnfocado(true)}
      onChange={(evento) => {
        const crudo = evento.target.value;
        const siguiente = formatearMontoEnCurso(crudo);
        const antes = cantidadSignificativa(crudo.slice(0, evento.target.selectionStart ?? crudo.length));
        cursor.current = cursorDesdeSignificativos(siguiente, antes);
        onChange(siguiente);
      }}
      onBlur={() => {
        setEnfocado(false);
        if (value.trim()) onChange(formatearMontoFinal(value));
      }}
    />
  );
}
