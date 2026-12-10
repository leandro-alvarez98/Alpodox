import crypto from "node:crypto";
import type { Request, RequestHandler, Response } from "express";

const COOKIE = "alpodox_sesion";
const DURACION_MS = 30 * 24 * 60 * 60 * 1000;

function variable(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}.`);
  return valor;
}

/** La firma incluye la contraseña: si se cambia APP_PASSWORD, se cierran todas las sesiones. */
function firmar(vence: string): string {
  return crypto
    .createHmac("sha256", variable("SESSION_SECRET"))
    .update(`${vence}.${variable("APP_PASSWORD")}`)
    .digest("base64url");
}

function iguales(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function claveCorrecta(clave: string): boolean {
  return iguales(clave, variable("APP_PASSWORD"));
}

export function abrirSesion(req: Request, res: Response): void {
  const vence = String(Date.now() + DURACION_MS);
  res.cookie(COOKIE, `${vence}.${firmar(vence)}`, {
    httpOnly: true,
    secure: req.secure,
    sameSite: "lax",
    maxAge: DURACION_MS,
    path: "/",
  });
}

export function cerrarSesion(res: Response): void {
  res.clearCookie(COOKIE, { path: "/" });
}

function leerCookie(req: Request): string | undefined {
  for (const parte of (req.headers.cookie ?? "").split(";")) {
    const [nombre, ...resto] = parte.trim().split("=");
    if (nombre === COOKIE) return decodeURIComponent(resto.join("="));
  }
  return undefined;
}

export function haySesion(req: Request): boolean {
  const [vence, firma] = (leerCookie(req) ?? "").split(".");
  if (!vence || !firma) return false;
  if (!iguales(firma, firmar(vence))) return false;
  return Number(vence) > Date.now();
}

export const exigirSesion: RequestHandler = (req, res, next) => {
  if (haySesion(req)) {
    next();
    return;
  }
  res.status(401).json({ error: "Tenés que iniciar sesión." });
};
