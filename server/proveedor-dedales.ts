/** Proveedor por fecha para DEDALES DE SILICONA (AAAA-MM-DD). */
export const PROVEEDOR_DEDALES_POR_FECHA: Record<string, string> = {
  "2026-06-02": "Temu",
  "2026-07-28": "Temu",
  "2026-09-28": "Temu",
  "2026-10-02": "Temu",
  "2026-10-08": "Temu",
  "2026-10-21": "Temu",
  "2026-10-26": "Temu",
  "2026-11-09": "AliExpress",
  "2026-10-12": "Shein",
  "2026-11-26": "Shein",
  "2026-11-30": "Shein",
};

export function proveedorDedales(fecha: string): string {
  return PROVEEDOR_DEDALES_POR_FECHA[fecha] ?? "Sin asignar";
}