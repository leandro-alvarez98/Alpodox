import fs from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import { initDb, migrarGastosSiVacio } from "../server/db.ts";
import type { GastoInput } from "../server/types.ts";

const libro = path.resolve(import.meta.dirname, "../Documentos/Alpodox.xlsx");

type Fila = Map<number, string>;

function descomprimir(buffer: Buffer): Map<string, Buffer> {
  const archivos = new Map<string, Buffer>();
  let eocd = buffer.length - 22;
  while (eocd > 0 && buffer.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  if (buffer.readUInt32LE(eocd) !== 0x06054b50) throw new Error("El Excel no se pudo abrir.");
  let central = buffer.readUInt32LE(eocd + 16);
  const cantidad = buffer.readUInt16LE(eocd + 10);
  for (let n = 0; n < cantidad; n += 1) {
    if (buffer.readUInt32LE(central) !== 0x02014b50) break;
    const metodo = buffer.readUInt16LE(central + 10);
    const comprimido = buffer.readUInt32LE(central + 20);
    const nombreLen = buffer.readUInt16LE(central + 28);
    const extraLen = buffer.readUInt16LE(central + 30);
    const comentarioLen = buffer.readUInt16LE(central + 32);
    const local = buffer.readUInt32LE(central + 42);
    const nombre = buffer.subarray(central + 46, central + 46 + nombreLen).toString();
    const localNombre = buffer.readUInt16LE(local + 26);
    const localExtra = buffer.readUInt16LE(local + 28);
    const inicio = local + 30 + localNombre + localExtra;
    const datos = buffer.subarray(inicio, inicio + comprimido);
    archivos.set(nombre, metodo === 0 ? Buffer.from(datos) : inflateRawSync(datos));
    central += 46 + nombreLen + extraLen + comentarioLen;
  }
  return archivos;
}

function textos(xml: string): string[] {
  const lista: string[] = [];
  for (const si of xml.matchAll(/<si[\s>][\s\S]*?<\/si>/g)) {
    lista.push([...si[0].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((item) => item[1]).join(""));
  }
  return lista;
}

function hoja(xml: string, compartidos: string[]): Fila[] {
  const filas = new Map<number, Fila>();
  for (const celda of xml.matchAll(/<c\b([^>]*?)\/>|<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
    const atributos = celda[1] ?? celda[2] ?? "";
    const cuerpo = celda[3] ?? "";
    const ref = /r="([A-Z]+)(\d+)"/.exec(atributos);
    if (!ref || !cuerpo) continue;
    let columna = 0;
    for (const letra of ref[1]) columna = columna * 26 + (letra.charCodeAt(0) - 64);
    const fila = Number(ref[2]);
    const tipo = /t="([^"]+)"/.exec(atributos)?.[1];
    const valor = /<v>([\s\S]*?)<\/v>/.exec(cuerpo)?.[1] ?? "";
    if (!valor) continue;
    const texto = tipo === "s" ? (compartidos[Number(valor)] ?? "") : valor;
    if (!filas.has(fila)) filas.set(fila, new Map());
    filas.get(fila)!.set(columna, texto);
  }
  return [...filas.entries()].sort((a, b) => a[0] - b[0]).map((entrada) => entrada[1]);
}

function fechaExcel(serial: number): string {
  const ms = Date.UTC(1899, 11, 30) + serial * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function monto(valor: string): number | null {
  const texto = valor.trim();
  if (!texto || texto === "-") return null;
  if (texto.includes("$")) {
    const limpio = texto.replace(/\$/g, "").replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
    const n = Number(limpio);
    return Number.isFinite(n) ? n : null;
  }
  const n = Number(texto);
  return Number.isFinite(n) ? n : null;
}

function cantidadDe(valor: string): number | null {
  const texto = valor.trim();
  if (!texto) return null;
  const pares = /108\s*pares/i.exec(texto);
  if (pares) return 108;
  return monto(texto);
}

function leerGastos(): GastoInput[] {
  const archivos = descomprimir(fs.readFileSync(libro));
  const compartidos = textos(archivos.get("xl/sharedStrings.xml")?.toString("utf8") ?? "");
  const libroXml = archivos.get("xl/workbook.xml")?.toString("utf8") ?? "";
  const rels = archivos.get("xl/_rels/workbook.xml.rels")?.toString("utf8") ?? "";
  const hojaId = /name="GASTOS"[^>]*r:id="([^"]+)"/.exec(libroXml)?.[1];
  const destino = new RegExp(`Id="${hojaId}"[^>]*Target="([^"]+)"`).exec(rels)?.[1];
  if (!destino) throw new Error("No está la hoja GASTOS.");
  const ruta = destino.startsWith("xl/") ? destino : `xl/${destino.replace(/^\//, "")}`;
  const filas = hoja(archivos.get(ruta)?.toString("utf8") ?? "", compartidos);
  const gastos: GastoInput[] = [];

  for (const fila of filas) {
    const fechaRaw = (fila.get(2) ?? "").trim();
    const categoria = (fila.get(3) ?? "").trim();
    const descripcion = (fila.get(4) ?? "").trim();
    const cantidadRaw = (fila.get(5) ?? "").trim();
    const precioRaw = (fila.get(6) ?? "").trim();
    const pagadoPor = (fila.get(7) ?? "").trim();
    if (!categoria && !descripcion) continue;
    if (/^inversi[oó]n inicial$/i.test(categoria)) continue;
    const serial = Number(fechaRaw);
    if (!Number.isFinite(serial)) continue;
    const pagado = monto(precioRaw);
    if (pagado === null || pagado <= 0) continue;
    const cantidad = cantidadDe(cantidadRaw) ?? 1;
    if (cantidad <= 0) continue;
    gastos.push({
      fecha: fechaExcel(serial),
      categoria,
      descripcion: descripcion || categoria,
      cantidad,
      precio: pagado / cantidad,
      pagadoPor,
    });
  }

  return gastos;
}

initDb();
const gastos = leerGastos();
const entro = migrarGastosSiVacio(gastos);
const total = gastos.reduce((suma, gasto) => suma + gasto.cantidad * gasto.precio, 0);
console.log(`${entro ? "migrados" : "ya estaban"} ${gastos.length} gastos, total ${Math.round(total)}`);
