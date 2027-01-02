import { sql } from "./conexion.js";
import { leerAvisosRelevamiento, leerVisitasAvisos, leerVisitasTotalesAvisos } from "./mercadolibre.js";
import { urlHttps } from "./seguridad.js";
import type { CuentaMl, OrigenProducto } from "./types.js";

export type EstadoRelevamiento = "En curso" | "Vendió" | "Revisar" | "Revisar de nuevo" | "Revisada" | "Falta leer";

export type FilaRelevamiento = {
  publicacionId: string;
  productoId: string;
  producto: string;
  origen: OrigenProducto;
  imagen: string | null;
  cuenta: CuentaMl;
  numero: string;
  titulo: string;
  permalink: string | null;
  estadoAviso: string | null;
  fechaPublicacion: string | null;
  dias: number | null;
  visitas: number | null;
  visitasParciales: boolean;
  visitasTotales: number | null;
  vendidos: number | null;
  estado: EstadoRelevamiento;
  notaLectura: string | null;
  hito: 30 | 45 | null;
  revisadaEn: string | null;
  notaRevision: string;
};

export type LecturaRelevamiento = {
  avisos: string[];
  filas: FilaRelevamiento[];
  paraRevisar: number;
  vendieron: number;
  revisadas: number;
};

type PublicacionLocal = {
  publicacionId: string;
  productoId: string;
  producto: string;
  origen: string;
  imagen: string | null;
  cuenta: string;
  numero: string | null;
  titulo: string;
};

type Revision = {
  publicacionId: string;
  hito: number;
  revisadoEn: string;
  nota: string;
};

function hoyArgentina(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
}

function diasEntre(desde: string, hasta: string): number {
  const inicio = new Date(`${desde}T12:00:00-03:00`).getTime();
  const fin = new Date(`${hasta}T12:00:00-03:00`).getTime();
  return Math.max(0, Math.round((fin - inicio) / 86_400_000));
}

function diasAtras(fecha: string, dias: number): string {
  const base = new Date(`${fecha}T12:00:00-03:00`);
  base.setUTCDate(base.getUTCDate() - dias);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(base);
}

function normalizarNumero(valor: string): string {
  return valor.trim().replace(/^#/, "").replace(/^mla/i, "");
}

function cuentaDe(valor: string): CuentaMl {
  return valor.trim().toUpperCase() === "ALP" ? "ALP" : "Alpodox";
}

function origenDe(valor: string): OrigenProducto {
  return valor === "fabricacion" ? "fabricacion" : "compra";
}

function notaDeLectura(visitas: number | null, vendidos: number | null, visitasParciales: boolean): string | null {
  if (vendidos == null) return null;
  if (vendidos > 0) return null;
  if (visitas == null) return null;
  if (visitas === 0) return visitasParciales ? "En los últimos 150 días casi no la vieron." : "Casi no la vieron.";
  return "La vieron y no compraron.";
}

function estadoDe(dias: number | null, vendidos: number | null, revisiones: Revision[]): { estado: EstadoRelevamiento; hito: 30 | 45 | null } {
  if (dias == null || vendidos == null) return { estado: "Falta leer", hito: null };
  if (dias < 30) return { estado: "En curso", hito: null };
  if (vendidos > 0) return { estado: "Vendió", hito: null };
  if (dias >= 45) {
    const revisada = revisiones.some((fila) => fila.hito === 45);
    return { estado: revisada ? "Revisada" : "Revisar de nuevo", hito: 45 };
  }
  const revisada = revisiones.some((fila) => fila.hito === 30);
  return { estado: revisada ? "Revisada" : "Revisar", hito: 30 };
}

async function publicacionesLocales(): Promise<PublicacionLocal[]> {
  return [...(await sql<PublicacionLocal[]>`
    SELECT p.id AS "publicacionId", p.producto_id AS "productoId", pr.nombre AS producto, pr.origen, pr.imagen,
      p.cuenta, p.numero_publicacion AS numero, p.titulo
    FROM publicaciones p
    JOIN productos pr ON pr.id = p.producto_id
    WHERE NOT pr.eliminado
      AND p.numero_publicacion IS NOT NULL
      AND btrim(p.numero_publicacion) <> ''
    ORDER BY pr.nombre COLLATE "C", p.cuenta COLLATE "C"`)];
}

async function revisionesGuardadas(): Promise<Revision[]> {
  const filas = await sql<{ publicacionId: string; hito: number; revisadoEn: string; nota: string }[]>`
    SELECT publicacion_id AS "publicacionId", hito, revisado_en::text AS "revisadoEn", nota
    FROM relevamiento_publicacion`;
  return filas.map((fila) => ({
    publicacionId: fila.publicacionId,
    hito: Number(fila.hito),
    revisadoEn: String(fila.revisadoEn).slice(0, 10),
    nota: fila.nota ?? "",
  }));
}

export async function leerRelevamiento(): Promise<LecturaRelevamiento> {
  const hoy = hoyArgentina();
  const locales = await publicacionesLocales();
  const revisiones = await revisionesGuardadas();
  const avisos: string[] = [];
  const porCuenta = new Map<CuentaMl, PublicacionLocal[]>();
  for (const fila of locales) {
    const cuenta = cuentaDe(fila.cuenta);
    const lista = porCuenta.get(cuenta) ?? [];
    lista.push(fila);
    porCuenta.set(cuenta, lista);
  }

  const avisosMl = new Map<string, Awaited<ReturnType<typeof leerAvisosRelevamiento>>>();
  const visitasMl = new Map<string, Map<string, number | null>>();
  const visitasTotalesMl = new Map<string, Map<string, number | null>>();
  for (const cuenta of ["Alpodox", "ALP"] as CuentaMl[]) {
    const lista = porCuenta.get(cuenta) ?? [];
    if (lista.length === 0) continue;
    const leidos = await leerAvisosRelevamiento(cuenta, lista.map((fila) => String(fila.numero ?? "")));
    if (!leidos) {
      avisos.push(`${cuenta} no está conectada.`);
      continue;
    }
    avisosMl.set(cuenta, leidos);
    const pedidos = lista.flatMap((fila) => {
      const numero = normalizarNumero(String(fila.numero ?? ""));
      const aviso = leidos.get(numero);
      if (!aviso?.fechaPublicacion) return [];
      const desde = diasEntre(aviso.fechaPublicacion, hoy) > 150 ? diasAtras(hoy, 150) : aviso.fechaPublicacion;
      return [{ numero, desde, hasta: hoy }];
    });
    const lecturaVisitas = await leerVisitasAvisos(cuenta, pedidos);
    const lecturaTotales = await leerVisitasTotalesAvisos(cuenta, lista.map((fila) => String(fila.numero ?? "")));
    if (lecturaVisitas.faltaPermiso || lecturaTotales.faltaPermiso) avisos.push(`${cuenta} no pudo leer las visitas de las publicaciones.`);
    else if (lecturaVisitas.incompletas || lecturaTotales.incompletas) avisos.push(`${cuenta} no pudo leer todas las visitas. Las que faltan quedan sin número.`);
    visitasMl.set(cuenta, lecturaVisitas.visitas);
    visitasTotalesMl.set(cuenta, lecturaTotales.visitas);
  }

  const filas: FilaRelevamiento[] = locales.map((fila) => {
    const cuenta = cuentaDe(fila.cuenta);
    const numero = normalizarNumero(String(fila.numero ?? ""));
    const aviso = avisosMl.get(cuenta)?.get(numero) ?? null;
    const dias = aviso?.fechaPublicacion ? diasEntre(aviso.fechaPublicacion, hoy) : null;
    const visitasParciales = Boolean(aviso?.fechaPublicacion && dias != null && dias > 150);
    const visitas = visitasMl.get(cuenta)?.get(numero) ?? null;
    const visitasTotales = visitasTotalesMl.get(cuenta)?.get(numero) ?? null;
    const vendidos = aviso?.vendidos ?? null;
    const deEsta = revisiones.filter((item) => item.publicacionId === fila.publicacionId);
    const corte = estadoDe(dias, vendidos, deEsta);
    const revision = corte.hito ? deEsta.find((item) => item.hito === corte.hito) : deEsta.sort((a, b) => b.hito - a.hito)[0];
    return {
      publicacionId: fila.publicacionId,
      productoId: fila.productoId,
      producto: fila.producto,
      origen: origenDe(fila.origen),
      imagen: fila.imagen,
      cuenta,
      numero,
      titulo: aviso?.titulo || fila.titulo.trim() || "Publicación sin leer",
      permalink: urlHttps(aviso?.permalink),
      estadoAviso: aviso?.estado ?? null,
      fechaPublicacion: aviso?.fechaPublicacion ?? null,
      dias,
      visitas,
      visitasParciales,
      visitasTotales,
      vendidos,
      estado: corte.estado,
      notaLectura: notaDeLectura(visitas, vendidos, visitasParciales),
      hito: corte.hito,
      revisadaEn: revision?.revisadoEn ?? null,
      notaRevision: revision?.nota ?? "",
    };
  });

  filas.sort((a, b) => {
    const peso = (estado: EstadoRelevamiento) => {
      if (estado === "Revisar de nuevo") return 0;
      if (estado === "Revisar") return 1;
      if (estado === "Falta leer") return 2;
      if (estado === "En curso") return 3;
      if (estado === "Revisada") return 4;
      return 5;
    };
    return peso(a.estado) - peso(b.estado) || (b.dias ?? -1) - (a.dias ?? -1) || a.producto.localeCompare(b.producto, "es");
  });

  return {
    avisos: [...new Set(avisos)],
    filas,
    paraRevisar: filas.filter((fila) => fila.estado === "Revisar" || fila.estado === "Revisar de nuevo").length,
    vendieron: filas.filter((fila) => fila.estado === "Vendió").length,
    revisadas: filas.filter((fila) => fila.estado === "Revisada").length,
  };
}

export async function marcarRelevamiento(publicacionId: string, hito: number, nota: string): Promise<{
  publicacionId: string;
  hito: 30 | 45;
  revisadoEn: string;
  nota: string;
}> {
  if (hito !== 30 && hito !== 45) throw new Error("El relevamiento se marca a los 30 o a los 45 días.");
  const [publicacion] = await sql<{ id: string }[]>`
    SELECT p.id
    FROM publicaciones p
    JOIN productos pr ON pr.id = p.producto_id
    WHERE p.id = ${publicacionId} AND NOT pr.eliminado`;
  if (!publicacion) throw new Error("No se encontró la publicación.");
  const texto = nota.trim();
  const revisadoEn = hoyArgentina();
  await sql`
    INSERT INTO relevamiento_publicacion (id, publicacion_id, hito, revisado_en, nota)
    VALUES (${crypto.randomUUID()}, ${publicacionId}, ${hito}, ${revisadoEn}, ${texto})
    ON CONFLICT (publicacion_id, hito)
    DO UPDATE SET revisado_en = EXCLUDED.revisado_en, nota = EXCLUDED.nota`;
  return { publicacionId, hito, revisadoEn, nota: texto };
}
