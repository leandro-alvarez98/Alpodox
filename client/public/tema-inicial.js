(function () {
  var preferencia = "sistema";
  try {
    var guardado = localStorage.getItem("alpodox-tema");
    if (guardado === "claro" || guardado === "oscuro" || guardado === "sistema") preferencia = guardado;
  } catch (e) {}
  var oscuro = preferencia === "oscuro" || (preferencia === "sistema" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  var tema = oscuro ? "oscuro" : "claro";
  document.documentElement.dataset.theme = tema;
  document.documentElement.style.colorScheme = oscuro ? "dark" : "light";
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", oscuro ? "#121a18" : "#2f5d50");
})();
