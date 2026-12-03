/**
 * Lo mínimo que necesitamos de la base de datos. PrismaClient y su cliente de transacción
 * cumplen esta interfaz, así la librería no depende de Prisma.
 */
export interface SqlExecutor {
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number>;
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
}

export interface TransactionalDb extends SqlExecutor {
  $transaction<R>(fn: (tx: SqlExecutor) => Promise<R>): Promise<R>;
}

/** SQL para la migración inicial de cada servicio (la plantilla ya la incluye). */
export const EVENT_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS outbox_event (
  event_id      UUID PRIMARY KEY,
  event_type    TEXT NOT NULL,
  routing_key   TEXT NOT NULL,
  payload       JSONB NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at  TIMESTAMPTZ,
  attempts      INTEGER NOT NULL DEFAULT 0,
  last_error    TEXT
);
CREATE INDEX IF NOT EXISTS outbox_event_pendientes ON outbox_event (created_at) WHERE published_at IS NULL;

CREATE TABLE IF NOT EXISTS processed_event (
  event_id      UUID PRIMARY KEY,
  event_type    TEXT NOT NULL,
  processed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;
