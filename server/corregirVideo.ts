import { spawn } from "node:child_process";
import { copyFileSync, existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const MIN_ANCHO = 480;
const MIN_ALTO = 854;

type Binarios = { ffmpeg: string; ffprobe: string };

function binarios(): Binarios {
  const local = process.env.LOCALAPPDATA;
  if (local) {
    const base = path.join(local, "ffmpeg-portable");
    if (existsSync(base)) {
      for (const entrada of readdirSync(base, { withFileTypes: true })) {
        if (!entrada.isDirectory()) continue;
        const bin = path.join(base, entrada.name, "bin");
        const ffmpeg = path.join(bin, process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
        const ffprobe = path.join(bin, process.platform === "win32" ? "ffprobe.exe" : "ffprobe");
        if (existsSync(ffmpeg) && existsSync(ffprobe)) return { ffmpeg, ffprobe };
      }
    }
  }
  return { ffmpeg: "ffmpeg", ffprobe: "ffprobe" };
}

function correr(comando: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proceso = spawn(comando, args, { windowsHide: true });
    let error = "";
    proceso.stderr.on("data", (chunk: Buffer) => {
      error += chunk.toString();
    });
    proceso.on("error", (causa) => {
      if ((causa as NodeJS.ErrnoException).code === "ENOENT") {
        reject(new Error("No está ffmpeg en esta PC. La corrección solo funciona con Alpodox abierto acá."));
        return;
      }
      reject(causa);
    });
    proceso.on("close", (codigo) => {
      if (codigo === 0) resolve();
      else reject(new Error(error.trim().split("\n").at(-1) || "ffmpeg no pudo corregir el video."));
    });
  });
}

function medir(ffprobe: string, archivo: string): Promise<{ ancho: number; alto: number }> {
  return new Promise((resolve, reject) => {
    const proceso = spawn(
      ffprobe,
      ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", archivo],
      { windowsHide: true },
    );
    let salida = "";
    let error = "";
    proceso.stdout.on("data", (chunk: Buffer) => {
      salida += chunk.toString();
    });
    proceso.stderr.on("data", (chunk: Buffer) => {
      error += chunk.toString();
    });
    proceso.on("error", (causa) => {
      if ((causa as NodeJS.ErrnoException).code === "ENOENT") {
        reject(new Error("No está ffmpeg en esta PC. La corrección solo funciona con Alpodox abierto acá."));
        return;
      }
      reject(causa);
    });
    proceso.on("close", (codigo) => {
      const [ancho, alto] = salida.trim().split(",").map(Number);
      if (codigo !== 0 || !ancho || !alto) {
        reject(new Error(error.trim() || "No se pudo leer la resolución del video."));
        return;
      }
      resolve({ ancho, alto });
    });
  });
}

export type ResultadoVideo =
  | { estado: "ya_servia"; archivo: string }
  | { estado: "corregido"; archivo: string; temporal: string };

export type ResultadoArchivo = {
  nombre: string;
  estado: "corregido" | "ya_servia" | "error";
  detalle: string;
};

export async function corregirCarpeta(carpeta: string): Promise<ResultadoArchivo[]> {
  const ruta = carpeta.trim();
  if (!ruta || !existsSync(ruta) || !statSync(ruta).isDirectory()) {
    throw new Error("Esa carpeta no está en esta PC.");
  }
  const nombres = readdirSync(ruta).filter((nombre) => nombre.toLowerCase().endsWith(".mp4"));
  const resultados: ResultadoArchivo[] = [];
  for (const nombre of nombres) {
    const origen = path.join(ruta, nombre);
    try {
      const resultado = await corregirResolucion(origen);
      if (resultado.estado === "ya_servia") {
        resultados.push({ nombre, estado: "ya_servia", detalle: "Ya supera 480×854. No se modificó." });
        continue;
      }
      copyFileSync(resultado.temporal, origen);
      rmSync(resultado.temporal, { force: true });
      resultados.push({ nombre, estado: "corregido", detalle: "Resolución corregida. El archivo original quedó reemplazado." });
    } catch (error) {
      resultados.push({
        nombre,
        estado: "error",
        detalle: error instanceof Error ? error.message : "No se pudo corregir.",
      });
    }
  }
  return resultados;
}

export async function corregirResolucion(origen: string): Promise<ResultadoVideo> {
  const { ffmpeg, ffprobe } = binarios();
  const { ancho, alto } = await medir(ffprobe, origen);
  if (ancho > MIN_ANCHO && alto > MIN_ALTO) return { estado: "ya_servia", archivo: origen };

  const salida = path.join(tmpdir(), `alpodox-ml-${Date.now()}-${Math.random().toString(16).slice(2)}.mp4`);
  try {
    await correr(ffmpeg, [
      "-y",
      "-i",
      origen,
      "-vf",
      "scale=720:1292:flags=lanczos",
      "-c:v",
      "libx264",
      "-crf",
      "18",
      "-preset",
      "fast",
      "-pix_fmt",
      "yuv420p",
      "-map",
      "0:v:0",
      "-map",
      "0:a?",
      "-c:a",
      "copy",
      salida,
    ]);
  } catch (error) {
    rmSync(salida, { force: true });
    throw error;
  }
  return { estado: "corregido", archivo: origen, temporal: salida };
}
