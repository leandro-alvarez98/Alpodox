export const CLAVE_MENU_COMPACTO = "alpodox-menu-compacto";

export function leerMenuCompacto(): boolean {
  try {
    return localStorage.getItem(CLAVE_MENU_COMPACTO) === "1";
  } catch {
    /* almacenamiento no disponible */
  }
  return false;
}

export function guardarMenuCompacto(compacto: boolean) {
  try {
    localStorage.setItem(CLAVE_MENU_COMPACTO, compacto ? "1" : "0");
  } catch {
    /* almacenamiento no disponible */
  }
}
