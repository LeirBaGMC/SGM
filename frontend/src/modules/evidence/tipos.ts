/** Prefijo de las consultas de evidencias de una inscripción. */
export const CLAVE_EVIDENCIAS = ["evidence", "evidencias"] as const;

export type EstadoEvidencia = "PENDIENTE" | "EN_REVISION" | "APROBADA" | "RECHAZADA";

export interface Evidencia {
  id: string;
  inscripcionId: string;
  actividadId: string;
  version: number;
  estado: EstadoEvidencia;
  comentarioPostulante?: string | null;
  archivo: { nombreOriginal: string; tipoMime: string; tamanioBytes: number };
  cargadaEn: string;
  observacion?: string | null;
  revisadoEn?: string | null;
}

export interface UrlDescarga {
  url: string;
  expiraEn: string;
  nombreOriginal?: string;
}

export const ESTADO_EVIDENCIA: Record<EstadoEvidencia | "SIN_ENTREGA", { texto: string; clase: string }> = {
  SIN_ENTREGA: { texto: "Sin entregar", clase: "bg-tinta/10 text-tinta" },
  PENDIENTE: { texto: "Pendiente", clase: "bg-tinta/10 text-tinta" },
  EN_REVISION: { texto: "En revisión", clase: "bg-riesgo-medio/25 text-tinta" },
  APROBADA: { texto: "Aprobada", clase: "bg-riesgo-bajo text-white" },
  RECHAZADA: { texto: "Rechazada", clase: "bg-riesgo-alto text-white" },
};

export interface EvidenciaPorRevisar {
  evidenciaId: string;
  inscripcionId: string;
  actividadId: string;
  actividadNombre?: string;
  postulanteId: string;
  postulanteNombre?: string;
  cursoId?: string;
  cursoNombre?: string;
  version: number;
  cargadaEn: string;
  diasEsperando?: number;
}

/** Prefijo de las consultas de documentos personales. */
export const CLAVE_DOCUMENTOS = ["evidence", "documentos"] as const;

export type TipoDocumento =
  | "CEDULA_PASAPORTE"
  | "TITULO_GRADO"
  | "RECORD_ACADEMICO"
  | "HOJA_VIDA"
  | "CERTIFICADO_IDIOMA"
  | "CARTA_MOTIVACION"
  | "CARTA_RECOMENDACION"
  | "CERTIFICADO_CURSO";

/** Orden y nombre visible de los tipos del contrato. */
export const TIPOS_DOCUMENTO: { tipo: TipoDocumento; nombre: string }[] = [
  { tipo: "CEDULA_PASAPORTE", nombre: "Cédula o pasaporte" },
  { tipo: "TITULO_GRADO", nombre: "Título de grado" },
  { tipo: "RECORD_ACADEMICO", nombre: "Récord académico" },
  { tipo: "HOJA_VIDA", nombre: "Hoja de vida" },
  { tipo: "CERTIFICADO_IDIOMA", nombre: "Certificado de idioma" },
  { tipo: "CARTA_MOTIVACION", nombre: "Carta de motivación" },
  { tipo: "CARTA_RECOMENDACION", nombre: "Carta de recomendación" },
  { tipo: "CERTIFICADO_CURSO", nombre: "Certificado de curso" },
];

export interface DocumentoPersonal {
  id: string;
  postulanteId: string;
  tipo: TipoDocumento;
  numero: number;
  archivo: { nombreOriginal: string; tipoMime?: string; tamanioBytes?: number };
  cargadoEn?: string;
}
