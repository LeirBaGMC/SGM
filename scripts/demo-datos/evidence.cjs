/* Fase 2 (evidence-service): entregas de los postulantes y revisión del tutor, con sus fechas. */
async function main() {
  const db = prismaDemo();
  const { EvidenceService } = require("./dist/src/domain/evidence.service");
  const { EventsService } = require("./dist/src/events/events.service");
  const { storage } = require("./dist/src/domain/storage");
  const events = new EventsService(db, { close: async () => {} });
  // La asignación del tutor ya la garantiza la fase académica.
  const academic = { confirm: async () => true };
  const svc = new EvidenceService(db, events, storage(), academic);

  const subs = POSTULANTES.map((p) => p.sub);
  const inscripciones = await esperar("las inscripciones de la demo en evidence-service", async () => {
    const r = await db.inscripcionProyectada.findMany({ where: { postulanteId: { in: subs }, estado: "ACTIVA" } });
    return r.length === subs.length && r.every((i) => i.tutorId) ? r : null;
  });
  const cursoId = inscripciones[0].cursoId;
  const actividades = await esperar("las actividades del curso de la demo", async () => {
    const r = await db.actividadProyectada.findMany({ where: { cursoId, eliminada: false } });
    return r.length === ESCENARIO.actividades.length ? r : null;
  });
  const actividad = (k) => actividades.find((a) => a.nombre === ESCENARIO.actividades[k - 1].nombre);

  if (await db.evidencia.count({ where: { postulanteId: { in: subs } } })) {
    log("Las evidencias de la demo ya existen: no se repite esta fase.");
    return;
  }
  for (const p of POSTULANTES) {
    const insc = inscripciones.find((i) => i.postulanteId === p.sub);
    const postulante = usuario(p.sub, ["postulante"]);
    const tutor = usuario(insc.tutorId, ["tutor"]);
    for (const [k, subido, resultado, revisado] of p.entregas) {
      const a = actividad(k);
      reloj(subido, 20);
      const e = await svc.uploadEvidence(postulante, insc.id, a.id, "Adjunto mi entrega.", {
        buffer: pdf(`${p.nombres} - ${a.nombre}`),
        originalname: `${a.nombre.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`,
      });
      if (resultado !== "EN_REVISION") {
        reloj(revisado, 11);
        await svc.review(tutor, e.id, resultado === "APROBADA", resultado === "RECHAZADA" ? OBSERVACION_RECHAZO : undefined);
      }
    }
    log(`${p.nombres}: ${p.entregas.length} entrega(s).`);
  }
  relojReal();
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("Fase de evidencias falló:", e?.response ?? e?.message ?? e);
    process.exit(1);
  });
