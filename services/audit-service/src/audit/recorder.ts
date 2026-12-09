import { Injectable, OnModuleInit } from '@nestjs/common';
import { EventEnvelope, SqlExecutor } from '@sgm/events';
import { EventsService } from '../events/events.service';

export const ID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const HISTORY_TYPES = [
  'CORREO', 'SEGUIMIENTO', 'ENTREGA', 'REVISION', 'CAMBIO_ESTADO', 'ASIGNACION', 'PRORROGA', 'CAMBIO_RIESGO',
] as const;
export const CONTACT_TYPES = ['LLAMADA', 'CORREO', 'WHATSAPP', 'VIDEOCONFERENCIA', 'PRESENCIAL'];

const HISTORY: Record<string, [typeof HISTORY_TYPES[number], string]> = {
  'correo.enviado': ['CORREO', 'Correo enviado'],
  'seguimiento.registrado': ['SEGUIMIENTO', 'Seguimiento registrado'],
  'seguimiento.respondido': ['SEGUIMIENTO', 'Respuesta al seguimiento registrada'],
  'documento.cargado': ['ENTREGA', 'Documento entregado'],
  'evidencia.cargada': ['ENTREGA', 'Evidencia entregada'],
  'evidencia.aprobada': ['REVISION', 'Evidencia aprobada'],
  'evidencia.rechazada': ['REVISION', 'Evidencia rechazada'],
  'inscripcion.creada': ['CAMBIO_ESTADO', 'Inscripción creada'],
  'inscripcion.cancelada': ['CAMBIO_ESTADO', 'Inscripción cancelada'],
  'caso.actualizado': ['CAMBIO_ESTADO', 'Estado del caso actualizado'],
  'tutor.asignado': ['ASIGNACION', 'Tutor asignado'],
  'tutor.reasignado': ['ASIGNACION', 'Tutor reasignado'],
  'plazo.prorrogado': ['PRORROGA', 'Plazo prorrogado'],
  'riesgo.cambiado': ['CAMBIO_RIESGO', 'Nivel de riesgo actualizado'],
  'compromiso.actualizado': ['SEGUIMIENTO', 'Compromiso actualizado'],
};
const COMMITMENT: Record<string, [string, string]> = {
  AGREGADO: ['CREAR', 'Compromiso agregado'],
  CUMPLIDO: ['CUMPLIR', 'Compromiso cumplido'],
  REABIERTO: ['REABRIR', 'Compromiso marcado como pendiente'],
};
const MAX_TEXT = 300;

function text(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const clean = value.trim().replace(/\s+/g, ' ');
  return clean.length > MAX_TEXT ? clean.slice(0, MAX_TEXT - 1) + '…' : clean;
}

/** Descripción del historial: para seguimientos y compromisos incluye observaciones y compromisos. */
export function describe(kind: string, data: Record<string, unknown>, base: string | null): string | null {
  if (kind === 'seguimiento.registrado') {
    const parts = [base];
    const observations = text(data.observaciones);
    if (observations) parts.push(`Observaciones: ${observations}`);
    const commitments = Array.isArray(data.compromisos)
      ? data.compromisos.map((c) => text((c as { descripcion?: unknown })?.descripcion)).filter(Boolean)
      : [];
    if (commitments.length) parts.push(`Compromisos: ${commitments.join('; ')}`);
    return parts.join('. ');
  }
  if (kind === 'compromiso.actualizado') {
    const label = COMMITMENT[String(data.operacion)]?.[1] ?? base;
    const detail = text(data.descripcion);
    return detail ? `${label}: ${detail}` : label;
  }
  return base;
}
const OPERATIONS: Record<string, string> = {
  creada: 'CREAR', registrado: 'REGISTRAR', actualizada: 'ACTUALIZAR', actualizado: 'ACTUALIZAR',
  aprobada: 'APROBAR', rechazada: 'RECHAZAR', asignado: 'ASIGNAR', reasignado: 'REASIGNAR',
  enviado: 'ENVIAR', fallido: 'ENVIAR', cargado: 'CARGAR', cargada: 'CARGAR',
  publicada: 'PUBLICAR', cancelada: 'CANCELAR', prorrogado: 'PRORROGAR', respondido: 'RESPONDER',
  cambiado: 'CAMBIAR', solicitada: 'SOLICITAR', actualizados: 'ACTUALIZAR',
};
function id(value: unknown): string | null {
  return typeof value === 'string' && ID_PATTERN.test(value) ? value.toLowerCase() : null;
}

@Injectable()
export class Recorder implements OnModuleInit {
  constructor(private readonly events: EventsService) {}

  async onModuleInit(): Promise<void> {
    await this.events.subscribe('bitacora', ['#'], (event, tx) => this.record(event, tx));
  }

  private async record(event: EventEnvelope, tx: SqlExecutor): Promise<void> {
    const { data, eventId, eventType, aggregateVersion } = event;
    const segments = eventType.split('.');
    const resource = segments[0];
    const action = segments.at(-2) ?? '';
    const kind = segments.slice(0, -1).join('.');
    const resourceId = id(event.aggregateId) ?? eventId;
    const applicant = id(data.postulanteId);
    const enrollment = id(data.inscripcionId);
    const [historyType, base] = HISTORY[kind] ?? [null, null];
    const description = describe(kind, data, base);
    const operation = kind === 'compromiso.actualizado'
      ? COMMITMENT[String(data.operacion)]?.[0] ?? 'ACTUALIZAR'
      : OPERATIONS[action] ?? action.toUpperCase();
    const contact = typeof data.tipoContacto === 'string' && CONTACT_TYPES.includes(data.tipoContacto)
      ? data.tipoContacto : null;

    await tx.$executeRawUnsafe(
      `INSERT INTO "RegistroAuditoria" (
        id, "tipoEvento", "actorId", "actorRol", operacion, recurso, "recursoId",
        "postulanteId", resultado, "ocurridoEn", "correlationId",
        "inscripcionId", "tipoHistorial", descripcion, "tipoContacto"
      ) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::uuid, $8::uuid, $9, $10::timestamptz,
        $11::uuid, $12::uuid, $13, $14, $15)`,
      eventId, eventType, id(event.actorId) ?? 'system',
      event.actorRoles.find((role) => ['admin', 'coordinador', 'tutor', 'postulante'].includes(role)) ?? null,
      operation, resource, resourceId, applicant,
      action === 'fallido' ? 'FALLO' : 'EXITO', event.occurredAt, event.correlationId,
      enrollment, historyType, description, contact,
    );

    if (kind === 'postulante.registrado' && applicant) {
      await tx.$executeRawUnsafe('INSERT INTO "PostulanteAuditoria" (id) VALUES ($1::uuid) ON CONFLICT DO NOTHING', applicant);
    }

    if (enrollment && applicant && ['inscripcion.creada', 'tutor.asignado', 'tutor.reasignado'].includes(kind)) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "InscripcionAuditoria" AS current (id, "postulanteId", "programaId", "tutorId", version)
        VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5)
        ON CONFLICT (id) DO UPDATE SET
          "programaId" = COALESCE(current."programaId", EXCLUDED."programaId"),
          "tutorId" = CASE WHEN EXCLUDED.version > current.version THEN EXCLUDED."tutorId" ELSE current."tutorId" END,
          version = GREATEST(current.version, EXCLUDED.version)`,
        enrollment, applicant, id(data.programaId), id(data.tutorId), aggregateVersion,
      );
    }

    const program = id(data.programaId);
    if (kind === 'programa.coordinadores.actualizados' && program && Array.isArray(data.coordinadorIds)) {
      const coordinators = data.coordinadorIds.map(id).filter((value): value is string => value !== null);
      await tx.$executeRawUnsafe(
        `INSERT INTO "ProgramaAuditoria" AS current (id, "coordinadorIds", version)
        VALUES ($1::uuid, ARRAY(SELECT jsonb_array_elements_text($2::jsonb))::uuid[], $3)
        ON CONFLICT (id) DO UPDATE SET "coordinadorIds" = EXCLUDED."coordinadorIds", version = EXCLUDED.version
        WHERE EXCLUDED.version > current.version`,
        program, JSON.stringify(coordinators), aggregateVersion,
      );
    }
  }
}
