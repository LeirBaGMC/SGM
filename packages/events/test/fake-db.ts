import { SqlExecutor, TransactionalDb } from '../src/db';

/** Base de datos falsa en memoria: simula outbox_event y processed_event con transacciones. */
export class FakeDb implements TransactionalDb {
  processed = new Set<string>();
  outbox: { event_id: string; routing_key: string; payload: unknown; published_at: Date | null; attempts: number }[] = [];
  committedChanges: string[] = [];

  async $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number> {
    return this.exec(query, values, this.processed, this.committedChanges);
  }
  async $queryRawUnsafe<T>(query: string): Promise<T> {
    if (query.includes('FROM outbox_event')) {
      return this.outbox.filter((r) => r.published_at === null) as unknown as T;
    }
    throw new Error(`consulta no simulada: ${query}`);
  }

  async $transaction<R>(fn: (tx: SqlExecutor) => Promise<R>): Promise<R> {
    const processed = new Set(this.processed);
    const changes: string[] = [];
    const tx: SqlExecutor = {
      $executeRawUnsafe: async (q: string, ...v: unknown[]) => this.exec(q, v, processed, changes),
      $queryRawUnsafe: async <T>(q: string) => this.$queryRawUnsafe<T>(q),
    };
    const result = await fn(tx); // si lanza, nada se confirma
    this.processed = processed;
    this.committedChanges.push(...changes);
    return result;
  }

  private exec(query: string, values: unknown[], processed: Set<string>, changes: string[]): number {
    if (query.startsWith('INSERT INTO processed_event')) {
      const id = String(values[0]);
      if (processed.has(id)) return 0;
      processed.add(id);
      return 1;
    }
    if (query.startsWith('INSERT INTO outbox_event')) {
      this.outbox.push({ event_id: String(values[0]), routing_key: String(values[2]), payload: JSON.parse(String(values[3])), published_at: null, attempts: 0 });
      return 1;
    }
    if (query.startsWith('UPDATE outbox_event SET published_at')) {
      const row = this.outbox.find((r) => r.event_id === values[0]);
      if (row) { row.published_at = new Date(); row.attempts += 1; }
      return row ? 1 : 0;
    }
    if (query.startsWith('UPDATE outbox_event SET attempts')) {
      const row = this.outbox.find((r) => r.event_id === values[0]);
      if (row) row.attempts += 1;
      return row ? 1 : 0;
    }
    if (query.startsWith('CHANGE')) { changes.push(String(values[0])); return 1; }
    throw new Error(`sentencia no simulada: ${query}`);
  }
}
