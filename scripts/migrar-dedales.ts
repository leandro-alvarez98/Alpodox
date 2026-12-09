import fs from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import { proveedorDedales } from "../server/proveedor-dedales.ts";
import { imagenesDir, initDb, migrarSiNoExiste, type ProductoMigrado } from "../server/db.ts";

const libro = path.resolve(import.meta.dirname, "../Documentos/Alpodox.xlsx");
const fotoOrigen = path.resolve(
  "C:/Users/Usuario/.cursor/projects/e-ALPODOX-Alpodox/assets/image-c6ca6ac7-c7b4-49dd-901d-773e09ad2449.png",
);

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

function numero(valor: string | undefined): number | null {
  if (!valor || !valor.trim()) return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

function fechaExcel(serial: number): string {
  const ms = Date.UTC(1899, 11, 30) + serial * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function nombreLimpio(valor: string): string {
  return valor.replace(/\s+/g, " ").trim();
}

function tituloDe(nombre: string, pack: number): string {
  if (nombre === "Rollos de cinta") return `Cinta x${pack}`;
  if (nombre === "DEDAL COSTURA") return `Dedal costura x${pack}`;
  if (nombre === "DEDAL COMPLETO COLOR PIEL") return `Dedal color piel x${pack}`;
  return `Dedal x${pack}`;
}

function leerProductos(): ProductoMigrado[] {
  const archivos = descomprimir(fs.readFileSync(libro));
  const compartidos = textos(archivos.get("xl/sharedStrings.xml")?.toString("utf8") ?? "");
  const libroXml = archivos.get("xl/workbook.xml")?.toString("utf8") ?? "";
  const rels = archivos.get("xl/_rels/workbook.xml.rels")?.toString("utf8") ?? "";
  const hojaId = /name="DEDALES Y CINTAS"[^>]*r:id="([^"]+)"/.exec(libroXml)?.[1];
  const destino = new RegExp(`Id="${hojaId}"[^>]*Target="([^"]+)"`).exec(rels)?.[1];
  if (!destino) throw new Error("No está la hoja DEDALES Y CINTAS.");
  const ruta = destino.startsWith("xl/") ? destino : `xl/${destino.replace(/^\//, "")}`;
  const xmlHoja = archivos.get(ruta)?.toString("utf8") ?? "";
  const filas = hoja(xmlHoja, compartidos);

  const productos = new Map<string, ProductoMigrado & { packVenta: number }>();
  let actual: (ProductoMigrado & { packVenta: number }) | null = null;
  let modo: "compras" | "detalle-pack" | "detalle-precio" | "espera-encabezado" | null = null;

  const tomar = (nombre: string) => {
    const clave = nombreLimpio(nombre);
    let producto = productos.get(clave);
    if (!producto) {
      producto = { nombre: clave, detalle: clave === "Rollos de cinta" ? "Marrón" : "", imagen: null, compras: [], publicaciones: [], packVenta: 0 };
      productos.set(clave, producto);
    }
    actual = producto;
    return producto;
  };

  for (const fila of filas) {
    const c1 = (fila.get(1) ?? "").trim();
    const c2 = (fila.get(2) ?? "").trim();
    if (/^fecha de compra/i.test(c1)) {
      modo = "compras";
      continue;
    }
    if (/detalle/i.test(c1)) {
      if (/cinta/i.test(c1) && actual) actual.detalle = "Marrón";
      modo = "espera-encabezado";
      continue;
    }
    if (modo === "espera-encabezado") {
      modo = /^unidades/i.test(c1) ? "detalle-pack" : "detalle-precio";
      continue;
    }
    if (modo === "compras") {
      const unidades = numero(fila.get(3));
      const paquetes = numero(fila.get(4));
      const costo = numero(fila.get(5));
      const fecha = numero(c1);
      if (!c2 || unidades === null || paquetes === null || costo === null || fecha === null) continue;
      const producto = tomar(c2);
      const pack = numero(fila.get(10));
      if (pack) producto.packVenta = pack;
      const fechaIso = fechaExcel(fecha);
      producto.compras.push({
        fecha: fechaIso,
        proveedor: producto.nombre === "DEDALES DE SILICONA" ? proveedorDedales(fechaIso) : "Sin asignar",
        unidadesPorPaquete: unidades,
        cantidadPaquetes: paquetes,
        costoPorPaquete: costo,
      });
      continue;
    }
    if (!actual) continue;
    if (modo === "detalle-pack") {
      const pack = numero(c1);
      const precio = numero(fila.get(4));
      const recibido = numero(fila.get(5));
      if (pack === null || precio === null || recibido === null) continue;
      actual.publicaciones.push({
        titulo: tituloDe(actual.nombre, pack),
        unidadesPorPaqueteVenta: pack,
        precioPublicado: precio,
        totalRecibido: recibido,
      });
    }
    if (modo === "detalle-precio") {
      const precio = numero(c2);
      const recibido = numero(fila.get(3));
      if (precio === null || recibido === null || !actual.packVenta) continue;
      actual.publicaciones.push({
        titulo: tituloDe(actual.nombre, actual.packVenta),
        unidadesPorPaqueteVenta: actual.packVenta,
        precioPublicado: precio,
        totalRecibido: recibido,
      });
    }
  }

  return [...productos.values()];
}

initDb();
if (fs.existsSync(fotoOrigen)) {
  fs.copyFileSync(fotoOrigen, path.join(imagenesDir, "dedales-silicona.png"));
}

for (const producto of leerProductos()) {
  if (producto.nombre === "DEDALES DE SILICONA" && fs.existsSync(path.join(imagenesDir, "dedales-silicona.png"))) {
    producto.imagen = "dedales-silicona.png";
  }
  const entro = migrarSiNoExiste(producto);
  console.log(
    `${entro ? "migrado" : "ya estaba"} ${producto.nombre}: ${producto.compras.length} compras, ${producto.publicaciones.length} publicaciones`,
  );
}
