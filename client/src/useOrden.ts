import { useState } from "react";
import { siguienteOrden, type EstadoOrden } from "./ordenar";

export function useOrden() {
  const [orden, setOrden] = useState<EstadoOrden>(null);

  function alternar(campo: string) {
    setOrden((actual) => siguienteOrden(actual, campo));
  }

  return { orden, setOrden, alternar };
}
