import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";

function variable(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}.`);
  return valor;
}

type Cliente = ReturnType<typeof postgres>;

function urlDeBase(): string {
  const url = new URL(variable("DATABASE_URL"));
  // En la PC el pooler (puerto 6543) puede estar lleno por el sitio publicado.
  // Postgres directo tiene cupo propio; Vercel sigue usando el pooler.
  if (!process.env.VERCEL_ENV && url.port === "6543" && url.hostname.includes("pooler.supabase.com")) {
    const ref = url.username.replace(/^postgres\./, "");
    url.username = "postgres";
    url.hostname = `db.${ref}.supabase.co`;
    url.port = "5432";
  }
  return url.toString();
}

const opciones = {
  prepare: false,
  max_pipeline: 1,
  max: 1,
  idle_timeout: 20,
  transform: postgres.camel,
  types: {
    numeric: { to: 1700, from: [1700], serialize: (valor: number) => String(valor), parse: (valor: string) => Number(valor) },
    fecha: { to: 1082, from: [1082], serialize: (valor: string) => valor, parse: (valor: string) => valor },
  },
};

let cliente: Cliente | undefined;

function obtener(): Cliente {
  if (!cliente) cliente = postgres(urlDeBase(), opciones);
  return cliente;
}

export async function soltarConexion(): Promise<void> {
  const actual = cliente;
  cliente = undefined;
  if (actual) await actual.end({ timeout: 5 });
}

export const sql = new Proxy((() => undefined) as unknown as Cliente, {
  apply(_objetivo, _este, args) {
    return (obtener() as unknown as (...argumentos: unknown[]) => unknown)(...args);
  },
  get(_objetivo, propiedad) {
    const valor = (obtener() as unknown as Record<PropertyKey, unknown>)[propiedad];
    return typeof valor === "function" ? (valor as (...argumentos: unknown[]) => unknown).bind(obtener()) : valor;
  },
});

export const storage = createClient(variable("SUPABASE_URL"), variable("SUPABASE_SECRET_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
}).storage;

export const BUCKET_IMAGENES = "imagenes";
export const BUCKET_FACTURAS = "facturas";
