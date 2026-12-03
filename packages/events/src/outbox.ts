import { EventEnvelope } from './envelope';
import { SqlExecutor, TransactionalDb } from './db';

/**
 * Guarda el evento en la tabla outbox. DEBE llamarse con el mismo `tx` de la transacción
 * que cambia los datos: así el cambio y el evento se guardan juntos o no se guarda ninguno.
 */
export async function addToOutbox<T>(tx: SqlExecutor, event: EventEnvelope<T>): Promise<void> {
  await tx.$executeRawUnsafe(
    'INSERT INTO outbox_event (event_id, event_type, routing_key, payload) VALUES ($1::uuid, $2, $3, $4::jsonb)',
    event.eventId,
    event.eventType,
    event.eventType,
    JSON.stringify(event),
  );
}

export interface Publisher {
  /** Debe resolverse solo cuando RabbitMQ confirma (publisher confirm). */
  publish(routingKey: string, event: EventEnvelope): Promise<void>;
}

interface OutboxRow {
  event_id: string;
  routing_key: string;
  payload: EventEnvelope | string;
}

export interface OutboxRelayOptions {
  intervalMs?: number;
  batchSize?: number;
  logger?: Pick<Console, 'error' | 'log'>;
}

/**
 * Publica los eventos pendientes del outbox. Usa FOR UPDATE SKIP LOCKED para que varias
 * réplicas del mismo servicio no publiquen el mismo evento a la vez.
 */
export class OutboxRelay {
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly intervalMs: number;
  private readonly batchSize: number;
  private readonly logger: Pick<Console, 'error' | 'log'>;

  constructor(
    private readonly db: TransactionalDb,
    private readonly publisher: Publisher,
    options: OutboxRelayOptions = {},
  ) {
    this.intervalMs = options.intervalMs ?? 1000;
    this.batchSize = options.batchSize ?? 50;
    this.logger = options.logger ?? console;
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), this.intervalMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  /** Una pasada: publica hasta `batchSize` eventos. Devuelve cuántos publicó. */
  async tick(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      return await this.db.$transaction(async (tx) => {
        const rows = await tx.$queryRawUnsafe<OutboxRow[]>(
          `SELECT event_id, routing_key, payload FROM outbox_event
           WHERE published_at IS NULL ORDER BY created_at
           LIMIT ${Math.trunc(this.batchSize)} FOR UPDATE SKIP LOCKED`,
        );
        let published = 0;
        for (const row of rows) {
          const event = typeof row.payload === 'string' ? (JSON.parse(row.payload) as EventEnvelope) : row.payload;
          try {
            await this.publisher.publish(row.routing_key, event);
            await tx.$executeRawUnsafe(
              'UPDATE outbox_event SET published_at = now(), attempts = attempts + 1 WHERE event_id = $1::uuid',
              row.event_id,
            );
            published += 1;
          } catch (error) {
            await tx.$executeRawUnsafe(
              'UPDATE outbox_event SET attempts = attempts + 1, last_error = $2 WHERE event_id = $1::uuid',
              row.event_id,
              String(error).slice(0, 500),
            );
            this.logger.error(`No se pudo publicar ${row.event_id}: ${String(error)}`);
            break; // conserva el orden: reintenta desde este evento en la próxima pasada
          }
        }
        return published;
      });
    } catch (error) {
      this.logger.error(`Fallo del relay de outbox: ${String(error)}`);
      return 0;
    } finally {
      this.running = false;
    }
  }
}
