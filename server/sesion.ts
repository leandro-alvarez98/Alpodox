import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import type { Request, RequestHandler, Response } from "express";

const COOKIE = "alpodox_sesion";
const DURACION_MS = 30 * 24 * 60 * 60 * 1000;

let hashArranque: string | null = null;

function variable(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}.`);
  return valor;
}

function hashDeClave(): string {
  const ya = process.env.APP_PASSWORD_HASH?.trim();
  if (ya) return ya;
  if (!hashArranque) hashArranque = bcrypt.hashSync(variable("APP_PASSWORD"), 10);
  return hashArranque;
}

function secretoFirma(): string {
  return process.env.APP_PASSWORD?.trim() || hashDeClave();
}

/** La firma incluye la contraseña: si se cambia APP_PASSWORD, se cierran todas las sesiones. */
function firmar(vence: string): string {
  return crypto
    .createHmac("sha256", variable("SESSION_SECRET"))
    .update(`${vence}.${secretoFirma()}`)
    .digest("base64url");
}

function iguales(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function claveCorrecta(clave: string): boolean {
  return bcrypt.compareSync(clave, hashDeClave());
}

export function abrirSesion(req: Request, res: Response): void {
  const vence = String(Date.now() + DURACION_MS);
  res.cookie(COOKIE, `${vence}.${firmar(vence)}`, {
    httpOnly: true,
    secure: req.secure || process.env.VERCEL_ENV === "production",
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
