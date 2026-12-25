export type DirOrden = "asc" | "desc";

export type EstadoOrden = {
  campo: string;
  dir: DirOrden;
} | null;

const VACIOS = new Set([
  "",
  "—",
  "-",
  "falta leer",
  "falta conectar",
  "falta leer mercado libre",
  "falta leer tienda nube",
  "no se lee",
  "leyendo…",
  "leyendo...",
]);

export function siguienteOrden(actual: EstadoOrden, campo: string): EstadoOrden {
  if (actual?.campo === campo) {
    return { campo, dir: actual.dir === "asc" ? "desc" : "asc" };
  }
  return { campo, dir: "asc" };
}

export function esVacioOrden(valor: unknown): boolean {
  if (valor == null) return true;
  if (typeof valor === "number") return !Number.isFinite(valor);
  const texto = String(valor).trim().toLowerCase();
  if (VACIOS.has(texto)) return true;
  return texto.startsWith("faltan las unidades") || texto.startsWith("falta leer");
}

export function compararValores(a: unknown, b: unknown): number {
  const aVacio = esVacioOrden(a);
  const bVacio = esVacioOrden(b);
  if (aVacio && bVacio) return 0;
  if (aVacio) return 1;
  if (bVacio) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return String(a).localeCompare(String(b), "es", { numeric: true, sensitivity: "base" });
}

export function ordenarFilas<T>(
  filas: T[],
  estado: EstadoOrden,
  valor: (fila: T, campo: string) => unknown,
): T[] {
  if (!estado) return filas;
  return [...filas].sort((a, b) => {
    const va = valor(a, estado.campo);
    const vb = valor(b, estado.campo);
    const aVacio = esVacioOrden(va);
    const bVacio = esVacioOrden(vb);
    if (aVacio || bVacio) return compararValores(va, vb);
    const cmp = compararValores(va, vb);
    return estado.dir === "desc" ? -cmp : cmp;
  });
}

export function ordenPedido(campo: unknown, dir: unknown): EstadoOrden {
  const nombre = String(campo ?? "").trim();
  if (!nombre) return null;
  return { campo: nombre, dir: dir === "desc" ? "desc" : "asc" };
}
