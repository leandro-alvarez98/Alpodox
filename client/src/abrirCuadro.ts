export function abrirCuadro(cuadro: HTMLDialogElement | null) {
  if (!cuadro) return;
  cuadro.tabIndex = -1;
  cuadro.showModal();
  cuadro.focus({ preventScroll: true });
}
