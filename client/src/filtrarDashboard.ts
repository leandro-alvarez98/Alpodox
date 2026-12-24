export type FiltrosDashboard = {
  nombre: string;
  numero: string;
  proveedor: string;
};

type FilaFiltroDashboard = {
  nombre: string;
  detalle: string;
  numerosPublicacion: string;
  proveedor: string;
};

export function hayFiltrosDashboardActivos(filtros: FiltrosDashboard): boolean {
  return Boolean(filtros.nombre.trim() || filtros.numero.trim() || filtros.proveedor);
}

function normalizarNumeroFiltro(valor: string): string {
  return valor.trim().replace(/^#/, "").replace(/^mla/i, "").toLowerCase();
}

export function filtrarFilasDashboard<T extends FilaFiltroDashboard>(filas: T[], filtros: FiltrosDashboard): T[] {
  const nombreFiltro = filtros.nombre.trim().toLowerCase();
  const numeroFiltro = normalizarNumeroFiltro(filtros.numero);
  const proveedorFiltro = filtros.proveedor;

  return filas.filter((fila) => {
    const coincideNombre =
      !nombreFiltro ||
      fila.nombre.toLowerCase().includes(nombreFiltro) ||
      fila.detalle.toLowerCase().includes(nombreFiltro);

    const numeros =
      fila.numerosPublicacion === "—" ? "" : fila.numerosPublicacion.replace(/mla/gi, "").toLowerCase();
    const coincideNumero = !numeroFiltro || numeros.includes(numeroFiltro);

    const proveedoresFila = fila.proveedor.split(",").map((item) => item.trim());
    const coincideProveedor = !proveedorFiltro || proveedoresFila.includes(proveedorFiltro);

    return coincideNombre && coincideNumero && coincideProveedor;
  });
}