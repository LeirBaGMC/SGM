import { Notifications } from "../src/domain/notifications";
import { Workers } from "../src/domain/workers";
import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { RabbitBus } from '@sgm/events';
import { ACCESS_TOKEN_VERIFIER } from '@sgm/auth';
import { createTestAuth } from '@sgm/auth/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

/** Ejemplo de prueba de integración HTTP sin base de datos ni RabbitMQ reales. */
describe('notifications-service /health', () => {
  let app: INestApplication;
  let dbOk = true;

  beforeAll(async () => {
    const auth = await createTestAuth();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Notifications).useValue({})
      .overrideProvider(Workers).useValue({})
      .overrideProvider(ACCESS_TOKEN_VERIFIER).useValue(auth.verifier)
      .overrideProvider(PrismaService).useValue({ $queryRawUnsafe: async () => { if (!dbOk) throw new Error('caída'); return [1]; } })
      .overrideProvider(RabbitBus).useValue({ isConnected: () => true, close: async () => undefined, publish: async () => undefined })
      .compile();
    app = moduleRef.createNestApplication({ bufferLogs: true });
    configureApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  it('responde ok sin token', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', db: 'ok', rabbit: 'ok' });
  });

  it('responde 503 en formato problem+json si la base no responde', async () => {
    dbOk = false;
    const res = await request(app.getHttpServer()).get('/health').expect(503);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.status).toBe(503);
    dbOk = true;
  });

  it('una ruta inexistente responde 404 en formato problem+json', async () => {
    const res = await request(app.getHttpServer()).get('/no-existe').expect(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.title).toBe('NotFound');
  });
});
