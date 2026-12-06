import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { ACCESS_TOKEN_VERIFIER } from "@sgm/auth";
import { createTestAuth, TestAuth } from "@sgm/auth/testing";
import { RabbitBus } from "@sgm/events";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/prisma/prisma.service";
import { AcademicService } from "../src/domain/academic.service";

describe("Contrato HTTP y autorización", () => {
  let app: INestApplication, auth: TestAuth;
  const handlers = {
    asignarRoles: jest.fn(),
    crearPrograma: jest.fn().mockResolvedValue({}),
    guardarPonderaciones: jest.fn(),
    listarUsuarios: jest.fn(),
    obtenerParametrosInternos: jest.fn().mockResolvedValue({ items: [] }),
  };
  beforeAll(async () => {
    process.env.LOG_LEVEL = "silent";
    process.env.INTERNAL_TOKEN = "test-internal-only";
    auth = await createTestAuth();
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ACCESS_TOKEN_VERIFIER)
      .useValue(auth.verifier)
      .overrideProvider(AcademicService)
      .useValue(handlers)
      .overrideProvider(PrismaService)
      .useValue({ $queryRawUnsafe: async () => [] })
      .overrideProvider(RabbitBus)
      .useValue({ close: async () => undefined, isConnected: () => true })
      .compile();
    app = module.createNestApplication({ bufferLogs: true });
    configureApp(app);
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  it("rechaza solicitudes sin token e ID Tokens", async () => {
    const res = await request(app.getHttpServer()).get("/usuarios").expect(401);
    expect(res.body.code).toBe("NO_AUTENTICADO");
    await request(app.getHttpServer())
      .get("/usuarios")
      .auth(
        await auth.token({
          sub: randomUUID(),
          roles: ["admin"],
          tokenUse: "id",
        }),
        { type: "bearer" },
      )
      .expect(401);
  });
  it.each([
    ["put", "/usuarios/ID/roles", { roles: ["admin"] }],
    ["delete", "/postulaciones/ID/asignacion", undefined],
    [
      "post",
      "/inscripciones/ID/prorrogas",
      { fechaLimiteNueva: "2027-01-01T00:00:00Z", motivo: "Prueba" },
    ],
  ])(
    "impide escalamiento de un postulante: %s %s",
    async (method, path, body) => {
      const token = await auth.token({
        sub: randomUUID(),
        roles: ["postulante"],
      });
      const url = path.replace("ID", randomUUID());
      const agent = request(app.getHttpServer());
      const call =
        method === "put"
          ? agent.put(url)
          : method === "delete"
            ? agent.delete(url)
            : agent.post(url);
      await call.auth(token, { type: "bearer" }).send(body).expect(403);
    },
  );
  it("rechaza campos desconocidos, null y paginación fuera de rango", async () => {
    const token = await auth.token({ sub: randomUUID(), roles: ["admin"] });
    for (const body of [
      { nombre: "Programa", sorpresa: true },
      { nombre: null },
      { nombre: "ab" },
    ]) {
      const res = await request(app.getHttpServer())
        .post("/programas")
        .auth(token, { type: "bearer" })
        .send(body)
        .expect(400);
      expect(res.headers["content-type"]).toContain("application/problem+json");
    }
    await request(app.getHttpServer())
      .get("/usuarios?size=101")
      .auth(token, { type: "bearer" })
      .expect(400);
    await request(app.getHttpServer())
      .get("/usuarios?activo=quizas")
      .auth(token, { type: "bearer" })
      .expect(400);
    expect(handlers.crearPrograma).not.toHaveBeenCalled();
  });
  it("valida los DTOs anidados y UUID de ruta", async () => {
    const token = await auth.token({ sub: randomUUID(), roles: ["admin"] });
    await request(app.getHttpServer())
      .put(`/cursos/${randomUUID()}/ponderaciones`)
      .auth(token, { type: "bearer" })
      .send({ items: [{ actividadId: "x", ponderacion: "100" }] })
      .expect(400);
    await request(app.getHttpServer())
      .put("/cursos/no-uuid/ponderaciones")
      .auth(token, { type: "bearer" })
      .send({ items: [] })
      .expect(400);
    expect(handlers.guardarPonderaciones).not.toHaveBeenCalled();
  });
  it("las rutas internas exigen el secreto aun con Access Token", async () => {
    await request(app.getHttpServer())
      .get("/internal/v1/parametros")
      .auth(await auth.token({ sub: randomUUID(), roles: ["admin"] }), {
        type: "bearer",
      })
      .expect(401);
    await request(app.getHttpServer())
      .get("/internal/v1/parametros")
      .set("X-Internal-Token", "test-internal-only")
      .expect(200, { items: [] });
  });
});
