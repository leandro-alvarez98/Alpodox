import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";

function variable(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}.`);
  return valor;
}

export const sql = postgres(variable("DATABASE_URL"), {
  // El pooler de Supabase en modo transacción no admite prepared statements ni pipelining:
  // con varias consultas por conexión las respuestas no llegan y el request queda colgado.
  prepare: false,
  max_pipeline: 1,
  max: 5,
  idle_timeout: 20,
  transform: postgres.camel,
  types: {
    numeric: { to: 1700, from: [1700], serialize: (valor: number) => String(valor), parse: (valor: string) => Number(valor) },
    fecha: { to: 1082, from: [1082], serialize: (valor: string) => valor, parse: (valor: string) => valor },
  },
});

export const storage = createClient(variable("SUPABASE_URL"), variable("SUPABASE_SECRET_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
}).storage;

export const BUCKET_IMAGENES = "imagenes";
export const BUCKET_ETIQUETAS = "etiquetas";
