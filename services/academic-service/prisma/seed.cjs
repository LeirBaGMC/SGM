/* Semilla idempotente: no crea usuarios ni modifica Cognito. */
const { PrismaClient } = require("../generated/client");
const { addToOutbox, createEvent } = require("@sgm/events");
const { randomUUID } = require("node:crypto");
const db = new PrismaClient();
const ids = {
  programa: "c7a7820a-c819-4a80-90ab-000000000001",
  convocatoria: "c7a7820a-c819-4a80-90ab-000000000002",
  curso: "c7a7820a-c819-4a80-90ab-000000000003",
  actividad: "c7a7820a-c819-4a80-90ab-000000000004",
};
async function main() {
  await db.$transaction(async (tx) => {
    const defaults = [
      ["AVANCE_MINIMO_APROBACION", "70", "DECIMAL"],
      ["BRECHA_RIESGO_ALTO", "20", "DECIMAL"],
      ["DIAS_INACTIVIDAD_RIESGO_ALTO", "7", "INT"],
      ["SEGUIMIENTOS_SIN_RESPUESTA_RIESGO_ALTO", "2", "INT"],
      ["HORAS_SEGUIMIENTO_SIN_RESPUESTA", "72", "INT"],
      ["DIAS_ALERTA", "15,10,5,3,1", "LISTA_INT"],
      ["LIMITE_DOCUMENTO_MB", "10", "INT"],
      ["LIMITE_PROYECTO_MB", "25", "INT"],
    ];
    for (const [clave, valor, tipoDato] of defaults)
      await tx.parametro.upsert({
        where: { clave },
        create: { clave, valor, tipoDato },
        update: {},
      });
    if (await tx.programa.findUnique({ where: { id: ids.programa } })) return;
    await tx.programa.create({
      data: {
        id: ids.programa,
        nombre: "Maestría de demostración",
        descripcion: "Datos de demostración para la exposición.",
      },
    });
    const c = await tx.convocatoria.create({
      data: {
        id: ids.convocatoria,
        programaId: ids.programa,
        nombre: "Convocatoria demo 2026",
        fechaInicio: new Date("2026-12-01T00:00:00Z"),
        fechaCierre: new Date("2026-12-31T23:59:59Z"),
        cupos: 20,
        estado: "PUBLICADA",
      },
    });
    const course = await tx.curso.create({
      data: {
        id: ids.curso,
        convocatoriaId: c.id,
        nombre: "Curso preparatorio demo",
        fechaInicio: new Date("2026-12-01T00:00:00Z"),
        fechaLimite: new Date("2027-01-31T23:59:59Z"),
        estado: "PUBLICADO",
      },
    });
    const a = await tx.actividad.create({
      data: {
        id: ids.actividad,
        cursoId: course.id,
        nombre: "Proyecto preparatorio",
        tipo: "PROYECTO",
        ponderacion: 100,
        fechaLimite: course.fechaLimite,
      },
    });
    const publish = (eventType, aggregateId, data) =>
      addToOutbox(
        tx,
        createEvent({
          eventType,
          aggregateId,
          aggregateVersion: 1,
          producer: "academic-service",
          actorId: "system",
          actorRoles: [],
          correlationId: randomUUID(),
          data,
        }),
      );
    await publish("curso.actualizado.v1", course.id, {
      cursoId: course.id,
      convocatoriaId: c.id,
      programaId: ids.programa,
      nombre: course.nombre,
      descripcion: "",
      fechaInicio: course.fechaInicio.toISOString(),
      fechaLimite: course.fechaLimite.toISOString(),
      activo: true,
    });
    await publish("actividad.actualizada.v1", a.id, {
      actividadId: a.id,
      cursoId: course.id,
      nombre: a.nombre,
      tipo: a.tipo,
      obligatoria: true,
      ponderacion: 100,
      fechaLimite: a.fechaLimite.toISOString(),
      eliminada: false,
    });
    await publish("convocatoria.publicada.v1", c.id, {
      convocatoriaId: c.id,
      programaId: ids.programa,
      programaNombre: "Maestría de demostración",
      nombre: c.nombre,
      fechaInicio: c.fechaInicio.toISOString(),
      fechaCierre: c.fechaCierre.toISOString(),
      cupos: c.cupos,
      avanceMinimo: c.avanceMinimo,
      requisitos:
        "Avance mínimo 70% y todas las actividades obligatorias aprobadas.",
    });
  });
  console.log(
    "Semilla académica disponible. Asigna coordinadores desde la API con una cuenta admin real.",
  );
}
main()
  .catch(() => {
    console.error("No se pudo aplicar la semilla académica.");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
