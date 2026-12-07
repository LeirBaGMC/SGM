/* Fase 3 (followup-service): casos y seguimientos del tutor. Andrés queda con 2 seguimientos sin respuesta. */
async function main() {
  const db = prismaDemo();
  const { Followup } = require("./dist/src/domain/followup");
  const { Projections } = require("./dist/src/domain/projections");
  const { EventsService } = require("./dist/src/events/events.service");
  const events = new EventsService(db, { close: async () => {} });
  const projections = new Projections(events);
  const svc = new Followup(db, projections, events);

  const subs = POSTULANTES.map((p) => p.sub);
  const entregas = POSTULANTES.reduce((s, p) => s + p.entregas.length, 0);
  const inscripciones = await esperar("las inscripciones y entregas de la demo en followup-service", async () => {
    const r = await db.proyeccion.findMany({ where: { tipo: "inscripcion" } });
    const propias = r.filter((x) => subs.includes(x.datos.postulanteId) && x.datos.tutorId);
    const cargas = await db.proyeccion.count({ where: { tipo: "carga", id: { not: "" } } });
    return propias.length === subs.length && cargas >= entregas ? propias : null;
  }, 120_000);
  const de = (n) => {
    const i = inscripciones.find((x) => x.datos.postulanteId === POSTULANTES[n - 1].sub);
    return { id: i.id, tutor: usuario(i.datos.tutorId, ["tutor"]) };
  };
  if (await db.caso.count({ where: { postulanteId: { in: subs } } })) log("Los casos de la demo ya existen: no se repiten.");
  else await seguimientos(svc, de);

  // Lo que se calculó durante la carga usó el reloj simulado: se recalcula con la fecha real.
  relojReal();
  for (const i of inscripciones) await db.$transaction((tx) => projections.calculate(tx, i.id, new Date()));
  const calculos = await db.calculo.findMany({ where: { id: { in: inscripciones.map((i) => i.id) } } });
  for (const p of POSTULANTES) {
    const i = inscripciones.find((x) => x.datos.postulanteId === p.sub);
    const c = calculos.find((x) => x.id === i.id);
    log(`${p.nombres.padEnd(8)} avance ${String(c?.avance?.avance ?? "?").padStart(3)} %  riesgo ${c?.riesgo?.nivel ?? "?"} (esperado: ${p.riesgo})`);
  }
}

async function seguimientos(svc, de) {

  const andres = de(4);
  reloj(9, 9);
  const c1 = await svc.crearCaso(andres.tutor, andres.id, { motivo: "Sin entregas desde la primera actividad." });
  const llamada = reloj(8, 16);
  await svc.registrarSeguimiento(andres.tutor, c1.id, {
    fechaHora: llamada.toISOString(),
    tipoContacto: "LLAMADA",
    accionRealizada: "Llamada para revisar el avance del ensayo y del proyecto de bases de datos.",
    resultado: "No contestó.",
    requiereRespuesta: true,
  });
  const wa = reloj(5, 10);
  await svc.registrarSeguimiento(andres.tutor, c1.id, {
    fechaHora: wa.toISOString(),
    tipoContacto: "WHATSAPP",
    accionRealizada: "Mensaje con las fechas límite y ofrecimiento de tutoría.",
    resultado: "Mensaje entregado, sin respuesta.",
    requiereRespuesta: true,
  });
  log("Andrés: caso con 2 seguimientos sin respuesta.");

  const lucia = de(3);
  reloj(11, 9);
  const c2 = await svc.crearCaso(lucia.tutor, lucia.id, { motivo: "Ensayo rechazado; acompañar la corrección." });
  const video = reloj(10, 17);
  await svc.registrarSeguimiento(lucia.tutor, c2.id, {
    fechaHora: video.toISOString(),
    tipoContacto: "VIDEOCONFERENCIA",
    accionRealizada: "Revisión de las observaciones del ensayo.",
    resultado: "Se acordó entregar la versión corregida esta semana.",
    requiereRespuesta: true,
    respuestaPostulante: "Gracias, envío la corrección el fin de semana.",
    fechaRespuesta: reloj(9, 19).toISOString(),
  });
  log("Lucía: caso con un seguimiento respondido.");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("Fase de seguimientos falló:", e?.response ?? e?.message ?? e);
    process.exit(1);
  });
