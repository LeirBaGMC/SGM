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

/**
 * audit-service deriva el recurso del primer segmento del tipo de evento y la operación del verbo
 * (services/audit-service/src/audit/recorder.ts). Los filtros envían la clave; la pantalla muestra el texto.
 */
export const RECURSOS: Record<string, string> = {
  actividad: "Actividad",
  avance: "Avance",
  caso: "Caso",
  convocatoria: "Convocatoria",
  correo: "Correo",
  curso: "Curso",
  documento: "Documento",
  evidencia: "Evidencia",
  faq: "Pregunta frecuente",
  inscripcion: "Inscripción",
  plazo: "Plazo",
  postulante: "Postulante",
  pregunta: "Consulta al chatbot",
  programa: "Programa",
  revision: "Revisión diaria",
  riesgo: "Riesgo",
  seguimiento: "Seguimiento",
  tutor: "Asignación de tutor",
  usuario: "Usuario",
};

export const OPERACIONES: Record<string, string> = {
  CREAR: "Crear",
  REGISTRAR: "Registrar",
  ACTUALIZAR: "Actualizar",
  CAMBIAR: "Cambiar",
  CARGAR: "Cargar",
  APROBAR: "Aprobar",
  RECHAZAR: "Rechazar",
  ASIGNAR: "Asignar",
  REASIGNAR: "Reasignar",
  PUBLICAR: "Publicar",
  CANCELAR: "Cancelar",
  PRORROGAR: "Prorrogar",
  RESPONDER: "Responder",
  ENVIAR: "Enviar",
  SOLICITAR: "Solicitar",
};

/** Nombre legible de cada evento de contracts/events (sin la versión). */
export const EVENTOS: Record<string, string> = {
  "actividad.actualizada": "Actividad actualizada",
  "avance.actualizado": "Avance recalculado",
  "caso.actualizado": "Caso actualizado",
  "convocatoria.publicada": "Convocatoria publicada",
  "correo.enviado": "Correo enviado",
  "correo.fallido": "Correo no enviado",
  "curso.actualizado": "Curso actualizado",
  "documento.cargado": "Documento entregado",
  "evidencia.aprobada": "Evidencia aprobada",
  "evidencia.cargada": "Evidencia entregada",
  "evidencia.rechazada": "Evidencia rechazada",
  "faq.aprobada": "Pregunta frecuente aprobada",
  "inscripcion.cancelada": "Inscripción cancelada",
  "inscripcion.creada": "Inscripción creada",
  "plazo.prorrogado": "Plazo prorrogado",
  "postulante.registrado": "Postulante registrado",
  "pregunta.pendiente.creada": "Consulta escalada",
  "programa.coordinadores.actualizados": "Coordinadores del programa actualizados",
  "revision.diaria.solicitada": "Revisión diaria ejecutada",
  "riesgo.cambiado": "Nivel de riesgo actualizado",
  "seguimiento.registrado": "Seguimiento registrado",
  "seguimiento.respondido": "Seguimiento respondido",
  "tutor.asignado": "Tutor asignado",
  "tutor.reasignado": "Tutor reasignado",
  "usuario.actualizado": "Usuario actualizado",
  "usuario.registrado": "Usuario registrado",
};

const capitalizar = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();

/** "seguimiento.respondido.v1" → "Seguimiento respondido"; un evento nuevo cae en un texto razonable. */
export const nombreEvento = (tipo: string) => {
  const base = tipo.replace(/\.v\d+$/, "");
  return EVENTOS[base] ?? capitalizar(base.replaceAll(".", " "));
};
export const nombreRecurso = (r: string) => RECURSOS[r] ?? capitalizar(r);
export const nombreOperacion = (o: string) => OPERACIONES[o] ?? capitalizar(o);

export const ROLES: Record<string, string> = {
  admin: "Administrador",
  coordinador: "Coordinador",
  tutor: "Tutor",
  postulante: "Postulante",
};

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
