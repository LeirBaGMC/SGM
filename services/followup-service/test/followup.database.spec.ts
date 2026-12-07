/**
 * Pruebas TDD de integración (business-rules §9: A02, E01, P01, R12) con PostgreSQL real.
 * Se omiten si no hay TEST_DATABASE_URL (apuntando a la base local followup_test).
 * Las escribió Claude antes de la implementación: Codex implementa hasta que pasen, sin
 * cambiarlas. Mismo arnés que services/evidence-service/test/evidence.database.spec.ts.
 */
import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { ACCESS_TOKEN_VERIFIER, Rol } from "@sgm/auth";
import { createTestAuth } from "@sgm/auth/testing";
import { createEvent, processWithInbox, RabbitBus } from "@sgm/events";
import request from "supertest";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer, Server } from "node:http";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/prisma/prisma.service";
import { Projections } from "../src/domain/projections";

const url = process.env.TEST_DATABASE_URL;
const DIA = 86_400_000;
const enDias = (n: number) => new Date(Date.now() + n * DIA).toISOString();

(url ? describe : describe.skip)("followup-service con eventos y PostgreSQL real", () => {
  let app: INestApplication, db: PrismaService, academic: Server;
  const programa = randomUUID(),
    curso = randomUUID(),
    a1 = randomUUID(),
    a2 = randomUUID();
  const users = {
    admin: randomUUID(),
    postulante: randomUUID(),
    tutor1: randomUUID(),
    tutor2: randomUUID(),
  };
  const tokens: Record<string, string> = {};
  let llamadasParametros = 0;

  const event = (
    eventType: string,
    aggregateId: string,
    aggregateVersion: number,
    data: object,
    producer = "academic-service",
  ) =>
    createEvent({
      eventType,
      aggregateId,
      aggregateVersion,
      data,
      producer,
      actorId: "system",
      actorRoles: [],
      correlationId: randomUUID(),
    });
  const consume = (e: ReturnType<typeof event>) =>
    processWithInbox(
      JSON.stringify(e),
      db,
      (data, tx) => app.get(Projections).apply(data, tx),
      { maxAttempts: 1 },
    );
  const get = (user: keyof typeof users, path: string) =>
    request(app.getHttpServer()).get(path).set("Authorization", "Bearer " + tokens[user]);
  const motivos = async (inscripcionId: string) =>
    ((await get("admin", `/inscripciones/${inscripcionId}/riesgo`).expect(200)).body
      .motivos as { codigo: string }[]).map((m) => m.codigo);

  const inscribir = (
    inscripcionId: string,
    fechas: { inscripcion: number; inicio: number; limite: number },
  ) =>
    event("inscripcion.creada.v1", inscripcionId, 1, {
      inscripcionId,
      postulanteId: users.postulante,
      programaId: programa,
      convocatoriaId: randomUUID(),
      cursoId: curso,
      tutorId: users.tutor1,
      fechaInscripcion: enDias(fechas.inscripcion),
      fechaInicioCurso: enDias(fechas.inicio),
      fechaLimite: enDias(fechas.limite),
      inscritoPor: users.postulante,
      motivo: null,
    });
  const actividad = (id: string, version: number, ponderacion: number, obligatoria = false) =>
    event("actividad.actualizada.v1", id, version, {
      actividadId: id,
      cursoId: curso,
      nombre: "Actividad " + ponderacion,
      tipo: "TAREA",
      obligatoria,
      ponderacion,
      fechaLimite: enDias(90),
      eliminada: false,
    });
  const aprobada = (inscripcionId: string, actividadId: string, evidenciaId = randomUUID()) =>
    event(
      "evidencia.aprobada.v1",
      evidenciaId,
      2,
      {
        evidenciaId,
        inscripcionId,
        postulanteId: users.postulante,
        actividadId,
        version: 1,
        revisadoPor: users.tutor1,
        fechaRevision: enDias(0),
        observacion: null,
      },
      "evidence-service",
    );

  beforeAll(async () => {
    const target = new URL(url!);
    if (
      !["localhost", "127.0.0.1"].includes(target.hostname) ||
      target.pathname !== "/followup_test"
    )
      throw Error("Usa la base local followup_test.");
    // academic falso: solo los parámetros (valores por defecto de business-rules).
    academic = createServer((req, res) => {
      if (
        req.url !== "/internal/v1/parametros" ||
        req.headers["x-internal-token"] !== "followup-test-only"
      ) {
        res.writeHead(404).end();
        return;
      }
      llamadasParametros++;
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          items: [
            ["AVANCE_MINIMO_APROBACION", "70", "DECIMAL"],
            ["BRECHA_RIESGO_ALTO", "20", "DECIMAL"],
            ["DIAS_INACTIVIDAD_RIESGO_ALTO", "7", "INT"],
            ["SEGUIMIENTOS_SIN_RESPUESTA_RIESGO_ALTO", "2", "INT"],
            ["HORAS_SEGUIMIENTO_SIN_RESPUESTA", "72", "INT"],
          ].map(([clave, valor, tipoDato]) => ({
            clave,
            valor,
            tipoDato,
            descripcion: null,
            actualizadoEn: enDias(0),
          })),
        }),
      );
    });
    await new Promise<void>((resolve) => academic.listen(0, "127.0.0.1", resolve));
    Object.assign(process.env, {
      DATABASE_URL: url,
      LOG_LEVEL: "silent",
      INTERNAL_TOKEN: "followup-test-only",
      ACADEMIC_URL: "http://127.0.0.1:" + (academic.address() as { port: number }).port,
    });
    execFileSync(
      process.execPath,
      ["../../node_modules/prisma/build/index.js", "migrate", "deploy"],
      { env: process.env },
    );
    const auth = await createTestAuth();
    for (const [key, sub] of Object.entries(users)) {
      const role: Rol = key === "admin" ? "admin" : key === "postulante" ? "postulante" : "tutor";
      tokens[key] = await auth.token({ sub, roles: [role] });
    }
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ACCESS_TOKEN_VERIFIER)
      .useValue(auth.verifier)
      .overrideProvider(RabbitBus)
      .useValue({
        close: async () => undefined,
        subscribe: async () => undefined,
        publish: async () => {
          throw Error("Relay desactivado para la prueba");
        },
        isConnected: () => true,
      })
      .compile();
    app = module.createNestApplication({ bufferLogs: true });
    configureApp(app);
    await app.init();
    db = app.get(PrismaService);
  }, 60000);

  afterAll(async () => {
    await app?.close();
    academic?.closeAllConnections();
    academic?.close();
  });

  const inscripcion = randomUUID();

  it("muestra el nombre actualizado y conserva la versión mayor", async () => {
      const replay = process.env.TEST_USER_UPDATE_EVENT_FILE;
      const update = replay
        ? (JSON.parse(readFileSync(replay, "utf8")) as ReturnType<typeof event>)
        : event("usuario.actualizado.v1", users.postulante, 3, {
            usuarioId: users.postulante,
            nombres: "Alex",
            apellidos: "Carrion",
            email: "alex@example.test",
            roles: ["postulante"],
          });
      const enrollment = randomUUID();
      const created = inscribir(enrollment, {
        inscripcion: -1,
        inicio: -2,
        limite: 15,
      });
      expect(
        await consume({
          ...created,
          data: { ...created.data, postulanteId: update.aggregateId },
        }),
      ).toBe("ack");
      expect(await consume(update)).toBe("ack");
      expect(await consume(update)).toBe("duplicate");
      expect(
        await consume(
          event("usuario.registrado.v1", update.aggregateId, 1, {
            usuarioId: update.aggregateId,
            nombres: "",
            apellidos: "",
          }),
        ),
      ).toBe("ack");
      const response = await get("tutor1", "/tutor/postulantes").expect(200);
      expect(response.body.items).toContainEqual(
        expect.objectContaining({
          inscripcionId: enrollment,
          postulanteNombre: "Alex Carrion",
        }),
      );
    });

    it("E01: un evento más antiguo que llega después no sobrescribe al más nuevo", async () => {
    expect(await consume(inscribir(inscripcion, { inscripcion: -5, inicio: -10, limite: 95 }))).toBe("ack");
    expect(await consume(actividad(a1, 2, 60, true))).toBe("ack");
    expect(await consume(actividad(a1, 1, 10))).toBe("ack"); // versión vieja: se ignora
    expect(await consume(actividad(a2, 1, 40))).toBe("ack");
    expect(await consume(aprobada(inscripcion, a1))).toBe("ack");
    const avance = (await get("admin", `/inscripciones/${inscripcion}/avance`).expect(200)).body;
    expect(avance).toMatchObject({ avance: 60, actividadesTotal: 2, actividadesAprobadas: 1 });
  });

  it("A02: evidencia.aprobada.v1 duplicado (mismo eventId) no cambia el avance", async () => {
    const e = aprobada(inscripcion, a2);
    expect(await consume(e)).toBe("ack");
    expect(await consume(e)).toBe("duplicate");
    const avance = (await get("admin", `/inscripciones/${inscripcion}/avance`).expect(200)).body;
    expect(avance).toMatchObject({ avance: 100, estadoProceso: "COMPLETADO" });
  });

  it("A03: otra versión aprobada de la misma actividad no vuelve a sumar", async () => {
    expect(await consume(aprobada(inscripcion, a2))).toBe("ack");
    const avance = (await get("admin", `/inscripciones/${inscripcion}/avance`).expect(200)).body;
    expect(avance.avance).toBe(100);
    expect(avance.actividadesAprobadas).toBe(2);
  });

  it("P01: el tutor anterior pierde acceso al recibir tutor.reasignado.v1", async () => {
    await get("tutor1", `/inscripciones/${inscripcion}/riesgo`).expect(200);
    await get("tutor2", `/inscripciones/${inscripcion}/riesgo`).expect(403);
    expect(
      await consume(
        event("tutor.reasignado.v1", inscripcion, 2, {
          inscripcionId: inscripcion,
          postulanteId: users.postulante,
          tutorAnteriorId: users.tutor1,
          tutorId: users.tutor2,
        }),
      ),
    ).toBe("ack");
    await get("tutor1", `/inscripciones/${inscripcion}/riesgo`).expect(403);
    await get("tutor2", `/inscripciones/${inscripcion}/riesgo`).expect(200);
    // El postulante nunca ve el semáforo, pero sí su avance.
    await get("postulante", `/inscripciones/${inscripcion}/riesgo`).expect(403);
    await get("postulante", `/inscripciones/${inscripcion}/avance`).expect(200);
  });

  it("R12: una prórroga después del vencimiento original recalcula con la fecha prorrogada", async () => {
    const vencida = randomUUID();
    expect(await consume(inscribir(vencida, { inscripcion: -40, inicio: -45, limite: -1 }))).toBe("ack");
    expect(await motivos(vencida)).toContain("PLAZO_VENCIDO");
    expect(
      await consume(
        event("plazo.prorrogado.v1", vencida, 2, {
          inscripcionId: vencida,
          postulanteId: users.postulante,
          fechaLimiteAnterior: enDias(-1),
          fechaLimite: enDias(30),
          motivo: "Prórroga de prueba",
        }),
      ),
    ).toBe("ack");
    expect(await motivos(vencida)).not.toContain("PLAZO_VENCIDO");
    const avance = (await get("admin", `/inscripciones/${vencida}/avance`).expect(200)).body;
    expect(avance.diasRestantes).toBeGreaterThanOrEqual(29);
    expect(avance.estadoProceso).not.toBe("VENCIDO");
  });
  it("lee los parámetros de academic una vez cada 5 minutos y en la revisión diaria, no en cada evento", async () => {
    const antes = llamadasParametros;
    const otra = randomUUID();
    expect(await consume(inscribir(otra, { inscripcion: -2, inicio: -3, limite: 60 }))).toBe("ack");
    expect(await consume(actividad(randomUUID(), 1, 30))).toBe("ack");
    expect(llamadasParametros).toBe(antes); // ya se leyeron hace menos de 5 minutos
    expect(
      await consume(
        event("revision.diaria.solicitada.v1", enDias(0).slice(0, 10), 1, { fecha: enDias(0).slice(0, 10), origen: "manual" }, "notifications-service"),
      ),
    ).toBe("ack");
    expect(llamadasParametros).toBe(antes + 1);
  });

  it("Mis postulantes: solo las inscripciones del tutor vigente y sin fallar si falta un cálculo", async () => {
    const propia = randomUUID(),
      sinCalculo = randomUUID();
    expect(await consume(inscribir(propia, { inscripcion: -2, inicio: -3, limite: 60 }))).toBe("ack");
    expect(await consume(inscribir(sinCalculo, { inscripcion: -2, inicio: -3, limite: 60 }))).toBe("ack");
    await db.calculo.delete({ where: { id: sinCalculo } }); // simula un evento aún sin procesar
    const lista = (await get("tutor1", "/tutor/postulantes?size=100").expect(200)).body as {
      items: { inscripcionId: string }[];
    };
    const ids = lista.items.map((x) => x.inscripcionId);
    expect(ids).toContain(propia);
    expect(ids).not.toContain(sinCalculo);
    expect(ids).not.toContain(inscripcion); // reasignada a tutor2 en P01
    const delTutor2 = (await get("tutor2", "/tutor/postulantes?size=100").expect(200)).body as {
      items: { inscripcionId: string }[];
    };
    expect(delTutor2.items.map((x) => x.inscripcionId)).toEqual([inscripcion]);
  });
});
