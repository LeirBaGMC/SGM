import { addToOutbox, createEvent, isNewerVersion, OutboxRelay, parseEnvelope, processWithInbox } from '../src';
import { FakeDb } from './fake-db';

const sinEspera = { sleep: async () => undefined, logger: { error: () => undefined } };

function evento(version = 1) {
  return createEvent({
    eventType: 'evidencia.aprobada.v1',
    producer: 'evidence-service',
    aggregateId: '11111111-1111-1111-1111-111111111111',
    aggregateVersion: version,
    actorId: 'tutor-1',
    actorRoles: ['tutor'],
    data: { evidenciaId: 'e1' },
  });
}

describe('sobre de eventos', () => {
  it('crea un evento completo con valores por defecto', () => {
    const e = evento();
    expect(e.eventId).toMatch(/^[0-9a-f-]{36}$/);
    expect(e.schemaVersion).toBe(1);
    expect(parseEnvelope(JSON.stringify(e))).toEqual(e);
  });

  it('rechaza un eventType sin versión', () => {
    expect(() => createEvent({ ...evento(), eventType: 'evidencia.aprobada' })).toThrow();
  });

  it('rechaza un sobre incompleto', () => {
    expect(() => parseEnvelope('{"eventId":"x"}')).toThrow(/eventType/);
  });

  it('E01: un evento con versión vieja no sobrescribe uno más nuevo', () => {
    expect(isNewerVersion(null, 1)).toBe(true);
    expect(isNewerVersion(3, 4)).toBe(true);
    expect(isNewerVersion(3, 3)).toBe(false);
    expect(isNewerVersion(3, 2)).toBe(false);
  });
});

describe('inbox', () => {
  it('procesa una vez y marca el duplicado (A02)', async () => {
    const db = new FakeDb();
    const e = evento();
    const handler = jest.fn(async (_e, tx) => { await tx.$executeRawUnsafe('CHANGE', 'avance+1'); });
    expect(await processWithInbox(JSON.stringify(e), db, handler, sinEspera)).toBe('ack');
    expect(await processWithInbox(JSON.stringify(e), db, handler, sinEspera)).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(db.committedChanges).toEqual(['avance+1']);
  });

  it('si el handler falla no deja el evento marcado ni el cambio a medias, y reintenta', async () => {
    const db = new FakeDb();
    let intentos = 0;
    const handler = async (_e: unknown, tx: { $executeRawUnsafe: (q: string, ...v: unknown[]) => Promise<number> }) => {
      intentos += 1;
      await tx.$executeRawUnsafe('CHANGE', `intento-${intentos}`);
      if (intentos < 3) throw new Error('fallo temporal');
    };
    expect(await processWithInbox(JSON.stringify(evento()), db, handler, sinEspera)).toBe('ack');
    expect(db.committedChanges).toEqual(['intento-3']);
  });

  it('manda a la DLQ cuando se agotan los intentos', async () => {
    const db = new FakeDb();
    const handler = jest.fn(async () => { throw new Error('siempre falla'); });
    expect(await processWithInbox(JSON.stringify(evento()), db, handler, { ...sinEspera, maxAttempts: 3 })).toBe('dead-letter');
    expect(handler).toHaveBeenCalledTimes(3);
    expect(db.processed.size).toBe(0);
  });

  it('manda a la DLQ un mensaje que no es JSON válido', async () => {
    expect(await processWithInbox('no-json', new FakeDb(), jest.fn(), sinEspera)).toBe('dead-letter');
  });
});

describe('outbox', () => {
  it('publica los pendientes y los marca como publicados', async () => {
    const db = new FakeDb();
    await db.$transaction((tx) => addToOutbox(tx, evento(1)));
    await db.$transaction((tx) => addToOutbox(tx, evento(2)));
    const publicados: number[] = [];
    const relay = new OutboxRelay(db, { publish: async (_k, e) => { publicados.push(e.aggregateVersion); } });
    expect(await relay.tick()).toBe(2);
    expect(publicados).toEqual([1, 2]);
    expect(await relay.tick()).toBe(0);
  });

  it('si RabbitMQ no confirma, el evento queda pendiente para la próxima pasada', async () => {
    const db = new FakeDb();
    await db.$transaction((tx) => addToOutbox(tx, evento()));
    let caido = true;
    const relay = new OutboxRelay(db, { publish: async () => { if (caido) throw new Error('sin conexión'); } }, { logger: { error: () => undefined, log: () => undefined } });
    expect(await relay.tick()).toBe(0);
    expect(db.outbox[0].published_at).toBeNull();
    caido = false;
    expect(await relay.tick()).toBe(1);
  });
});
