import type { ReactNode } from "react";

export type PantallaNav =
  | "productos"
  | "proveedores"
  | "gastos"
  | "devolver"
  | "ganancias"
  | "facturas"
  | "estadisticas"
  | "relevamiento"
  | "ventas"
  | "parametrias"
  | "tiendanube"
  | "mercadolibre"
  | "stock"
  | "verificar"
  | "etiquetas"
  | "videos";

const TRAZOS: Record<PantallaNav, ReactNode> = {
  productos: <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9zm8 1.2L6.8 8.2 12 11.1l5.2-2.9L12 8.7zM5.5 9.3v6.1L11 18.4v-6.1L5.5 9.3zm13 0L13 12.3v6.1l5.5-2.9V9.3z" />,
  proveedores: <path d="M8 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm8 0a3 3 0 1 1 0-6 3 3 0 0 1 0 6zM3.5 19.5v-1.2C3.5 16 5.6 14.5 8 14.5s4.5 1.5 4.5 3.8v1.2H3.5zm9.2 0v-1.2c0-1.3-.5-2.4-1.3-3.2.8-.4 1.7-.6 2.6-.6 2.4 0 4.5 1.5 4.5 3.8v1.2h-5.8z" />,
  gastos: <path d="M4 7h16v11H4V7zm2 2v2h12V9H6zm0 4v3h5v-3H6zm9 0h3v3h-3v-3zM7 4h10v2H7V4z" />,
  devolver: <path d="M12 5V2L7 6.5 12 11V8a5 5 0 1 1-5 5H5a7 7 0 1 0 7-8z" />,
  ganancias: <path d="M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zm.8 3.2h-1.6v1.1c-1.5.3-2.5 1.2-2.5 2.6 0 1.6 1.2 2.3 2.8 2.7 1.2.3 1.7.6 1.7 1.3 0 .7-.6 1.1-1.6 1.1-1.1 0-1.8-.4-2.3-1.1l-1.3.9c.6 1 1.7 1.6 3.1 1.8v1.2h1.6v-1.2c1.6-.3 2.6-1.3 2.6-2.7 0-1.7-1.2-2.4-2.9-2.8-1.1-.3-1.6-.6-1.6-1.2 0-.6.5-1 1.4-1 1 0 1.6.4 2 1l1.3-.9c-.5-.9-1.4-1.4-2.7-1.6V6.7z" />,
  facturas: <path d="M7 3h8l4 4v14H7V3zm8 1.8V8h3.2L15 4.8zM9 11h8v1.6H9V11zm0 3.2h8v1.6H9v-1.6zm0 3.2h5V19H9v-1.6z" />,
  estadisticas: <path d="M5 19V10h3v9H5zm5.5 0V5h3v14h-3zM16 19v-6h3v6h-3z" />,
  relevamiento: <path d="M5 4h14v16H5V4zm2 3h10v2H7V7zm0 4h10v2H7v-2zm0 4h6v2H7v-2z" />,
  ventas: <path d="M5 6h14v2H5V6zm0 5h14v2H5v-2zm0 5h9v2H5v-2z" />,
  parametrias: <path d="M4 7h10v2H4V7zm12 0h4v2h-4V7zM4 15h4v2H4v-2zm6 0h10v2H10v-2zM14 5.5h2v5h-2v-5zM8 13.5h2v5H8v-5z" />,
  tiendanube: <path d="M7.5 18A4.5 4.5 0 0 1 8 9.1 5.5 5.5 0 0 1 18.4 11 3.5 3.5 0 0 1 18 18H7.5z" />,
  mercadolibre: <path d="M7 7V6a5 5 0 0 1 10 0v1h2.2L18 21H6L4.8 7H7zm2 0h6V6a3 3 0 0 0-6 0v1z" />,
  stock: <path d="M4 8h16v3H4V8zm1 4h14v8H5v-8zm3-8h8v3H8V4z" />,
  verificar: <path d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm-1.1 12.2 6-6-1.4-1.4-4.6 4.6-2.1-2.1-1.4 1.4 3.5 3.5z" />,
  etiquetas: <path d="M4 11.5 11.5 4H20v8.5L12.5 20 4 11.5zM16.2 8.2a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6z" />,
  videos: <path d="M4 6h12v12H4V6zm13 3.2 4-2.2v10l-4-2.2V9.2z" />,
};

export function IconoNav({ pantalla }: { pantalla: PantallaNav }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {TRAZOS[pantalla]}
    </svg>
  );
}
