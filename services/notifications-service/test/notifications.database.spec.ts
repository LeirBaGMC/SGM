import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { createTestAuth, TestAuth } from "@sgm/auth/testing";
import { ACCESS_TOKEN_VERIFIER, Rol } from "@sgm/auth";
import { createEvent, processWithInbox, RabbitBus } from "@sgm/events";
import request from "supertest";
import { randomUUID, randomInt } from "node:crypto";
import { execFileSync } from "node:child_process";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { Notifications, project, queue } from "../src/domain/notifications";
import { Workers, MailProvider } from "../src/domain/workers";
import { PrismaService } from "../src/prisma/prisma.service";
const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)(
  "Notificaciones con PostgreSQL y Mailpit",
  () => {
    let app: INestApplication,
      db: PrismaService,
      auth: TestAuth,
      workers: Workers;
    const person = randomUUID(),
      tutor = randomUUID(),
      coordinator = randomUUID(),
      enrollment = randomUUID(),
      program = randomUUID(),
      course = randomUUID(),
      activity = randomUUID();
    const email = person + "@example.test";
    const event = createEvent({
      eventType: "postulante.registrado.v1",
      aggregateId: person,
      aggregateVersion: 1,
      producer: "academic-service",
      data: {
        postulanteId: person,
        email,
        nombres: "Persona",
        apellidos: "Demo",
        perfilCompleto: false,
      },
    });
    const year = randomInt(2100, 9000);
    const dates = {
      first: year + "-01-01",
      deadline: year + "-01-13T13:00:00Z",
      extension: year + "-01-14T13:00:00Z",
    };
    async function authorize(sub: string, role: Rol) {
      return "Bearer " + (await auth.token({ sub, roles: [role] }));
    }
    beforeAll(async () => {
      const target = new URL(url!);
      if (
        !["localhost", "127.0.0.1"].includes(target.hostname) ||
        target.pathname !== "/notifications_test"
      )
        throw Error("Usa notifications_test local");
      Object.assign(process.env, {
        DATABASE_URL: url,
        LOG_LEVEL: "silent",
        NOTIFICATIONS_WORKERS_DISABLED: "true",
        INTERNAL_TOKEN: "notifications-test-only",
        SMTP_HOST: "127.0.0.1",
        SMTP_PORT: "51025",
        MAIL_PROVIDER: "smtp",
      });
      execFileSync(
        process.execPath,
        ["../../node_modules/prisma/build/index.js", "migrate", "deploy"],
        { env: process.env },
      );
      auth = await createTestAuth();
      const mod = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(ACCESS_TOKEN_VERIFIER)
        .useValue(auth.verifier)
        .overrideProvider(RabbitBus)
        .useValue({
          close: async () => undefined,
          subscribe: async () => undefined,
          isConnected: () => true,
          publish: async () => {
            throw Error("Relay apagado en prueba");
          },
        })
        .compile();
      app = mod.createNestApplication({ bufferLogs: true });
      configureApp(app);
      await app.init();
      db = app.get(PrismaService);
      workers = app.get(Workers);
    }, 30000);
    afterAll(async () => {
      await app?.close();
    });
    it("deduplica eventos y entrega un solo correo a Mailpit", async () => {
      const consume = () =>
        processWithInbox(
          JSON.stringify(event),
          db,
          (e, tx) => app.get(Notifications).consume(e, tx),
          { maxAttempts: 1 },
        );
      expect(await consume()).toBe("ack");
      expect(await consume()).toBe("duplicate");
      await workers.deliver();
      await workers.deliver();
      const jobs = await db.correo.findMany({
        where: { notificacion: { origen: event.eventId } },
      });
      expect(jobs).toHaveLength(1);
      expect(jobs[0]).toMatchObject({ estado: "SENT", intentos: 1 });
      expect(jobs[0].idMensajeProveedor).toBeTruthy();
      const result = await fetch(
        "http://127.0.0.1:58025/api/v1/search?query=" +
          encodeURIComponent("to:" + email),
      );
      expect(await result.json()).toMatchObject({ messages_count: 1 });
    });
    it("conserva el contacto actualizado ante un registro tardío y un duplicado", async () => {
      const id = randomUUID();
      const make = (type: string, version: number, nombres: string) =>
        createEvent({
          eventType: type,
          aggregateId: id,
          aggregateVersion: version,
          producer: "academic-service",
          data: {
            usuarioId: id,
            nombres,
            apellidos: "Carrion",
            email: "alex@example.test",
            roles: ["postulante"],
          },
        });
      const apply = (e: ReturnType<typeof make>) =>
        processWithInbox(
          JSON.stringify(e),
          db,
          (incoming, tx) => app.get(Notifications).consume(incoming, tx),
          { maxAttempts: 1 },
        );
      const update = make("usuario.actualizado.v1", 2, "Alex");
      expect(await apply(update)).toBe("ack");
      expect(await apply(update)).toBe("duplicate");
      expect(await apply(make("usuario.registrado.v1", 1, ""))).toBe("ack");
      expect(
        await db.proyeccion.findUnique({
          where: { tipo_id: { tipo: "usuario", id } },
        }),
      ).toMatchObject({
        version: 2,
        datos: { nombres: "Alex", apellidos: "Carrion" },
      });
      expect(
        await db.notificacion.count({ where: { destinatarioId: id } }),
      ).toBe(0);
    });

    it("persiste FAILED y publica el resultado al agotar intentos", async () => {
      const n = await queue(db, {
        origen: randomUUID(),
        destinatarioId: person,
        postulanteId: person,
        titulo: "Fallo",
        mensaje: "Prueba",
        tipo: "INSCRIPCION",
      });
      const spy = jest
        .spyOn(app.get(MailProvider), "send")
        .mockRejectedValue(Object.assign(Error("Email address is not verified: private@example.test"), {
          name: "MessageRejected",
        }));
      try {
        for (const delta of [1000, 20000, 40000])
          await workers.deliver(new Date(Date.now() + delta));
        expect(spy).toHaveBeenCalledTimes(3);
        expect(
          await db.correo.findUnique({ where: { id: n.id } }),
        ).toMatchObject({ estado: "FAILED", intentos: 3 });
        expect(
          await db.outboxEvent.findMany({
            where: {
              eventType: "correo.fallido.v1",
              payload: { path: ["aggregateId"], equals: n.id },
            },
            select: { payload: true },
          }),
        ).toMatchObject([{
          payload: { data: { error: "MessageRejected: SES rechazó el envío porque hay una identidad sin verificar" } },
        }]);
      } finally {
        spy.mockRestore();
      }
    });
    it("protege el historial por tutor y programa y rechaza el token interno inválido", async () => {
      await db.$transaction(async (tx) => {
        await project(tx, "inscripcion", enrollment, 1, {
          inscripcionId: enrollment,
          postulanteId: person,
          tutorId: tutor,
          programaId: program,
          cursoId: course,
          fechaLimite: dates.deadline,
        });
        await project(tx, "programa", program, 1, {
          coordinadorIds: [coordinator],
        });
        await project(tx, "actividad", activity, 1, {
          cursoId: course,
          nombre: "Proyecto",
          eliminada: false,
        });
      });
      const api = request(app.getHttpServer()),
        path = "/postulantes/" + person + "/correos";
      await api
        .get(path)
        .set("Authorization", await authorize(tutor, "tutor"))
        .expect(200);
      await api
        .get(path)
        .set("Authorization", await authorize(coordinator, "coordinador"))
        .expect(200);
      await api
        .get(path)
        .set("Authorization", await authorize(randomUUID(), "tutor"))
        .expect(403);
      await api
        .get(path)
        .set("Authorization", await authorize(randomUUID(), "coordinador"))
        .expect(403);
      await api
        .post("/internal/v1/revision-diaria")
        .set("X-Internal-Token", "incorrecto")
        .expect(401);
    });
    it("agrupa los avisos, deduplica el día y admite nuevos avisos por prórroga", async () => {
      const api = request(app.getHttpServer());
      const review = (fecha: string) =>
        api
          .post("/internal/v1/revision-diaria")
          .set("X-Internal-Token", "notifications-test-only")
          .send({ fecha });
      const first = await review(dates.first).expect(202);
      const duplicate = await review(dates.first).expect(202);
      expect(duplicate.body).toEqual({
        solicitudId: first.body.solicitudId,
        estado: "YA_EJECUTADA",
      });
      const where = {
        inscripcionId: enrollment,
        tipo: "RECORDATORIO_VENCIMIENTO",
      };
      expect(await db.notificacion.count({ where })).toBe(1);
      expect(await db.notificacion.findFirst({ where })).toMatchObject({
        mensaje: "Te quedan 12 días. Actividades pendientes: Proyecto.",
      });
      await project(db, "plazo", enrollment, 2, {
        fechaLimite: dates.extension,
      });
      await review(year + "-01-02").expect(202);
      expect(await db.notificacion.count({ where })).toBe(2);
      await review(year + "-01-14").expect(202);
      expect(await db.notificacion.count({ where })).toBe(2);
    });
    it("avisa según la fecha límite de cada actividad, no la del curso", async () => {
      const own = randomUUID(),
        ownCourse = randomUUID(),
        early = randomUUID(),
        late = randomUUID(),
        y = year + 1;
      await db.$transaction(async (tx) => {
        await project(tx, "inscripcion", own, 1, {
          inscripcionId: own,
          postulanteId: person,
          tutorId: tutor,
          programaId: program,
          cursoId: ownCourse,
          fechaLimite: y + "-03-31T13:00:00Z",
        });
        await project(tx, "actividad", early, 1, {
          cursoId: ownCourse,
          nombre: "Certificado",
          fechaLimite: y + "-03-11T13:00:00Z",
          eliminada: false,
        });
        await project(tx, "actividad", late, 1, {
          cursoId: ownCourse,
          nombre: "Proyecto final",
          fechaLimite: y + "-03-31T13:00:00Z",
          eliminada: false,
        });
      });
      const review = (fecha: string) =>
        request(app.getHttpServer())
          .post("/internal/v1/revision-diaria")
          .set("X-Internal-Token", "notifications-test-only")
          .send({ fecha })
          .expect(202);
      const where = { inscripcionId: own, tipo: "RECORDATORIO_VENCIMIENTO" };
      await review(y + "-03-01");
      expect(await db.notificacion.findMany({ where })).toEqual([
        expect.objectContaining({
          mensaje: "Te quedan 10 días. Actividades pendientes: Certificado.",
        }),
      ]);
      await review(y + "-03-16");
      expect(
        (
          await db.notificacion.findMany({ where, orderBy: { creadaEn: "asc" } })
        ).map((n) => n.mensaje),
      ).toEqual([
        "Te quedan 10 días. Actividades pendientes: Certificado.",
        "Te quedan 15 días. Actividades pendientes: Proyecto final.",
      ]);
    });
    it("avisa al postulante cuando recibe una evidencia", async () => {
      const own = randomUUID();
      const received = createEvent({
        eventType: "evidencia.cargada.v1",
        aggregateId: randomUUID(),
        aggregateVersion: 1,
        producer: "evidence-service",
        data: {
          evidenciaId: randomUUID(),
          inscripcionId: own,
          postulanteId: person,
          actividadId: randomUUID(),
          version: 1,
          nombreArchivo: "certificado.pdf",
          fechaCarga: new Date().toISOString(),
        },
      });
      expect(
        await processWithInbox(
          JSON.stringify(received),
          db,
          (e, tx) => app.get(Notifications).consume(e, tx),
          { maxAttempts: 1 },
        ),
      ).toBe("ack");
      expect(
        await db.notificacion.findFirst({ where: { origen: received.eventId } }),
      ).toMatchObject({
        destinatarioId: person,
        tipo: "CARGA_DOCUMENTACION",
        titulo: "Evidencia recibida",
      });
    });
  },
);
