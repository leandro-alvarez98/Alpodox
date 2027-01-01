import type { Request, RequestHandler, Response } from "express";

const ORIGENES = new Set([
  "https://alpodox.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

const INTENTOS_LOGIN = new Map<string, { cantidad: number; hasta: number }>();
const MAX_INTENTOS_LOGIN = 10;
const VENTANA_LOGIN_MS = 15 * 60 * 1000;

const CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self' blob:",
].join("; ");

export function ipDe(req: Request): string {
  return req.ip || req.socket.remoteAddress || "desconocida";
}

export function mensajePublico(error: unknown, porDefecto: string): string {
  if (!(error instanceof Error)) return porDefecto;
  const texto = error.message.trim();
  if (!texto || texto.length > 240) return porDefecto;
  if (/cannot read|is not a function|econn|enotfound|enoent|password|secret|postgres|supabase|jwt|sqlstate|duplicate key/i.test(texto)) {
    return porDefecto;
  }
  if ("code" in error && typeof (error as { code?: unknown }).code === "string") return porDefecto;
  return texto;
}

export function urlHttps(valor: string | null | undefined): string | null {
  const texto = valor?.trim();
  if (!texto) return null;
  try {
    const url = new URL(texto);
    if (url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function textoConTope(valor: unknown, max: number, nombre: string): string {
  const texto = String(valor ?? "").trim();
  if (texto.length > max) throw new Error(`${nombre} es demasiado largo.`);
  return texto;
}

export const cabecerasSeguridad: RequestHandler = (_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Content-Security-Policy", CSP);
  next();
};

export const corsRestringido: RequestHandler = (req, res, next) => {
  const origen = req.headers.origin;
  if (!origen) {
    next();
    return;
  }
  if (!ORIGENES.has(origen)) {
    res.status(403).json({ error: "Origen no permitido." });
    return;
  }
  res.setHeader("Access-Control-Allow-Origin", origen);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
};

export function loginLimitado(req: Request, res: Response): boolean {
  const ip = ipDe(req);
  const ahora = Date.now();
  const actual = INTENTOS_LOGIN.get(ip);
  if (!actual || actual.hasta <= ahora) {
    INTENTOS_LOGIN.set(ip, { cantidad: 1, hasta: ahora + VENTANA_LOGIN_MS });
    return false;
  }
  actual.cantidad += 1;
  if (actual.cantidad > MAX_INTENTOS_LOGIN) {
    res.status(429).json({ error: "Demasiados intentos. Esperá 15 minutos." });
    return true;
  }
  return false;
}

export function loginCorrecto(req: Request): void {
  INTENTOS_LOGIN.delete(ipDe(req));
}
