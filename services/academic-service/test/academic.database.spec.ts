import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { ACCESS_TOKEN_VERIFIER, Rol } from "@sgm/auth";
import { createTestAuth } from "@sgm/auth/testing";
import { addToOutbox, createEvent, RabbitBus } from "@sgm/events";
import request from "supertest";
import { writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/prisma/prisma.service";
import { EventsService } from "../src/events/events.service";
import { IdentityProvider } from "../src/domain/identity.provider";

// Los sub de Cognito tienen forma de UUID pero no cumplen la variante RFC 4122
// (p. ej. "xxxxxxxx-xxxx-70xx-fxxx-xxxxxxxxxxxx"). Los usuarios de prueba usan ese formato.
const cognitoSub = () => {
  const u = randomUUID();
  return `${u.slice(0, 14)}7${u.slice(15, 19)}f${u.slice(20)}`;
};
const database = process.env.TEST_DATABASE_URL;
const suite = database ? describe : describe.skip;
suite("Flujo HTTP con PostgreSQL real y outbox transaccional", () => {
  let app: INestApplication, db: PrismaService;
  const ids = {
    admin: cognitoSub(),
    coordinador: cognitoSub(),
    ajeno: cognitoSub(),
    tutor: cognitoSub(),
    tutor2: cognitoSub(),
    postulante: cognitoSub(),
    otro: cognitoSub(),
  };
  const tokens: Record<string, string> = {};
  let programaId: string,
    convocatoriaId: string,
    cursoId: string,
    actividadId: string,
    postulacionId: string,
    asignacionId: string,
    inscripcionId: string;
  const call = (
    actor: string,
    method: "get" | "post" | "put" | "patch" | "delete",
    path: string,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](path)
      .auth(tokens[actor], { type: "bearer" })
      .send(body);
  beforeAll(async () => {
    const url = new URL(database!);
    if (
      !["localhost", "127.0.0.1"].includes(url.hostname) ||
      url.pathname !== "/academic_test"
    )
      throw new Error("Usa exclusivamente la base local academic_test.");
    process.env.DATABASE_URL = database;
    process.env.LOG_LEVEL = "silent";
    execFileSync(
      process.execPath,
      ["../../node_modules/prisma/build/index.js", "migrate", "deploy"],
      { env: process.env },
    );
    const auth = await createTestAuth();
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ACCESS_TOKEN_VERIFIER)
      .useValue(auth.verifier)
      .overrideProvider(IdentityProvider)
      .useValue({
        profile: async () => ({
          email: "demo@example.test",
          nombres: "Demo",
          apellidos: "Prueba",
        }),
        replaceRoles: async () => undefined,
        setEnabled: async () => undefined,
      })
      .overrideProvider(RabbitBus)
      .useValue({ close: async () => undefined, isConnected: () => true })
      .overrideProvider(EventsService)
      .useValue({
        publish: (
          tx: Parameters<typeof addToOutbox>[0],
          event: Parameters<typeof createEvent>[0],
        ) =>
          addToOutbox(
            tx,
            createEvent({ ...event, producer: "academic-service" }),
          ),
        isConnected: () => true,
      })
      .compile();
    app = module.createNestApplication({ bufferLogs: true });
    configureApp(app);
    await app.init();
    db = app.get(PrismaService);
    for (const [key, id] of Object.entries(ids)) {
      const role: Rol =
        key === "ajeno"
          ? "coordinador"
          : key === "tutor2"
            ? "tutor"
            : key === "otro"
              ? "postulante"
              : (key as Rol);
      tokens[key] = await auth.token({ sub: id, roles: [role] });
      await call(key, "get", "/me").expect(200);
    }
  }, 60000);
  afterAll(async () => {
    await app?.close();
  });

  it("publica usuario.registrado.v1 una sola vez para cada usuario, de cualquier rol", async () => {
    // Un segundo /me no debe publicar otro evento.
    await call("tutor", "get", "/me").expect(200);
    const own = (
      await db.outboxEvent.findMany({
        where: { eventType: "usuario.registrado.v1" },
      })
    )
      .map(
        (e) =>
          e.payload as {
            aggregateId: string;
            aggregateVersion: number;
            data: { usuarioId: string; email: string; roles: string[] };
          },
      )
      .filter((p) => (Object.values(ids) as string[]).includes(p.aggregateId));
    expect(own.map((p) => p.aggregateId).sort()).toEqual(
      Object.values(ids).sort(),
    );
    const tutor = own.find((p) => p.aggregateId === ids.tutor)!;
    expect(tutor.aggregateVersion).toBe(1);
    expect(tutor.data).toMatchObject({
      usuarioId: ids.tutor,
      email: "demo@example.test",
      roles: ["tutor"],
    });
  });
  it("emite el contacto completo únicamente cuando cambia el perfil", async () => {
    const id = ids.otro;
    const consent = await call("otro", "get", "/consentimiento/vigente").expect(
      200,
    );
    await call("otro", "post", "/me/consentimiento", {
      version: consent.body.version,
    }).expect(201);
    const body = {
      nombres: "Alex",
      apellidos: "Carrion",
      perfil: {
        tipoIdentificacion: "PASAPORTE",
        numeroIdentificacion:
          "AX" + randomUUID().replaceAll("-", "").slice(0, 12),
      },
    };
    const changed = await call("otro", "put", "/me/perfil", body).expect(200);
    const where = {
      eventType: "usuario.actualizado.v1",
      payload: { path: ["aggregateId"], equals: id },
    };
    const rows = await db.outboxEvent.findMany({ where });
    expect(rows).toHaveLength(1);
    const current = await db.usuario.findUniqueOrThrow({ where: { id } });
    expect(current.version).toBeGreaterThan(1);
    expect(rows[0].payload).toMatchObject({
      aggregateId: id,
      aggregateVersion: current.version,
      data: {
        usuarioId: id,
        email: changed.body.usuario.email,
        nombres: "Alex",
        apellidos: "Carrion",
        roles: ["postulante"],
      },
    });
    if (process.env.TEST_USER_UPDATE_EVENT_FILE)
      writeFileSync(
        process.env.TEST_USER_UPDATE_EVENT_FILE,
        JSON.stringify(rows[0].payload),
      );
    await call("otro", "put", "/me/perfil", body).expect(200);
    expect(await db.outboxEvent.count({ where })).toBe(1);
  });

  it("asigna el programa nuevo al coordinador que lo crea", async () => {
    const body = { nombre: "Programa " + randomUUID() };
    await call("tutor", "post", "/programas", body).expect(403);
    const created = await call("coordinador", "post", "/programas", body).expect(201);
    const id = created.body.id;
    await call("coordinador", "get", "/programas/" + id).expect(200);
    await call("ajeno", "get", "/programas/" + id).expect(403);
    const events = await db.outboxEvent.findMany({
      where: { eventType: "programa.coordinadores.actualizados.v1" },
    });
    expect(events.some((event) => {
      const payload = event.payload as { aggregateId?: string; data?: { coordinadorIds?: string[] } };
      return payload.aggregateId === id && payload.data?.coordinadorIds?.includes(ids.coordinador);
    })).toBe(true);
  });

  it("crea el catálogo, impide gestionar programas ajenos y exige ponderaciones", async () => {
    programaId = (
      await call("admin", "post", "/programas", {
        nombre: `Maestría ${randomUUID()}`,
      }).expect(201)
    ).body.id;
    await call("admin", "put", `/programas/${programaId}/coordinadores`, {
      coordinadorIds: [ids.coordinador],
    }).expect(200);
    // Un cambio inválido no publica nada; uno válido publica la lista completa con versión nueva.
    await call("admin", "put", `/programas/${programaId}/coordinadores`, {
      coordinadorIds: [ids.tutor],
    }).expect(422);
    await call("admin", "put", `/programas/${programaId}/coordinadores`, {
      coordinadorIds: [ids.coordinador],
    }).expect(200);
    const coordEvents = (
      await db.outboxEvent.findMany({
        where: { eventType: "programa.coordinadores.actualizados.v1" },
      })
    )
      .map(
        (e) =>
          e.payload as {
            aggregateId: string;
            aggregateVersion: number;
            data: { programaId: string; coordinadorIds: string[] };
          },
      )
      .filter((p) => p.aggregateId === programaId);
    expect(coordEvents.map((p) => p.aggregateVersion).sort()).toEqual([2, 3]);
    for (const p of coordEvents)
      expect(p.data).toEqual({
        programaId,
        coordinadorIds: [ids.coordinador],
      });
    await call("ajeno", "get", `/programas/${programaId}`).expect(403);
    convocatoriaId = (
      await call(
        "coordinador",
        "post",
        `/programas/${programaId}/convocatorias`,
        {
          nombre: "Demo",
          fechaInicio: "2020-01-01T00:00:00Z",
          fechaCierre: "2099-01-01T00:00:00Z",
          cupos: 1,
        },
      ).expect(201)
    ).body.id;
    cursoId = (
      await call(
        "coordinador",
        "post",
        `/convocatorias/${convocatoriaId}/cursos`,
        {
          nombre: "Preparación",
          fechaInicio: "2020-01-01T00:00:00Z",
          fechaLimite: "2099-02-01T00:00:00Z",
        },
      ).expect(201)
    ).body.id;
    expect(
      (
        await call("coordinador", "patch", `/cursos/${cursoId}`, {
          estado: "PUBLICADO",
        }).expect(422)
      ).body.code,
    ).toBe("PONDERACIONES_INVALIDAS");
    await call("coordinador", "post", `/cursos/${cursoId}/actividades`, {
      tipo: "PROYECTO",
      nombre: "Fuera de plazo",
      ponderacion: 100,
      fechaLimite: "2099-03-01T00:00:00Z",
    }).expect(422);
    actividadId = (
      await call("coordinador", "post", `/cursos/${cursoId}/actividades`, {
        tipo: "PROYECTO",
        nombre: "Proyecto",
        ponderacion: 100,
        fechaLimite: "2099-01-01T00:00:00Z",
      }).expect(201)
    ).body.id;
    await call("coordinador", "patch", `/cursos/${cursoId}`, {
      estado: "PUBLICADO",
    }).expect(200);
    await call(
      "coordinador",
      "post",
      `/convocatorias/${convocatoriaId}/publicacion`,
    ).expect(200);
  });
  it("postula, asigna e impide inscripción sin perfil o consentimiento", async () => {
    postulacionId = (
      await call("postulante", "post", "/me/postulaciones", {
        programaId,
      }).expect(201)
    ).body.id;
    expect(
      (
        await call("postulante", "post", "/me/postulaciones", {
          programaId,
        }).expect(409)
      ).body.code,
    ).toBe("POSTULACION_DUPLICADA");
    asignacionId = (
      await call(
        "coordinador",
        "put",
        `/postulaciones/${postulacionId}/asignacion`,
        { cursoId, tutorId: ids.tutor },
      ).expect(200)
    ).body.id;
    await call("otro", "post", "/me/inscripciones", { asignacionId }).expect(
      403,
    );
    expect(
      (
        await call("postulante", "post", "/me/inscripciones", {
          asignacionId,
        }).expect(409)
      ).body.code,
    ).toBe("PERFIL_INCOMPLETO");
    const version = (
      await call("postulante", "get", "/consentimiento/vigente").expect(200)
    ).body.version;
    await call("postulante", "post", "/me/consentimiento", {
      version: "vieja",
    }).expect(409);
    await call("postulante", "post", "/me/consentimiento", { version }).expect(
      201,
    );
    await call("postulante", "put", "/me/perfil", {
      nombres: "Ana",
      apellidos: "Demo",
      perfil: {
        tipoIdentificacion: "PASAPORTE",
        numeroIdentificacion: randomUUID().replace(/-/g, "").slice(0, 16),
      },
    }).expect(200);
    await call("postulante", "post", "/me/consentimiento/revocacion").expect(
      200,
    );
    expect(
      (
        await call("postulante", "post", "/me/inscripciones", {
          asignacionId,
        }).expect(409)
      ).body.code,
    ).toBe("CONSENTIMIENTO_REQUERIDO");
    await call("postulante", "post", "/me/consentimiento", { version }).expect(
      201,
    );
    const attempts = await Promise.all([
      call("postulante", "post", "/me/inscripciones", { asignacionId }),
      call("postulante", "post", "/me/inscripciones", { asignacionId }),
    ]);
    expect(attempts.map((r) => r.status).sort()).toEqual([201, 409]);
    inscripcionId = attempts.find((r) => r.status === 201)!.body.id;
    expect(await db.inscripcion.count({ where: { asignacionId } })).toBe(1);
    const events = await db.outboxEvent.findMany({
      where: {
        eventType: { in: ["inscripcion.creada.v1", "tutor.asignado.v1"] },
      },
    });
    const own = events.filter(
      (e) =>
        (e.payload as { aggregateId?: string }).aggregateId === inscripcionId,
    );
    expect(own).toHaveLength(2);
    expect(
      own
        .map(
          (e) => (e.payload as { aggregateVersion?: number }).aggregateVersion,
        )
        .sort(),
    ).toEqual([1, 2]);
  });
  it("bloquea ponderaciones y requisitos, conserva datos y no publica al fallar", async () => {
    const before = await db.outboxEvent.count();
    for (const res of [
      await call("coordinador", "put", `/cursos/${cursoId}/ponderaciones`, {
        items: [{ actividadId, ponderacion: 100 }],
      }),
      await call("coordinador", "patch", `/convocatorias/${convocatoriaId}`, {
        avanceMinimo: 80,
      }),
      await call("coordinador", "patch", `/cursos/${cursoId}`, {
        fechaLimite: "2099-04-01T00:00:00Z",
      }),
    ]) {
      expect(res.status).toBe(409);
      expect(res.body.code).toBe("CONVOCATORIA_BLOQUEADA");
    }
    expect(await db.outboxEvent.count()).toBe(before);
    await call(
      "coordinador",
      "delete",
      `/postulaciones/${postulacionId}/asignacion`,
    ).expect(409);
  });
  it("limita visibilidad y revoca acceso del tutor anterior", async () => {
    const ficha = await call(
      "tutor",
      "get",
      `/inscripciones/${inscripcionId}`,
    ).expect(200);
    expect(ficha.body.postulante).toMatchObject({
      nombres: "Ana",
      apellidos: "Demo",
    });
    expect(ficha.body.postulante).not.toHaveProperty("numeroIdentificacion");
    expect(ficha.body.postulante).not.toHaveProperty("fechaNacimiento");
    await call("tutor2", "get", `/inscripciones/${inscripcionId}`).expect(403);
    await call("coordinador", "put", `/inscripciones/${inscripcionId}/tutor`, {
      tutorId: ids.tutor2,
      motivo: "Reasignación demo",
    }).expect(200);
    await call("tutor", "get", `/inscripciones/${inscripcionId}`).expect(403);
    await call("tutor2", "get", `/inscripciones/${inscripcionId}`).expect(200);
    const list = (
      await call(
        "ajeno",
        "get",
        `/inscripciones?programaId=${programaId}`,
      ).expect(200)
    ).body;
    expect(list.items).toHaveLength(0);
  });
  it("revierte datos si falla la escritura del outbox", async () => {
    const before = await db.curso.count({ where: { convocatoriaId } });
    const failure = jest.spyOn(app.get(EventsService), "publish").mockRejectedValueOnce(new Error("Fallo simulado del outbox"));
    try {
      await call("coordinador", "post", `/convocatorias/${convocatoriaId}/cursos`, {
        nombre: "No debe persistir", fechaInicio: "2020-01-01T00:00:00Z", fechaLimite: "2099-02-01T00:00:00Z",
      }).expect(500);
      expect(await db.curso.count({ where: { convocatoriaId } })).toBe(before);
    } finally { failure.mockRestore(); }
  });
  it("actualiza parámetros atómicamente y solo permite al administrador", async () => {
    const clave = `PRUEBA_${randomUUID()}`;
    await db.parametro.create({ data: { clave, valor: "70", tipoDato: "INT" } });
    await call("coordinador", "put", "/parametros", { items: [{ clave, valor: "80" }] }).expect(403);
    await call("admin", "put", "/parametros", { items: [{ clave, valor: "80" }, { clave: "NO_EXISTE", valor: "1" }] }).expect(422);
    expect((await db.parametro.findUniqueOrThrow({ where: { clave } })).valor).toBe("70");
    await call("admin", "put", "/parametros", { items: [{ clave, valor: "80" }] }).expect(200);
  });
  it("prorroga, cancela y deja sin tutor vigente a la inscripción cancelada", async () => {
    await call(
      "coordinador",
      "post",
      `/inscripciones/${inscripcionId}/prorrogas`,
      { fechaLimiteNueva: "2099-01-01T00:00:00Z", motivo: "Inválida" },
    ).expect(422);
    await call(
      "coordinador",
      "post",
      `/inscripciones/${inscripcionId}/prorrogas`,
      { fechaLimiteNueva: "2099-03-01T00:00:00Z", motivo: "Extensión demo" },
    ).expect(201);
    await call(
      "coordinador",
      "post",
      `/inscripciones/${inscripcionId}/cancelacion`,
      { motivo: "Fin de prueba" },
    ).expect(200);
    process.env.INTERNAL_TOKEN = "database-test-internal";
    const r = await request(app.getHttpServer())
      .get(`/internal/v1/inscripciones/${inscripcionId}/tutor`)
      .set("X-Internal-Token", "database-test-internal")
      .expect(200);
    expect(r.body.tutorId).toBeNull();
  });
  it("impide que el admin se degrade o desactive y mantiene Cognito y la base iguales", async () => {
    const identity = app.get(IdentityProvider);
    await call("admin", "put", `/usuarios/${ids.admin}/roles`, {
      roles: ["coordinador"],
    }).expect(409);
    await call("admin", "patch", `/usuarios/${ids.admin}`, {
      activo: false,
    }).expect(403);
    const admin = await db.usuario.findUniqueOrThrow({ where: { id: ids.admin } });
    expect(admin.roles).toContain("admin");
    expect(admin.activo).toBe(true);

    const before = await db.usuario.findUniqueOrThrow({ where: { id: ids.otro } });
    const rolesFail = jest
      .spyOn(identity, "replaceRoles")
      .mockRejectedValueOnce(new Error("Fallo simulado de Cognito"));
    const enabledFail = jest
      .spyOn(identity, "setEnabled")
      .mockRejectedValueOnce(new Error("Fallo simulado de Cognito"));
    try {
      await call("admin", "put", `/usuarios/${ids.otro}/roles`, {
        roles: ["postulante", "tutor"],
      }).expect(500);
      await call("admin", "patch", `/usuarios/${ids.otro}`, {
        activo: false,
      }).expect(500);
      const after = await db.usuario.findUniqueOrThrow({ where: { id: ids.otro } });
      expect(after.roles).toEqual(before.roles);
      expect(after.activo).toBe(before.activo);
      expect(after.version).toBe(before.version);
    } finally {
      rolesFail.mockRestore();
      enabledFail.mockRestore();
    }

    const ok = await call("admin", "put", `/usuarios/${ids.otro}/roles`, {
      roles: ["postulante", "tutor"],
    }).expect(200);
    expect(ok.body.roles).toEqual(["postulante", "tutor"]);
  });
});
