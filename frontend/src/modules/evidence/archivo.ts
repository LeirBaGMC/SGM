import type { TipoActividad } from "@/modules/academic/tipos";

const MB = 1024 * 1024;

/** Reglas de carga del contrato de evidence: certificados PDF hasta 10 MB; proyectos PDF o ZIP hasta 25 MB. */
export const REGLAS_ARCHIVO: Record<TipoActividad, { extensiones: string[]; maxBytes: number; texto: string }> = {
  CERTIFICADO: { extensiones: [".pdf"], maxBytes: 10 * MB, texto: "PDF de hasta 10 MB" },
  PROYECTO: { extensiones: [".pdf", ".zip"], maxBytes: 25 * MB, texto: "PDF o ZIP de hasta 25 MB" },
};

/** Devuelve el mensaje de error o null si el archivo se puede subir. El servidor vuelve a validar el tipo real. */
export function errorArchivo(archivo: File | null | undefined, tipo: TipoActividad): string | null {
  if (!archivo) return "Elige un archivo.";
  const regla = REGLAS_ARCHIVO[tipo];
  const nombre = archivo.name.toLowerCase();
  if (!regla.extensiones.some((e) => nombre.endsWith(e))) return `El archivo debe ser ${regla.texto}.`;
  if (archivo.size === 0) return "El archivo está vacío.";
  if (archivo.size > regla.maxBytes) return `El archivo pesa ${(archivo.size / MB).toFixed(1)} MB; el máximo es ${regla.maxBytes / MB} MB.`;
  return null;
}

export const tamano = (bytes: number) => (bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
