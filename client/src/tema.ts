export type PreferenciaTema = "sistema" | "claro" | "oscuro";
export type TemaResuelto = "claro" | "oscuro";

export const CLAVE_TEMA = "alpodox-tema";

const COLOR_BARRA_CLARO = "#2f5d50";
const COLOR_BARRA_OSCURO = "#121a18";

export function leerPreferencia(): PreferenciaTema {
  try {
    const valor = localStorage.getItem(CLAVE_TEMA);
    if (valor === "claro" || valor === "oscuro" || valor === "sistema") return valor;
  } catch {
    /* almacenamiento no disponible */
  }
  return "sistema";
}

export function resolverTema(preferencia: PreferenciaTema): TemaResuelto {
  if (preferencia === "claro" || preferencia === "oscuro") return preferencia;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "oscuro" : "claro";
}

export function aplicarTema(preferencia: PreferenciaTema = leerPreferencia()) {
  const tema = resolverTema(preferencia);
  const raiz = document.documentElement;
  raiz.dataset.theme = tema;
  raiz.style.colorScheme = tema === "oscuro" ? "dark" : "light";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", tema === "oscuro" ? COLOR_BARRA_OSCURO : COLOR_BARRA_CLARO);
}

export function guardarPreferencia(preferencia: PreferenciaTema) {
  try {
    localStorage.setItem(CLAVE_TEMA, preferencia);
  } catch {
    /* almacenamiento no disponible */
  }
  aplicarTema(preferencia);
}

export function iniciarTema() {
  aplicarTema();
  const medio = window.matchMedia("(prefers-color-scheme: dark)");
  const alCambiarSistema = () => {
    if (leerPreferencia() === "sistema") aplicarTema("sistema");
  };
  medio.addEventListener("change", alCambiarSistema);
  return () => medio.removeEventListener("change", alCambiarSistema);
}
