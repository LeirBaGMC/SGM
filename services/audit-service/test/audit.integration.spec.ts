import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ACCESS_TOKEN_VERIFIER, Rol } from '@sgm/auth';
import { createTestAuth } from '@sgm/auth/testing';
import { createEvent, EventEnvelope, RabbitBus } from '@sgm/events';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

const broker = process.env.TEST_AUDIT_RABBITMQ_URL;
const integration = broker && process.env.DATABASE_URL ? describe : describe.skip;

integration('Auditoría con PostgreSQL y RabbitMQ', () => {
  jest.setTimeout(30_000);
  let app: INestApplication;
  let db: PrismaService;
  let bus: RabbitBus;
  let auth: Awaited<ReturnType<typeof createTestAuth>>;

  beforeAll(async () => {
    const database = new URL(process.env.DATABASE_URL!);
    const rabbit = new URL(broker!);
    const local = ['127.0.0.1', 'localhost'];
    if (!local.includes(database.hostname) || database.pathname !== '/audit_test' || !local.includes(rabbit.hostname)) {
      throw new Error('Usa audit_test y RabbitMQ locales');
    }
    process.env.RABBITMQ_URL = broker;
    auth = await createTestAuth();
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ACCESS_TOKEN_VERIFIER).useValue(auth.verifier)
      .compile();
    app = module.createNestApplication({ bufferLogs: true });
    configureApp(app);
    await app.init();
    db = app.get(PrismaService);
    bus = app.get(RabbitBus);
  });

  afterAll(async () => { await app?.close(); });

  async function publish(...events: EventEnvelope[]) {
    for (const event of events) await bus.publish(event.eventType, event);
    const ids = [...new Set(events.map(({ eventId }) => eventId))];
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await db.processedEvent.count({ where: { eventId: { in: ids } } }) === ids.length) return;
      await delay(50);
    }
    throw new Error('RabbitMQ no entregó todos los eventos al inbox');
  }

  async function headers(role: Rol, sub = randomUUID().toString()) {
    return { Authorization: `Bearer ${await auth.token({ sub, roles: [role] })}` };
  }

  function event(eventType: string, aggregateId: string, data: Record<string, unknown>, aggregateVersion = 1) {
    return createEvent({ eventType, aggregateId, aggregateVersion, data, producer: 'academic-service' });
  }

  it('ingiere todos los ejemplos, deduplica el eventId y mantiene la bitácora de solo anexado', async () => {
    const dir = join(__dirname, '../../../contracts/examples');
    const schemaDir = join(__dirname, '../../../contracts/events');
    const schemas = readdirSync(schemaDir).filter((name) => name.endsWith('.v1.schema.json'));
    const examples = schemas.map((name) => {
      const example = JSON.parse(readFileSync(join(dir, name.replace('.schema.json', '.json')), 'utf8')) as EventEnvelope;
      return { ...example, eventId: randomUUID() };
    });
    await publish(...examples, examples[0]);
    expect(await db.registroAuditoria.count({ where: { id: { in: examples.map((e) => e.eventId) } } })).toBe(examples.length);
    const sample = examples.find(({ eventType }) => eventType === 'correo.fallido.v1')!;
    const response = await request(app.getHttpServer()).get(`/bitacora/${sample.eventId}`).set(await headers('admin')).expect(200);
    expect(response.body).toMatchObject({ eventId: sample.eventId, resultado: 'FALLO', operacion: 'ENVIAR' });
    expect(response.body).not.toHaveProperty('destinatario');
    expect(await db.registroAuditoria.findUnique({ where: { id: sample.eventId } })).not.toHaveProperty('error');

    await expect(db.registroAuditoria.update({ where: { id: sample.eventId }, data: { operacion: 'CAMBIAR' } })).rejects.toThrow(/solo permite inserciones/);
    await expect(db.registroAuditoria.delete({ where: { id: sample.eventId } })).rejects.toThrow(/solo permite inserciones/);
    await expect(db.$executeRawUnsafe('TRUNCATE "RegistroAuditoria"')).rejects.toThrow(/solo permite inserciones/);
    await request(app.getHttpServer()).get('/health').expect(200);
  });

  it('valida filtros y permite leer la bitácora solo a admin y coordinador', async () => {
    const user = randomUUID();
    const aggregate = randomUUID();
    const first = { ...event('documento.cargado.v1', aggregate, { postulanteId: user }), occurredAt: '2026-12-05T12:00:00Z' };
    const latest = { ...event('documento.cargado.v1', aggregate, { postulanteId: user }), occurredAt: '2026-12-06T12:00:00Z' };
    await publish(first, latest);
    const http = request(app.getHttpServer());
    for (const role of ['admin', 'coordinador'] as const) {
      const auth = await headers(role);
      const response = await http.get('/bitacora').query({
        actorId: 'system', entidad: 'documento', recursoId: aggregate, operacion: 'CARGAR',
        tipoEvento: 'documento.cargado.v1', postulanteId: user, resultado: 'EXITO',
        desde: '2026-12-05T12:00:00Z', hasta: '2026-12-06T12:00:00Z', size: 1, page: 2,
      }).set(auth).expect(200);
      expect(response.body).toMatchObject({ total: 2, page: 2, size: 1, items: [{ eventId: first.eventId }] });
      await http.get(`/bitacora/${latest.eventId}`).set(auth).expect(200);
      await http.get(`/bitacora/${randomUUID()}`).set(auth).expect(404);
      await http.get('/bitacora').query({ size: 101 }).set(auth).expect(400);
    }
    await http.get('/bitacora').expect(401);
    await http.get('/bitacora').set(await headers('tutor')).expect(403);
    await http.get(`/bitacora/${latest.eventId}`).set(await headers('postulante')).expect(403);
  });

  it('limita el historial al tutor actual o programas propios y conserva eventos viejos en la bitácora', async () => {
    const postulanteId = randomUUID().split('-').map((part, idx) => idx === 2 ? '7' + part.slice(1) : idx === 3 ? 'f' + part.slice(1) : part).join('-');
    const other = randomUUID();
    const inscripcionId = randomUUID();
    const programaId = randomUUID();
    const tutor = randomUUID();
    const previousTutor = randomUUID();
    const coordinator = randomUUID();
    const assigned = { postulanteId, inscripcionId, programaId, tutorId: previousTutor };
    const reassigned = event('tutor.reasignado.v1', inscripcionId, { ...assigned, tutorId: tutor }, 2);
    const contact = event('seguimiento.registrado.v1', randomUUID(), {
      postulanteId, inscripcionId, tipoContacto: 'LLAMADA', accion: 'Contenido que no se guarda',
    });
    const otherContact = event('seguimiento.registrado.v1', randomUUID(), { postulanteId, inscripcionId: other });
    await publish(
      reassigned,
      event('inscripcion.creada.v1', inscripcionId, assigned),
      event('inscripcion.creada.v1', other, { ...assigned, inscripcionId: other, programaId: randomUUID(), tutorId: null }),
      event('programa.coordinadores.actualizados.v1', programaId, { programaId, coordinadorIds: [coordinator] }, 2),
      event('programa.coordinadores.actualizados.v1', programaId, { programaId, coordinadorIds: [] }),
      contact, otherContact,
    );
    const http = request(app.getHttpServer());
    const path = `/postulantes/${postulanteId}/historial`;
    for (const [role, sub] of [['tutor', tutor], ['coordinador', coordinator]] as const) {
      const auth = await headers(role, sub);
      const response = await http.get(path).query({ tipo: 'SEGUIMIENTO', orden: 'desc' }).set(auth).expect(200);
      expect(response.body).toMatchObject({
        total: 1, items: [{ id: contact.eventId, tipoContacto: 'LLAMADA', descripcion: 'Seguimiento registrado' }],
      });
      expect(response.text).not.toContain('Contenido que no se guarda');
      await http.get(path).query({ inscripcionId: other }).set(auth).expect(404);
    }
    const admin = await http.get(path).query({ tipo: 'SEGUIMIENTO' }).set(await headers('admin')).expect(200);
    expect(admin.body.total).toBe(2);
    await http.get(path).set(await headers('tutor', previousTutor)).expect(403);
    await http.get(path).set(await headers('coordinador')).expect(403);
    await http.get(path).set(await headers('postulante', postulanteId)).expect(403);
  });
});
