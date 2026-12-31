import { CAJAS_PAGADORAS, DESDE_DEVOLUCION } from "./api";
import { ESTADO_STOCK_UNIFICADO, nombreEstadoAviso } from "./stockPublicaciones";

/** Misma cuenta que elige la publicación principal en el cálculo. */
export const CUENTA_PACK_PRINCIPAL = "Alpodox";

export function fechaCorta(iso: string): string {
  const [anio, mes, dia] = iso.split("-");
  if (!anio || !mes || !dia) return iso;
  return `${dia}/${mes}/${anio}`;
}

function cajasNegocio(): string {
  if (CAJAS_PAGADORAS.length < 2) return CAJAS_PAGADORAS[0] ?? "";
  return `${CAJAS_PAGADORAS.slice(0, -1).join(", ")} y ${CAJAS_PAGADORAS[CAJAS_PAGADORAS.length - 1]}`;
}

export function textoPackPrincipal(): string {
  return `Usa el pack más chico de ${CUENTA_PACK_PRINCIPAL}, o el más chico de todas las publicaciones si no hay ninguna en ${CUENTA_PACK_PRINCIPAL}.`;
}

function estadoStock(): string {
  return nombreEstadoAviso(ESTADO_STOCK_UNIFICADO);
}

export const ayudaKpi = {
  productos: "Cuenta los productos que siguen en la lista. Un producto dado de baja no entra.",
  productosStock: "Cuenta los productos de la lista actual. Un filtro de nombre o proveedor achica ese número.",
  publicacionesAlpodox:
    "Cuenta los avisos cargados en Alpodox de los productos que siguen en la lista. Entran también los pausados o inactivos: no se filtra por el estado de Mercado Libre.",
  publicacionesAlp:
    "Cuenta los avisos cargados en ALP de los productos que siguen en la lista. Entran también los pausados o inactivos: no se filtra por el estado de Mercado Libre.",
  publicaciones:
    "Cuenta los avisos cargados de los productos que siguen en la lista, en Alpodox y en ALP. No cuenta solo los activos de Mercado Libre: un aviso pausado o inactivo también entra.",
  totalInvertidoProductos:
    "Suma la mercadería de las compras de los productos que siguen en la lista: cantidad de paquetes por el costo de cada paquete. No resta el descuento del día ni suma el envío.",
  totalGastado: "Suma el total de los gastos que quedan después de los filtros de esta pantalla.",
  reinversion(caja: string): string {
    return `Suma lo pagado por ${caja} y las devoluciones que salieron de ${caja}, entre los gastos que quedan después de los filtros. Una devolución sin cuenta no entra.`;
  },
  pendienteDevolver: `Suma lo que falta devolver de todos los gastos, sin seguir los filtros de esta pantalla. Desde el ${fechaCorta(DESDE_DEVOLUCION)}, un gasto pagado por una persona se devuelve. ${cajasNegocio()} son las cajas del negocio y no generan deuda. Lo anterior a esa fecha fue inversión.`,
  aDevolverPersona(persona: string): string {
    return `Suma lo que falta devolverle a ${persona} de todos sus gastos, sin seguir los filtros. Desde el ${fechaCorta(DESDE_DEVOLUCION)}, si pagó esa persona hay que devolverle lo que todavía no se cubrió. ${cajasNegocio()} no entran. Lo anterior a esa fecha fue inversión.`;
  },
  totalRepartido: "Suma el monto de los retiros que quedan después de los filtros de esta pantalla.",
  gananciaPersona(persona: string): string {
    return `Suma lo que se llevó ${persona} en los retiros que quedan después de los filtros.`;
  },
  gananciaCuenta(cuenta: string): string {
    return `Suma los retiros que salieron de ${cuenta}, entre los que quedan después de los filtros.`;
  },
  comprasRegistradas: "Suma las fechas de compra de todos los proveedores. Cada fecha cuenta una vez, no la cantidad de productos de ese día.",
  totalInvertidoProveedores:
    "Suma, de todos los proveedores, la mercadería de cada fecha, resta el descuento del día y suma el envío.",
  totalInvertidoProveedor: "Suma la mercadería de las fechas de ese proveedor, resta el descuento del día y suma el envío.",
  unidadesTotales: "Suma las unidades de todas las compras de este producto.",
  costoPaquete: `Es el costo de la mercadería de un pack de venta: el costo por unidad por las unidades de ese pack. ${textoPackPrincipal()} No incluye envío ni descuento, y no es el precio publicado.`,
  paquetesComprados: `Dice cuántos packs de venta se pueden armar con las unidades compradas: unidades totales divididas por el mismo pack. ${textoPackPrincipal()} Es el histórico de la compra, no el stock actual.`,
  stockUnificado: `Suma el stock de las publicaciones de Mercado Libre cuyo estado leído es ${estadoStock()} y el de la ficha de Tienda Nube si está publicada. Una pausada no vende, por eso ese stock no entra. Una pausada no debería tener stock: si todavía figura, es un error que quedó. Lo mismo vale para una inactiva.`,
  totalVendido:
    "Suma los packs vendidos de todas las publicaciones que tienen número, también las pausadas o inactivas, y los de Tienda Nube. No se filtra por el estado del aviso.",
  totalInvertidoProducto: "Suma el costo de la mercadería de las compras de este producto. No resta el descuento del día ni suma el envío.",
  costoFabricacion: "Es lo que cuesta armar un pote de ese envase: el mismo número que usa la ganancia de las publicaciones.",
  costoFabricacionProducto: "Es lo que cuesta fabricar una unidad: por cada insumo, el total pagado dividido por la cantidad. Ese número usa la ganancia de las publicaciones.",
  noCoinciden:
    "Cuenta los productos comprados cuyo stock más lo vendido no da lo mismo que los paquetes comprados. El stock y lo vendido siguen las mismas reglas que el detalle.",
  hayDeMas: "Cuenta los productos donde stock más vendido es mayor que lo comprado: hay más cantidad de la que entró.",
  hayDeMenos: "Cuenta los productos donde stock más vendido es menor que lo comprado: falta stock o falta una compra.",
  vendidoPeriodo: "Suma lo cobrado en los pedidos pagados del período y de la cuenta elegida.",
  comision: "Suma la comisión de esas mismas ventas.",
  envioNuestro: "Suma el envío a cargo nuestro de esas mismas ventas.",
  publicidad: "Suma la publicidad y los otros cargos de la plataforma en ese período.",
  costoMercaderia: "Suma el costo de la mercadería vendida: costo por unidad por el pack de esa venta, por la cantidad.",
  gastosNegocio:
    "Suma los gastos del mismo período, sin volver a contar la mercadería. Si la plataforma ya leyó publicidad y otros cargos, esas filas cargadas a mano tampoco se restan de nuevo. El monto es el total menos lo ya devuelto.",
  queda:
    "Es vendido, menos comisión, menos envío a cargo nuestro, menos publicidad y otros cargos, menos el costo de la mercadería y menos los gastos del negocio. Si falta leer una cuenta, queda en blanco.",
  ventasDia: "Cuenta las ventas pagadas de hoy y las de días anteriores que siguen pendientes de despacho, en Alpodox, ALP y Tienda Nube. Cada producto de un pedido cuenta aparte.",
  pendientesDia: "Cuenta las ventas de la lista cuyo envío todavía está pendiente de despacho, de hoy o de días anteriores.",
  enCaminoDia: "Cuenta las ventas de hoy cuyo envío ya está en camino o entregado.",
  relevamientoRevisar: "Cuenta las publicaciones de Mercado Libre que ya cumplieron 30 o 45 días, no vendieron y todavía no se marcaron como revisadas.",
  relevamientoVendieron: "Cuenta las publicaciones de Mercado Libre que ya cumplieron 30 días y tienen al menos un pack vendido.",
  relevamientoRevisadas: "Cuenta las publicaciones que ya se marcaron como revisadas en el hito que les toca ahora.",
};
