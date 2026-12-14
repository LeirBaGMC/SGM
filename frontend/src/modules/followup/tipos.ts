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

/** El servicio arma la descripción con el número exacto ("Brecha de 30.56 puntos"); en pantalla va redondeado. */
export function textoMotivo(motivo: Pick<MotivoRiesgo, "descripcion">): string {
  return motivo.descripcion.replace(/\d+[.,]\d+/g, (n) => String(Math.round(Number(n.replace(",", ".")))));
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
  estadoProceso?: EstadoProceso;
  riesgo?: NivelRiesgo;
  motivos?: MotivoRiesgo[];
  /** Fecha y hora del último seguimiento. */
  ultimoSeguimiento?: string | null;
  ultimaActividad?: string | null;
  seguimientosSinRespuesta?: number;
}

export type EstadoCaso = "ABIERTO" | "EN_SEGUIMIENTO" | "CON_COMPROMISO" | "CERRADO_RESUELTO" | "CERRADO_SIN_RESPUESTA";
export type TipoContacto = "LLAMADA" | "CORREO" | "WHATSAPP" | "VIDEOCONFERENCIA" | "PRESENCIAL";

export interface Caso {
  id: string;
  numero: string;
  inscripcionId: string;
  motivo: string;
  estado: EstadoCaso;
  abiertoEn: string;
  cerradoEn?: string | null;
  totalSeguimientos?: number;
}

export interface Compromiso {
  id: string;
  descripcion: string;
  fechaLimite?: string | null;
  cumplido: boolean;
}

export interface Seguimiento {
  id: string;
  casoId: string;
  numeroCaso: string;
  numeroSeguimiento: string;
  inscripcionId: string;
  fechaHora: string;
  tipoContacto: TipoContacto;
  accionRealizada: string;
  resultado?: string | null;
  compromisos?: Compromiso[];
  observaciones?: string | null;
  recomendaciones?: string | null;
  proximaAccion?: string | null;
  fechaProximaAccion?: string | null;
  requiereRespuesta: boolean;
  respuestaPostulante?: string | null;
  fechaRespuesta?: string | null;
  sinRespuesta: boolean;
  registradoEn: string;
}

export const ESTADO_CASO: Record<EstadoCaso, string> = {
  ABIERTO: "Abierto",
  EN_SEGUIMIENTO: "En seguimiento",
  CON_COMPROMISO: "Con compromiso",
  CERRADO_RESUELTO: "Cerrado: resuelto",
  CERRADO_SIN_RESPUESTA: "Cerrado: sin respuesta",
};

/** Transiciones que acepta followup (business-rules §4): ABIERTO → EN_SEGUIMIENTO → CON_COMPROMISO → CERRADO_*. */
export const SIGUIENTES_ESTADOS: Record<EstadoCaso, EstadoCaso[]> = {
  ABIERTO: ["EN_SEGUIMIENTO"],
  EN_SEGUIMIENTO: ["CON_COMPROMISO"],
  CON_COMPROMISO: ["CERRADO_RESUELTO", "CERRADO_SIN_RESPUESTA"],
  CERRADO_RESUELTO: [],
  CERRADO_SIN_RESPUESTA: [],
};

export const casoCerrado = (e: EstadoCaso) => e.startsWith("CERRADO");

export const TIPO_CONTACTO: Record<TipoContacto, string> = {
  LLAMADA: "Llamada",
  CORREO: "Correo",
  WHATSAPP: "WhatsApp",
  VIDEOCONFERENCIA: "Videoconferencia",
  PRESENCIAL: "Presencial",
};
