import 'reflect-metadata';
import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ACCESS_TOKEN_VERIFIER, AuthModule, AuthUser, CurrentUser, Internal, Public, Roles, rolesFromGroups, cognitoAccessTokenVerifier } from '../src';
import { createTestAuth, TestAuth } from '../src/testing';

@Controller()
class DemoController {
  @Public() @Get('health') health() { return { status: 'ok' }; }
  @Get('me') me(@CurrentUser() u: AuthUser) { return { sub: u.sub, roles: u.roles }; }
  @Roles('tutor') @Get('solo-tutor') tutor() { return { ok: true }; }
  @Internal() @Get('internal/v1/algo') interno() { return { ok: true }; }
}

describe('AuthModule', () => {
  let app: INestApplication;
  let auth: TestAuth;

  beforeAll(async () => {
    process.env.INTERNAL_TOKEN = 'secreto-interno-de-prueba';
    auth = await createTestAuth();
    const moduleRef = await Test.createTestingModule({ imports: [AuthModule.forRoot()], controllers: [DemoController] })
      .overrideProvider(ACCESS_TOKEN_VERIFIER).useValue(auth.verifier)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());

  it('/health no pide token', () => request(app.getHttpServer()).get('/health').expect(200));
  it('sin token responde 401', () => request(app.getHttpServer()).get('/me').expect(401));

  it('con Access Token válido devuelve el usuario del token', async () => {
    const token = await auth.token({ sub: 'u-1', roles: ['tutor'] });
    const res = await request(app.getHttpServer()).get('/me').set('Authorization', `Bearer ${token}`).expect(200);
    expect(res.body).toEqual({ sub: 'u-1', roles: ['tutor'] });
  });

  it('rechaza un ID Token (token_use distinto de access)', async () => {
    const token = await auth.token({ sub: 'u-1', tokenUse: 'id' });
    await request(app.getHttpServer()).get('/me').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it('rechaza un token de otro cliente', async () => {
    const token = await auth.token({ sub: 'u-1', clientId: 'otro' });
    await request(app.getHttpServer()).get('/me').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it('rechaza un token vencido', async () => {
    const token = await auth.token({ sub: 'u-1', expiresIn: '-1m' });
    await request(app.getHttpServer()).get('/me').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it('un postulante no entra a una ruta de tutor (403)', async () => {
    const token = await auth.token({ sub: 'u-2', roles: ['postulante'] });
    await request(app.getHttpServer()).get('/solo-tutor').set('Authorization', `Bearer ${token}`).expect(403);
  });

  it('ruta interna exige X-Internal-Token', async () => {
    await request(app.getHttpServer()).get('/internal/v1/algo').expect(401);
    await request(app.getHttpServer()).get('/internal/v1/algo').set('X-Internal-Token', 'malo').expect(401);
    await request(app.getHttpServer()).get('/internal/v1/algo').set('X-Internal-Token', 'secreto-interno-de-prueba').expect(200);
  });
});

describe('roles y configuración', () => {
  it('sin grupos se trata como postulante; ignora grupos desconocidos', () => {
    expect(rolesFromGroups(undefined)).toEqual(['postulante']);
    expect(rolesFromGroups(['tutor', 'raro'])).toEqual(['tutor']);
  });
  it('el verificador de Cognito exige configuración', () => {
    expect(() => cognitoAccessTokenVerifier({ userPoolId: '', clientId: [] })).toThrow(/COGNITO/);
  });
});
