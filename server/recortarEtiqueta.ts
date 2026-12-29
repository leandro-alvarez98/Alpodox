import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PDFDocument } from "pdf-lib";

/** Rectángulo de la etiqueta en la primera página A4 apaisada, el mismo que deja Adobe. */
const ETIQUETA = { x: 31.34, y: 144.89, ancho: 256.28, alto: 421.9 };

export type ResultadoEtiqueta = {
  nombre: string;
  estado: "corregido" | "ya_servia" | "error";
  detalle: string;
};

function esEtiqueta(ancho: number, alto: number): boolean {
  return ancho > 240 && ancho < 280 && alto > 400 && alto < 450;
}

function cabeLaEtiqueta(ancho: number, alto: number): boolean {
  return ancho + 1 >= ETIQUETA.x + ETIQUETA.ancho && alto + 1 >= ETIQUETA.y + ETIQUETA.alto;
}

export async function recortarPdf(bytes: Uint8Array): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(bytes);
  const cantidad = pdf.getPageCount();
  if (cantidad === 0) throw new Error("El PDF no tiene páginas.");

  const primera = pdf.getPage(0);
  const { width, height } = primera.getSize();
  const yaAchicada = esEtiqueta(width, height);
  if (yaAchicada && cantidad === 1) return pdf.save();
  if (!yaAchicada && !cabeLaEtiqueta(width, height)) {
    throw new Error("La primera página no es la etiqueta de Mercado Libre en A4.");
  }

  for (let indice = cantidad - 1; indice >= 1; indice -= 1) pdf.removePage(indice);
  if (!yaAchicada) {
    primera.setMediaBox(ETIQUETA.x, ETIQUETA.y, ETIQUETA.ancho, ETIQUETA.alto);
    primera.setCropBox(ETIQUETA.x, ETIQUETA.y, ETIQUETA.ancho, ETIQUETA.alto);
  }
  return pdf.save();
}

async function recortarArchivo(origen: string): Promise<"corregido" | "ya_servia"> {
  const original = readFileSync(origen);
  const pdf = await PDFDocument.load(original);
  const cantidad = pdf.getPageCount();
  if (cantidad === 0) throw new Error("El PDF no tiene páginas.");

  const primera = pdf.getPage(0);
  const { width, height } = primera.getSize();
  const yaAchicada = esEtiqueta(width, height);
  if (yaAchicada && cantidad === 1) return "ya_servia";
  if (!yaAchicada && !cabeLaEtiqueta(width, height)) {
    throw new Error("La primera página no es la etiqueta de Mercado Libre en A4.");
  }

  for (let indice = cantidad - 1; indice >= 1; indice -= 1) pdf.removePage(indice);
  if (!yaAchicada) {
    primera.setMediaBox(ETIQUETA.x, ETIQUETA.y, ETIQUETA.ancho, ETIQUETA.alto);
    primera.setCropBox(ETIQUETA.x, ETIQUETA.y, ETIQUETA.ancho, ETIQUETA.alto);
  }

  const salida = path.join(tmpdir(), `alpodox-etiqueta-${Date.now()}-${Math.random().toString(16).slice(2)}.pdf`);
  writeFileSync(salida, await pdf.save());
  try {
    copyFileSync(salida, origen);
  } finally {
    rmSync(salida, { force: true });
  }
  return "corregido";
}

export async function recortarCarpeta(carpeta: string): Promise<ResultadoEtiqueta[]> {
  const ruta = carpeta.trim();
  if (!ruta || !existsSync(ruta) || !statSync(ruta).isDirectory()) {
    throw new Error("Esa carpeta no está en esta PC.");
  }
  const nombres = readdirSync(ruta).filter((nombre) => nombre.toLowerCase().endsWith(".pdf"));
  const resultados: ResultadoEtiqueta[] = [];
  for (const nombre of nombres) {
    try {
      const estado = await recortarArchivo(path.join(ruta, nombre));
      resultados.push({
        nombre,
        estado,
        detalle:
          estado === "ya_servia"
            ? "Ya es solo la etiqueta. No se modificó."
            : "Quedó la primera página achicada. El PDF original se reemplazó.",
      });
    } catch (error) {
      resultados.push({
        nombre,
        estado: "error",
        detalle: error instanceof Error ? error.message : "No se pudo recortar.",
      });
    }
  }
  return resultados;
}
