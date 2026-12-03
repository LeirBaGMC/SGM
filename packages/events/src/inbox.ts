import { EventEnvelope, parseEnvelope } from './envelope';
import { SqlExecutor, TransactionalDb } from './db';

export type EventHandler = (event: EventEnvelope, tx: SqlExecutor) => Promise<void>;

export type ProcessResult = 'ack' | 'duplicate' | 'dead-letter';

export interface ProcessOptions {
  maxAttempts?: number;
  /** Espera antes de cada reintento (ms). Por defecto 1 s, 4 s, 16 s. */
  backoffMs?: (attempt: number) => number;
  sleep?: (ms: number) => Promise<void>;
  logger?: Pick<Console, 'error'>;
}

const defaultBackoff = (attempt: number): number => {
  const base = 1000 * 4 ** (attempt - 1);
  return base + Math.floor(Math.random() * 250); // jitter
};

/**
 * Procesa un mensaje con inbox: el registro en processed_event y el cambio del handler
 * van en la MISMA transacción. Si el evento ya se procesó, se ignora (idempotencia).
 * Reintenta con backoff y, si sigue fallando, pide enviarlo a la cola de mensajes fallidos.
 */
export async function processWithInbox(
  raw: Buffer | string,
  db: TransactionalDb,
  handler: EventHandler,
  options: ProcessOptions = {},
): Promise<ProcessResult> {
  const maxAttempts = options.maxAttempts ?? 4;
  const backoff = options.backoffMs ?? defaultBackoff;
  const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const logger = options.logger ?? console;

  let event: EventEnvelope;
  try {
    event = parseEnvelope(raw);
  } catch (error) {
    logger.error(`Mensaje inválido, va a la DLQ: ${String(error)}`);
    return 'dead-letter';
  }

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await db.$transaction(async (tx) => {
        const inserted = await tx.$executeRawUnsafe(
          'INSERT INTO processed_event (event_id, event_type) VALUES ($1::uuid, $2) ON CONFLICT (event_id) DO NOTHING',
          event.eventId,
          event.eventType,
        );
        if (inserted === 0) return 'duplicate' as const;
        await handler(event, tx);
        return 'ack' as const;
      });
    } catch (error) {
      logger.error(`Error procesando ${event.eventType} ${event.eventId} (intento ${attempt}): ${String(error)}`);
      if (attempt < maxAttempts) await sleep(backoff(attempt));
    }
  }
  return 'dead-letter';
}
