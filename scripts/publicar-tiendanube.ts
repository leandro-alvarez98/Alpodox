import { soltarConexion } from "../server/conexion.ts";
import { publicarElegiblesTienda } from "../server/publicacionesTienda.ts";

const resultado = await publicarElegiblesTienda();
console.log(JSON.stringify({
  creados: resultado.creados.length,
  completados: resultado.completados.length,
  omitidos: resultado.omitidos.length,
  errores: resultado.errores.length,
  detalle: resultado,
}, null, 2));
await soltarConexion();
if (resultado.errores.length > 0) process.exitCode = 1;
