import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { ACCESS_TOKEN_VERIFIER, Rol } from "@sgm/auth";
import { createTestAuth } from "@sgm/auth/testing";
import { createEvent, processWithInbox, RabbitBus } from "@sgm/events";
import {
  S3Client,
  CreateBucketCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/prisma/prisma.service";
import { Projections } from "../src/domain/projections";
import { EventsService } from "../src/events/events.service";
import { Server } from "node:http";
import { createServer } from "node:http";

const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)(
  "Evidencias HTTP con PostgreSQL y MinIO",
  () => {
    let app: INestApplication, db: PrismaService, server: Server, s3: S3Client;
    let academicDown = false,
      evidenceId: string;
    const bucket = "evidence-" + randomUUID();
    const id = randomUUID(),
      activity = randomUUID(),
      course = randomUUID(),
      program = randomUUID(),
      otherProgram = randomUUID();
    const users = {
      owner: randomUUID(),
      other: randomUUID(),
      tutor: randomUUID(),
      outsider: randomUUID(),
      coordinator: randomUUID(),
      ownCoordinator: randomUUID(),
    };
    const tokens: Record<string, string> = {};
    const endpoint =
      "/inscripciones/" + id + "/actividades/" + activity + "/evidencias";
    const upload = (user = "owner") =>
      request(app.getHttpServer())
        .post(endpoint)
        .set("Authorization", "Bearer " + tokens[user])
        .attach("archivo", Buffer.from("%PDF-1.7\n"), "renombrado.png");
    const event = (
      eventType: string,
      aggregateId: string,
      aggregateVersion: number,
      data: object,
    ) =>
      createEvent({
        eventType,
        aggregateId,
        aggregateVersion,
        data,
        producer: "academic-service",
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
    beforeAll(async () => {
      const target = new URL(url!);
      if (
        !["localhost", "127.0.0.1"].includes(target.hostname) ||
        target.pathname !== "/evidence_test"
      )
        throw Error("Usa la base local evidence_test.");
      Object.assign(process.env, {
        DATABASE_URL: url,
        LOG_LEVEL: "silent",
        INTERNAL_TOKEN: "evidence-test-only",
        S3_ENDPOINT: "http://127.0.0.1:59000",
        S3_PUBLIC_ENDPOINT: "http://127.0.0.1:59000",
        S3_BUCKET: bucket,
        S3_ACCESS_KEY: "evidence_test",
        S3_SECRET_KEY: "evidence_test_only",
        STORAGE_PROVIDER: "minio",
      });
      execFileSync(
        process.execPath,
        ["../../node_modules/prisma/build/index.js", "migrate", "deploy"],
        { env: process.env },
      );
      s3 = new S3Client({
        region: "us-east-1",
        endpoint: process.env.S3_ENDPOINT,
        forcePathStyle: true,
        credentials: {
          accessKeyId: "evidence_test",
          secretAccessKey: "evidence_test_only",
        },
      });
      await s3.send(new CreateBucketCommand({ Bucket: bucket }));
      server = createServer((req, res) => {
        if (
          academicDown ||
          req.headers["x-internal-token"] !== "evidence-test-only" ||
          req.headers.authorization !== undefined
        ) {
          res.writeHead(503).end();
          return;
        }
        res.setHeader("content-type", "application/json");
        res.end(
          JSON.stringify({
            inscripcionId: id,
            postulanteId: users.owner,
            tutorId: users.tutor,
            estadoInscripcion: "ACTIVA",
          }),
        );
      });
      await new Promise<void>((resolve) =>
        server.listen(0, "127.0.0.1", resolve),
      );
      process.env.ACADEMIC_URL =
        "http://127.0.0.1:" + (server.address() as { port: number }).port;
      const auth = await createTestAuth();
      for (const [key, sub] of Object.entries(users)) {
        const role: Rol =
          key === "tutor" || key === "outsider"
            ? "tutor"
            : key === "coordinator" || key === "ownCoordinator"
              ? "coordinador"
              : "postulante";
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
      const tutor = event("tutor.asignado.v1", id, 2, {
        inscripcionId: id,
        postulanteId: users.owner,
        tutorId: users.tutor,
      });
      expect(await consume(tutor)).toBe("ack");
      expect(await consume(tutor)).toBe("duplicate");
      expect(
        await consume(
          event("inscripcion.creada.v1", id, 1, {
            inscripcionId: id,
            postulanteId: users.owner,
            programaId: program,
            cursoId: course,
            tutorId: users.outsider,
          }),
        ),
      ).toBe("ack");
      expect(
        await db.inscripcionProyectada.findUnique({ where: { id } }),
      ).toMatchObject({
        version: 2,
        tutorId: users.tutor,
        programaId: program,
        estado: "ACTIVA",
      });
      for (const [v, nombre] of [
        [2, "Proyecto actual"],
        [1, "Viejo"],
      ] as const)
        expect(
          await consume(
            event("actividad.actualizada.v1", activity, v, {
              actividadId: activity,
              cursoId: course,
              nombre,
              tipo: "PROYECTO",
              eliminada: false,
            }),
          ),
        ).toBe("ack");
      expect(
        await db.actividadProyectada.findUnique({ where: { id: activity } }),
      ).toMatchObject({ nombre: "Proyecto actual", version: 2 });
      expect(
        await consume(
          event("programa.coordinadores.actualizados.v1", otherProgram, 1, {
            programaId: otherProgram,
            coordinadorIds: [users.coordinator],
          }),
        ),
      ).toBe("ack");
      expect(
        await consume(
          event("programa.coordinadores.actualizados.v1", program, 1, {
            programaId: program,
            coordinadorIds: [users.ownCoordinator],
          }),
        ),
      ).toBe("ack");
    }, 30000);
    afterAll(async () => {
      await app?.close();
      server?.closeAllConnections();
      server?.close();
      s3?.destroy();
    });
    it("persiste el archivo en MinIO y entrega URL firmada", async () => {
      evidenceId = (await upload().expect(201)).body.id;
      const result = await request(app.getHttpServer())
        .get("/evidencias/" + evidenceId + "/descarga")
        .set("Authorization", "Bearer " + tokens.owner)
        .expect(200);
      expect(new URL(result.body.url).searchParams.get("X-Amz-Expires")).toBe(
        "300",
      );
      expect((await fetch(result.body.url)).status).toBe(200);
      await upload("other").expect(403);
      await request(app.getHttpServer())
        .get("/evidencias/" + evidenceId)
        .set("Authorization", "Bearer " + tokens.coordinator)
        .expect(403);
    });
    it("valida tutor vigente, falla cerrado y exige observación", async () => {
      const route = "/evidencias/" + evidenceId;
      const post = (suffix: string, tutor: string, body?: object) =>
        request(app.getHttpServer())
          .post(route + suffix)
          .set("Authorization", "Bearer " + tokens[tutor])
          .send(body ?? {});
      await post("/aprobacion", "outsider").expect(403);
      academicDown = true;
      try {
        expect((await post("/aprobacion", "tutor").expect(403)).body.code).toBe(
          "ASIGNACION_NO_VERIFICABLE",
        );
      } finally {
        academicDown = false;
      }
      expect((await post("/rechazo", "tutor").expect(422)).body.code).toBe(
        "OBSERVACION_REQUERIDA",
      );
      await post("/rechazo", "tutor", {
        observacion: "Rehacer el proyecto",
      }).expect(200);
      expect((await upload().expect(201)).body).toMatchObject({
        version: 2,
        estado: "EN_REVISION",
      });
    });
    it("el coordinador revisa solo evidencias de sus programas", async () => {
      const api = request(app.getHttpServer());
      const as = (user: string) => "Bearer " + tokens[user];
      const inbox = async (user: string) =>
        (
          await api
            .get("/tutor/evidencias-por-revisar")
            .set("Authorization", as(user))
            .expect(200)
        ).body.items;
      const pending = await inbox("ownCoordinator");
      expect(pending).toEqual([
        expect.objectContaining({ inscripcionId: id, version: 2 }),
      ]);
      expect(await inbox("coordinator")).toEqual([]);
      const route = "/evidencias/" + pending[0].evidenciaId + "/aprobacion";
      await api.post(route).set("Authorization", as("coordinator")).expect(403);
      await api.post(route).set("Authorization", as("owner")).expect(403);
      expect(
        (
          await api
            .post(route)
            .set("Authorization", as("ownCoordinator"))
            .send({ observacion: "Cumple" })
            .expect(200)
        ).body,
      ).toMatchObject({ estado: "APROBADA", revisadoPor: users.ownCoordinator });
      expect(await inbox("tutor")).toEqual([]);
    });
    it("permite leer evidencias propias tras cancelar la inscripción", async () => {
      expect(
        await consume(
          event("inscripcion.cancelada.v1", id, 3, {
            inscripcionId: id,
            postulanteId: users.owner,
            motivo: "Fin de prueba",
          }),
        ),
      ).toBe("ack");
      const api = request(app.getHttpServer());
      const auth = "Bearer " + tokens.owner;
      const list = await api
        .get("/inscripciones/" + id + "/evidencias")
        .set("Authorization", auth)
        .expect(200);
      expect(list.body.items).toEqual([
        expect.objectContaining({ version: 2 }),
      ]);
      await api
        .get("/evidencias/" + evidenceId)
        .set("Authorization", auth)
        .expect(200);
      const download = await api
        .get("/evidencias/" + evidenceId + "/descarga")
        .set("Authorization", auth)
        .expect(200);
      expect((await fetch(download.body.url)).status).toBe(200);
      expect((await upload().expect(409)).body.code).toBe(
        "INSCRIPCION_INACTIVA",
      );
    });
    it("revierte el guardado y elimina el archivo al fallar el outbox", async () => {
      const keys = async () =>
        (await s3.send(new ListObjectsV2Command({ Bucket: bucket }))).KeyCount;
      const before = await keys();
      const spy = jest
        .spyOn(app.get(EventsService), "publish")
        .mockRejectedValueOnce(Error("outbox no disponible"));
      try {
        await request(app.getHttpServer())
          .post("/documentos")
          .set("Authorization", "Bearer " + tokens.owner)
          .field("tipo", "HOJA_VIDA")
          .attach("archivo", Buffer.from("%PDF-1.7\n"), "vida.pdf")
          .expect(500);
        expect(
          await db.documentoPersonal.count({
            where: { postulanteId: users.owner },
          }),
        ).toBe(0);
        expect(await keys()).toBe(before);
      } finally {
        spy.mockRestore();
      }
    });
  },
);
