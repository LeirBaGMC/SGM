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
