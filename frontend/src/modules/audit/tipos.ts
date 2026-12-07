/** Tipos de audit-service (contracts/openapi/audit-service.yaml). */
export type ResultadoAuditoria = "EXITO" | "FALLO";

export interface RegistroAuditoria {
  id: string;
  eventId: string;
  tipoEvento: string;
  actorId: string;
  actorRol?: string | null;
  operacion: string;
  recurso: string;
  recursoId: string;
  postulanteId?: string | null;
  resultado: ResultadoAuditoria;
  ocurridoEn: string;
  correlationId: string;
  detalle?: Record<string, unknown> | null;
}

export type TipoEventoHistorial =
  | "CORREO"
  | "SEGUIMIENTO"
  | "ENTREGA"
  | "REVISION"
  | "CAMBIO_ESTADO"
  | "ASIGNACION"
  | "PRORROGA"
  | "CAMBIO_RIESGO";

export interface EventoHistorial {
  id: string;
  fecha: string;
  tipo: TipoEventoHistorial;
  tipoContacto?: "LLAMADA" | "CORREO" | "WHATSAPP" | "VIDEOCONFERENCIA" | "PRESENCIAL" | null;
  descripcion: string;
  actorId?: string | null;
  actorNombre?: string | null;
  inscripcionId?: string | null;
  recursoId?: string | null;
  tipoEvento?: string;
}

/** Valores sugeridos para los filtros; el contrato los deja como texto libre. */
export const OPERACIONES = ["CREAR", "ACTUALIZAR", "APROBAR", "RECHAZAR", "ASIGNAR", "ENVIAR"] as const;
export const RECURSOS = [
  "usuario",
  "programa",
  "convocatoria",
  "curso",
  "actividad",
  "inscripcion",
  "evidencia",
  "documento",
  "caso",
  "seguimiento",
  "notificacion",
] as const;

export const TIPOS_HISTORIAL: Record<TipoEventoHistorial, string> = {
  CORREO: "Correo enviado",
  SEGUIMIENTO: "Seguimiento",
  ENTREGA: "Entrega",
  REVISION: "Revisión",
  CAMBIO_ESTADO: "Cambio de estado",
  ASIGNACION: "Asignación",
  PRORROGA: "Prórroga",
  CAMBIO_RIESGO: "Cambio de riesgo",
};

export const TIPOS_CONTACTO: Record<NonNullable<EventoHistorial["tipoContacto"]>, string> = {
  LLAMADA: "Llamada",
  CORREO: "Correo",
  WHATSAPP: "WhatsApp",
  VIDEOCONFERENCIA: "Videoconferencia",
  PRESENCIAL: "Presencial",
};

/** Primeros 8 caracteres de un UUID, suficiente para reconocerlo en pantalla. */
export const corto = (id: string | null | undefined) => (id ? id.slice(0, 8) : "—");
