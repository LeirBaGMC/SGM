import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { ACCESS_TOKEN_VERIFIER, Rol } from "@sgm/auth";
import { createTestAuth } from "@sgm/auth/testing";
import { createEvent, processWithInbox, RabbitBus } from "@sgm/events";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/prisma/prisma.service";
import { Projections } from "../src/domain/projections";
const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)("Casos y seguimientos con PostgreSQL", () => {
  let app: INestApplication,
    db: PrismaService,
    caso: string,
    seguimiento: string;
  const ids = {
    owner: randomUUID(),
    outsider: randomUUID(),
    tutor: randomUUID(),
    otherTutor: randomUUID(),
    coordinator: randomUUID(),
    otherCoordinator: randomUUID(),
  };
  const tokens: Record<string, string> = {};
  const enrollment = randomUUID(),
    program = randomUUID(),
    course = randomUUID();
  const call = (
    actor: string,
    method: "get" | "post" | "put" | "patch",
    path: string,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](path)
      .set("Authorization", "Bearer " + tokens[actor])
      .send(body);
  const day = (delta: number) =>
    new Date(Date.now() + delta * 86400000).toISOString();
  beforeAll(async () => {
    const target = new URL(url!);
    if (
      !["localhost", "127.0.0.1"].includes(target.hostname) ||
      target.pathname !== "/followup_test"
    )
      throw Error("Usa followup_test local.");
    Object.assign(process.env, { DATABASE_URL: url, LOG_LEVEL: "silent" });
    execFileSync(
      process.execPath,
      ["../../node_modules/prisma/build/index.js", "migrate", "deploy"],
      { env: process.env },
    );
    const auth = await createTestAuth();
    const roles: Record<string, Rol> = {
      owner: "postulante",
      outsider: "postulante",
      tutor: "tutor",
      otherTutor: "tutor",
      coordinator: "coordinador",
      otherCoordinator: "coordinador",
    };
    for (const [key, sub] of Object.entries(ids))
      tokens[key] = await auth.token({ sub, roles: [roles[key]] });
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ACCESS_TOKEN_VERIFIER)
      .useValue(auth.verifier)
      .overrideProvider(RabbitBus)
      .useValue({
        close: async () => undefined,
        subscribe: async () => undefined,
        isConnected: () => true,
        publish: async () => {
          throw Error("Relay desactivado");
        },
      })
      .compile();
    app = m.createNestApplication({ bufferLogs: true });
    configureApp(app);
    await app.init();
    db = app.get(PrismaService);
    for (const [eventType, aggregateId, data] of [
      [
        "inscripcion.creada.v1",
        enrollment,
        {
          inscripcionId: enrollment,
          postulanteId: ids.owner,
          programaId: program,
          cursoId: course,
          tutorId: ids.tutor,
          fechaInscripcion: day(-4),
          fechaInicioCurso: day(-5),
          fechaLimite: day(20),
        },
      ],
      [
        "programa.coordinadores.actualizados.v1",
        program,
        { programaId: program, coordinadorIds: [ids.coordinator] },
      ],
    ] as const) {
      const e = createEvent({
        eventType,
        aggregateId,
        aggregateVersion: 1,
        producer: "academic-service",
        data,
      });
      expect(
        await processWithInbox(
          JSON.stringify(e),
          db,
          (data, tx) => app.get(Projections).apply(data, tx),
          { maxAttempts: 1 },
        ),
      ).toBe("ack");
    }
  }, 30000);
  afterAll(async () => {
    await app?.close();
  });
  it("genera un caso, limita su acceso y aplica las transiciones", async () => {
    const route = "/inscripciones/" + enrollment + "/casos";
    await call("otherTutor", "post", route, { motivo: "Ajeno" }).expect(403);
    const res = await call("tutor", "post", route, {
      motivo: "Dar seguimiento",
    }).expect(201);
    caso = res.body.id;
    expect(res.body.numero).toMatch(/^SEG-\d{4}-\d{6}$/);
    expect(res.body.estado).toBe("ABIERTO");
    await call("coordinator", "get", "/casos/" + caso).expect(200);
    await call("otherCoordinator", "get", "/casos/" + caso).expect(403);
    await call("owner", "get", "/casos/" + caso).expect(403);
    expect(
      (
        await call("tutor", "put", "/casos/" + caso + "/estado", {
          estado: "CERRADO_RESUELTO",
        }).expect(409)
      ).body.code,
    ).toBe("TRANSICION_INVALIDA");
    await call("tutor", "put", "/casos/" + caso + "/estado", {
      estado: "EN_SEGUIMIENTO",
    }).expect(200);
  });
  it("registra seguimiento, responde como dueño y conserva la actividad", async () => {
    const route = "/casos/" + caso + "/seguimientos";
    const dto = {
      fechaHora: day(-1),
      tipoContacto: "LLAMADA",
      accionRealizada: "Consulta",
      requiereRespuesta: true,
      compromisos: [{ descripcion: "Enviar evidencia" }],
    };
    expect(
      (
        await call("tutor", "post", route, {
          ...dto,
          fechaHora: day(1),
        }).expect(422)
      ).body.code,
    ).toBe("FECHA_FUTURA");
    const res = await call("tutor", "post", route, dto).expect(201);
    seguimiento = res.body.id;
    expect(res.body.compromisos).toHaveLength(1);
    const compromiso = res.body.compromisos[0].id;
    await call(
      "otherTutor",
      "patch",
      "/seguimientos/" + seguimiento + "/compromisos/" + compromiso,
      { cumplido: true },
    ).expect(403);
    await call(
      "tutor",
      "patch",
      "/seguimientos/" + seguimiento + "/compromisos/" + compromiso,
      { cumplido: true },
    ).expect(200);
    const reply = "/seguimientos/" + seguimiento + "/respuesta";
    await call("outsider", "post", reply, { respuesta: "Ajena" }).expect(403);
    const response = await call("owner", "post", reply, {
      respuesta: "Confirmo",
    }).expect(200);
    const a = await call(
      "owner",
      "get",
      "/inscripciones/" + enrollment + "/avance",
    ).expect(200);
    expect(a.body.ultimaActividad).toBe(response.body.fechaRespuesta);
    expect(a.body.riesgo).toBeUndefined();
    await call("owner", "post", reply, { respuesta: "Duplicada" }).expect(409);
    const events = await db.outboxEvent.findMany({
      where: { payload: { path: ["aggregateId"], equals: seguimiento } },
    });
    expect(events.map((e) => e.eventType).sort()).toEqual([
      "compromiso.actualizado.v1",
      "seguimiento.registrado.v1",
      "seguimiento.respondido.v1",
    ]);
    const data = (type: string) =>
      (
        events.find((e) => e.eventType === type)?.payload as {
          data: Record<string, unknown>;
        }
      ).data;
    expect(data("seguimiento.registrado.v1").numeroSeguimiento).toBe(data("seguimiento.registrado.v1").numeroCaso + "-01");
    expect(data("seguimiento.registrado.v1").compromisos).toEqual([
      { compromisoId: compromiso, descripcion: "Enviar evidencia", fechaLimite: null },
    ]);
    expect(data("compromiso.actualizado.v1")).toMatchObject({
      compromisoId: compromiso,
      operacion: "CUMPLIDO",
      cumplido: true,
    });
  });
});
