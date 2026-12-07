/* Fase 1 (academic-service): programa, convocatoria, curso, actividades, postulantes, asignación e inscripción. */
async function main() {
  const db = prismaDemo();
  const { AcademicService } = require("./dist/src/domain/academic.service");
  const { EventsService } = require("./dist/src/events/events.service");
  // Sin onModuleInit: no consume ni publica; el servicio en marcha publica la outbox.
  const events = new EventsService(db, { close: async () => {} });
  const perfiles = new Map(POSTULANTES.map((p) => [p.sub, p]));
  const identidad = {
    profile: async (u) => {
      const p = perfiles.get(u.sub);
      return { email: p.email, nombres: p.nombres, apellidos: p.apellidos };
    },
  };
  const svc = new AcademicService(db, events, identidad);

  const porRol = async (rol, email) => {
    const u = await db.usuario.findFirst({
      where: { roles: { has: rol }, activo: true, ...(email ? { email } : {}) },
      orderBy: { creadoEn: "asc" },
    });
    if (!u) throw new Error(`No hay un usuario ${rol}${email ? " " + email : ""}. Entra una vez con esa cuenta y repite.`);
    return usuario(u.id, u.roles);
  };
  const admin = await porRol("admin", process.env.DEMO_ADMIN_EMAIL);
  const coord = await porRol("coordinador", process.env.DEMO_COORDINADOR_EMAIL);
  const tutor = await porRol("tutor", process.env.DEMO_TUTOR_EMAIL);

  // Cada paso busca lo que ya existe: si una corrida se corta, la siguiente continúa.
  reloj(60, 9);
  const prog =
    (await db.programa.findFirst({ where: { nombre: ESCENARIO.programa } })) ??
    (await svc.crearPrograma(admin, {
      nombre: ESCENARIO.programa,
      descripcion: "Programa de demostración con postulantes en riesgo bajo, medio y alto.",
    }));
  if (!(await db.coordinadorPrograma.findFirst({ where: { programaId: prog.id, usuarioId: coord.sub } })))
    await svc.asignarCoordinadores(admin, prog.id, { coordinadorIds: [coord.sub] });
  const conv =
    (await db.convocatoria.findFirst({ where: { programaId: prog.id, nombre: ESCENARIO.convocatoria } })) ??
    (await svc.crearConvocatoria(coord, prog.id, {
      nombre: ESCENARIO.convocatoria,
      fechaInicio: diaISO(58),
      fechaCierre: diaISO(-30, true),
      cupos: 30,
      avanceMinimo: 70,
    }));
  const curso =
    (await db.curso.findFirst({ where: { convocatoriaId: conv.id, nombre: ESCENARIO.curso } })) ??
    (await svc.crearCurso(coord, conv.id, {
      nombre: ESCENARIO.curso,
      descripcion: "Curso preparatorio obligatorio del programa.",
      fechaInicio: diaISO(55),
      fechaLimite: diaISO(-40, true),
    }));
  for (const [i, a] of ESCENARIO.actividades.entries())
    if (!(await db.actividad.findFirst({ where: { cursoId: curso.id, nombre: a.nombre } })))
      await svc.crearActividad(coord, curso.id, {
        tipo: a.tipo,
        nombre: a.nombre,
        obligatoria: true,
        ponderacion: 25,
        fechaLimite: diaISO(a.vence, true),
        orden: i + 1,
      });
  reloj(58, 9);
  if ((await db.curso.findUnique({ where: { id: curso.id } })).estado !== "PUBLICADO")
    await svc.actualizarCurso(coord, curso.id, { estado: "PUBLICADO" });
  if ((await db.convocatoria.findUnique({ where: { id: conv.id } })).estado !== "PUBLICADA")
    await svc.publicarConvocatoria(coord, conv.id);
  log(`Programa, convocatoria, curso y ${ESCENARIO.actividades.length} actividades listos.`);

  for (const p of POSTULANTES) {
    const u = usuario(p.sub, ["postulante"]);
    if (await db.inscripcion.findFirst({ where: { postulanteId: p.sub, cursoId: curso.id } })) {
      log(`${p.nombres} ${p.apellidos}: ya estaba inscrito.`);
      continue;
    }
    reloj(53, 11);
    await svc.obtenerMe(u);
    await svc.aceptarConsentimiento(u, { version: "demo-2026-12-01" }, "127.0.0.1");
    if (!(await db.usuario.findUnique({ where: { id: p.sub } })).perfilCompleto)
      await svc.completarPerfil(u, {
        nombres: p.nombres,
        apellidos: p.apellidos,
        perfil: {
          tipoIdentificacion: "CEDULA",
          numeroIdentificacion: cedula(1700000 + p.n * 1137),
          fechaNacimiento: `199${p.n}-0${p.n}-1${p.n}`,
          tituloTercerNivel: "Ingeniería en Sistemas",
          institucionTitulo: "Universidad Central del Ecuador",
          aniosExperiencia: p.n + 1,
          ciudad: "Quito",
          telefono: `09${String(81234560 + p.n)}`,
        },
      });
    reloj(52, 15);
    const post =
      (await db.postulacion.findFirst({ where: { postulanteId: p.sub, programaId: prog.id } })) ??
      (await svc.crearPostulacion(u, { programaId: prog.id }));
    reloj(51, 10);
    let asig = await db.asignacion.findFirst({ where: { postulanteId: p.sub, cursoId: curso.id } });
    if (!asig) {
      await svc.asignarCursoYTutor(coord, post.id, { cursoId: curso.id, tutorId: tutor.sub });
      asig = await db.asignacion.findFirst({ where: { postulanteId: p.sub, cursoId: curso.id } });
    }
    reloj(50, 9 + p.n);
    await svc.inscribirme(u, { asignacionId: asig.id });
    log(`${p.nombres} ${p.apellidos}: inscrito.`);
  }
  relojReal();
}

/** Cédula ecuatoriana válida (provincia 17) a partir de 7 dígitos. */
function cedula(base) {
  const d = `17${String(base).slice(-7)}`.split("").map(Number);
  d[2] = d[2] % 6;
  const suma = d.reduce((s, x, i) => {
    const v = x * (i % 2 === 0 ? 2 : 1);
    return s + (v > 9 ? v - 9 : v);
  }, 0);
  return d.join("") + ((10 - (suma % 10)) % 10);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("Fase académica falló:", e?.response ?? e?.message ?? e);
    process.exit(1);
  });
