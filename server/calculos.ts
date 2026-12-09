export function costoTotal(cantidadPaquetes: number, costoPorPaquete: number): number {
  return cantidadPaquetes * costoPorPaquete;
}

export function unidadesDeCompra(unidadesPorPaquete: number, cantidadPaquetes: number): number {
  return unidadesPorPaquete * cantidadPaquetes;
}

export function costoUnitarioPromedio(
  compras: { cantidadPaquetes: number; costoPorPaquete: number; unidadesPorPaquete: number }[],
): number {
  let costo = 0;
  let unidades = 0;
  for (const compra of compras) {
    costo += costoTotal(compra.cantidadPaquetes, compra.costoPorPaquete);
    unidades += unidadesDeCompra(compra.unidadesPorPaquete, compra.cantidadPaquetes);
  }
  if (unidades === 0) return 0;
  return costo / unidades;
}

export function costoBase(costoPorUnidad: number, unidadesPorPaqueteVenta: number): number {
  return costoPorUnidad * unidadesPorPaqueteVenta;
}

export function ganancia(totalRecibido: number, base: number): number {
  return totalRecibido - base;
}

/** Mismo criterio que la hoja: ganancia / costo base. En los discos, 16255 / 405 = 40,14. */
export function relacionGanancia(gananciaPublicacion: number, base: number): number {
  if (base === 0) return 0;
  return gananciaPublicacion / base;
}

export function totalInvertido(
  compras: { cantidadPaquetes: number; costoPorPaquete: number }[],
): number {
  return compras.reduce((suma, compra) => suma + costoTotal(compra.cantidadPaquetes, compra.costoPorPaquete), 0);
}
