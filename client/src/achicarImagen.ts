const LADO_MAXIMO = 1600;
const PESO_SIN_TOCAR = 1_500_000;

/** Las fotos del celular suelen pasar el límite de 4,5 MB por request de Vercel: se reescalan a JPEG antes de subir. */
export async function achicarImagen(archivo: File): Promise<File> {
  const bitmap = await createImageBitmap(archivo).catch(() => null);
  if (!bitmap) return archivo;
  const escala = Math.min(1, LADO_MAXIMO / Math.max(bitmap.width, bitmap.height));
  if (escala === 1 && archivo.size <= PESO_SIN_TOCAR) {
    bitmap.close();
    return archivo;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolver) => canvas.toBlob(resolver, "image/jpeg", 0.85));
  if (!blob) return archivo;
  return new File([blob], `${archivo.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
}
