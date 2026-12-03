import { randomUUID } from 'node:crypto';

/** Sobre común de todos los eventos (contracts/events/envelope.schema.json). */
export interface EventEnvelope<T = Record<string, unknown>> {
  eventId: string;
  eventType: string;
  occurredAt: string;
  producer: string;
  correlationId: string;
  actorId: string;
  actorRoles: string[];
  aggregateId: string;
  aggregateVersion: number;
  schemaVersion: number;
  data: T;
}

export interface NewEvent<T> {
  eventType: string;
  producer: string;
  aggregateId: string;
  aggregateVersion: number;
  data: T;
  actorId?: string;
  actorRoles?: string[];
  correlationId?: string;
  schemaVersion?: number;
}

const EVENT_TYPE = /^[a-z]+(\.[a-z]+)+\.v[0-9]+$/;

/** Crea un evento completo. actorId 'system' cuando no hay usuario. */
export function createEvent<T>(input: NewEvent<T>): EventEnvelope<T> {
  if (!EVENT_TYPE.test(input.eventType)) {
    throw new Error(`eventType inválido: ${input.eventType} (formato: entidad.accion.v1)`);
  }
  if (!Number.isInteger(input.aggregateVersion) || input.aggregateVersion < 1) {
    throw new Error('aggregateVersion debe ser un entero mayor o igual a 1');
  }
  return {
    eventId: randomUUID(),
    eventType: input.eventType,
    occurredAt: new Date().toISOString(),
    producer: input.producer,
    correlationId: input.correlationId ?? randomUUID(),
    actorId: input.actorId ?? 'system',
    actorRoles: input.actorRoles ?? [],
    aggregateId: input.aggregateId,
    aggregateVersion: input.aggregateVersion,
    schemaVersion: input.schemaVersion ?? 1,
    data: input.data,
  };
}

/** Valida la forma mínima de un sobre recibido por la red. */
export function parseEnvelope(raw: Buffer | string): EventEnvelope {
  const value = JSON.parse(raw.toString()) as Partial<EventEnvelope>;
  const required: (keyof EventEnvelope)[] = [
    'eventId', 'eventType', 'occurredAt', 'producer', 'correlationId',
    'actorId', 'aggregateId', 'aggregateVersion', 'schemaVersion', 'data',
  ];
  for (const key of required) {
    if (value[key] === undefined || value[key] === null) {
      throw new Error(`Evento sin campo obligatorio: ${key}`);
    }
  }
  return { actorRoles: [], ...value } as EventEnvelope;
}

/**
 * Regla de eventos fuera de orden (MASTER_PLAN §6): se aplica un evento solo si su versión
 * es mayor que la última aplicada para ESA entidad.
 */
export function isNewerVersion(lastAppliedVersion: number | null | undefined, incoming: number): boolean {
  return lastAppliedVersion === null || lastAppliedVersion === undefined || incoming > lastAppliedVersion;
}
