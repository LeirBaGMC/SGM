import type { NivelRiesgo } from "@/shared/ui/Semaforo";

export type EstadoProceso = "POR_INICIAR" | "EN_CURSO" | "COMPLETADO" | "SIN_ACTIVIDADES" | "VENCIDO";

export interface Avance {
  inscripcionId: string;
  avance: number;
  avanceEsperado: number;
  brecha: number;
  diasRestantes: number;
  fechaLimiteEfectiva: string;
  estadoProceso: EstadoProceso;
  aprobado: boolean;
  actividadesTotal?: number;
  actividadesAprobadas?: number;
  actividadesPendientes?: number;
  obligatoriasPendientes?: number;
  calculadoEn: string;
}

export interface AvanceInscripcion extends Avance {
  cursoId: string;
  cursoNombre?: string;
  programaNombre?: string;
}

export interface MotivoRiesgo {
  codigo: string;
  descripcion: string;
  nivel: NivelRiesgo;
  valor?: number;
}

export interface Riesgo {
  inscripcionId: string;
  nivel: NivelRiesgo;
  motivos: MotivoRiesgo[];
  evaluadoEn: string;
}

export const ESTADO_PROCESO: Record<EstadoProceso, string> = {
  POR_INICIAR: "Por iniciar",
  EN_CURSO: "En curso",
  COMPLETADO: "Completado",
  SIN_ACTIVIDADES: "Sin actividades",
  VENCIDO: "Plazo vencido",
};

/** Fila de "Mis postulantes" (followup GET /tutor/postulantes). */
export interface PostulanteDelTutor {
  inscripcionId: string;
  postulanteId: string;
  postulanteNombre?: string | null;
  programaNombre?: string | null;
  cursoId?: string;
  cursoNombre?: string | null;
  avance?: number;
  brecha?: number;
  diasRestantes?: number;
  estadoProceso?: string;
  riesgo?: string;
  ultimaActividad?: string | null;
  seguimientosSinRespuesta?: number;
}
