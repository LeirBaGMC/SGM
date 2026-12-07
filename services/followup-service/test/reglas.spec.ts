/**
 * Pruebas TDD de business-rules §9 (avance y semáforo). Las escribió Claude antes de la
 * implementación: Codex implementa src/domain/reglas.ts hasta que todas pasen, sin cambiar
 * estas pruebas. Si una regla parece contradictoria, se consulta a la directora técnica.
 *
 * Línea de tiempo base (salvo que la prueba diga otra cosa): inscripción hace 50 días y plazo
 * dentro de 50 días → avanceEsperado = 50 %. Las ponderaciones de cada prueba fijan el avance.
 */
import {
  Actividad,
  calcularAvance,
  CodigoMotivo,
  diasCalendario,
  Evidencia,
  evaluarRiesgo,
  fechaLimiteEfectiva,
  Inscripcion,
  PARAMETROS_POR_DEFECTO,
  Seguimiento,
} from "../src/domain/reglas";

/** 08:00 en America/Guayaquil (UTC−5), la hora de la revisión diaria. */
const AHORA = new Date("2027-03-10T13:00:00Z");
const DIA = 86_400_000;
const HORA = 3_600_000;
const dia = (n: number) => new Date(AHORA.getTime() + n * DIA);
const hace = (horas: number) => new Date(AHORA.getTime() - horas * HORA);

const act = (id: string, ponderacion: number, obligatoria = false): Actividad => ({
  id,
  ponderacion,
  obligatoria,
});
const aprobada = (actividadId: string, version = 1): Evidencia => ({
  actividadId,
  version,
  estado: "APROBADA",
});
const seguimiento = (horasAtras: number, respondido = false): Seguimiento => ({
  requiereRespuesta: true,
  fechaHora: hace(horasAtras),
  respondidoEn: respondido ? hace(1) : null,
});

function inscripcion(cambios: Partial<Inscripcion> = {}): Inscripcion {
  return {
    fechaInscripcion: dia(-50),
    fechaInicioCurso: dia(-60),
    fechaLimiteEfectiva: dia(50),
    actividades: [act("a1", 50), act("a2", 50)],
    evidencias: [aprobada("a1")],
    ultimaActividad: dia(-1),
    seguimientos: [],
    ...cambios,
  };
}

const codigos = (i: Inscripcion, p = PARAMETROS_POR_DEFECTO) =>
  evaluarRiesgo(i, AHORA, p).motivos.map((m) => m.codigo);

describe("diasCalendario y fechaLimiteEfectiva", () => {
  it("cuenta fechas locales de America/Guayaquil, no bloques de 24 h", () => {
    // 23:00 del 9 de marzo y 01:00 del 10 de marzo en Guayaquil: un día de calendario.
    expect(
      diasCalendario(new Date("2027-03-10T04:00:00Z"), new Date("2027-03-10T06:00:00Z")),
    ).toBe(1);
    // Mismo día local, aunque en UTC ya sea otro día.
    expect(
      diasCalendario(new Date("2027-03-10T13:00:00Z"), new Date("2027-03-11T04:59:00Z")),
    ).toBe(0);
    expect(diasCalendario(dia(0), dia(-3))).toBe(-3);
  });

  it("R12: la prórroga vigente reemplaza a la fecha del curso, aunque esta ya venció", () => {
    expect(fechaLimiteEfectiva(dia(-1), dia(30))).toEqual(dia(30));
    expect(fechaLimiteEfectiva(dia(10), null)).toEqual(dia(10));
  });
});

describe("Avance (business-rules §1)", () => {
  it("calcula avance, esperado, brecha y días restantes", () => {
    const a = calcularAvance(
      inscripcion({ actividades: [act("a1", 30), act("a2", 70)], evidencias: [aprobada("a1")] }),
      AHORA,
    );
    expect(a).toMatchObject({
      avance: 30,
      avanceEsperado: 50,
      brecha: 20,
      diasRestantes: 50,
      estadoProceso: "EN_CURSO",
      actividadesTotal: 2,
      actividadesAprobadas: 1,
      actividadesPendientes: 1,
    });
  });

  it("el avance esperado tiene tope 100 cuando vence el plazo", () => {
    const a = calcularAvance(inscripcion({ fechaLimiteEfectiva: dia(-5) }), AHORA);
    expect(a.avanceEsperado).toBe(100);
    expect(a.diasRestantes).toBe(-5);
  });

  it("A01: una evidencia rechazada o en revisión no suma", () => {
    const a = calcularAvance(
      inscripcion({
        evidencias: [
          { actividadId: "a1", version: 1, estado: "RECHAZADA" },
          { actividadId: "a2", version: 1, estado: "EN_REVISION" },
        ],
      }),
      AHORA,
    );
    expect(a.avance).toBe(0);
    expect(a.actividadesAprobadas).toBe(0);
  });

  it("A03: dos versiones aprobadas de la misma actividad cuentan una vez", () => {
    const a = calcularAvance(
      inscripcion({
        actividades: [act("a1", 30), act("a2", 70)],
        evidencias: [aprobada("a1", 1), aprobada("a1", 2)],
      }),
      AHORA,
    );
    expect(a.avance).toBe(30);
    expect(a.actividadesAprobadas).toBe(1);
  });

  it("A04: curso sin actividades → avance 0 y SIN_ACTIVIDADES, sin dividir por cero", () => {
    const i = inscripcion({ actividades: [], evidencias: [] });
    const a = calcularAvance(i, AHORA);
    expect(a.avance).toBe(0);
    expect(a.estadoProceso).toBe("SIN_ACTIVIDADES");
    expect(Number.isFinite(a.brecha)).toBe(true);
    expect(() => evaluarRiesgo(i, AHORA)).not.toThrow();
  });

  it("R16: avance 75 % con una obligatoria pendiente no está aprobado", () => {
    const actividades = [act("a1", 25, true), act("a2", 75)];
    expect(
      calcularAvance(inscripcion({ actividades, evidencias: [aprobada("a2")] }), AHORA).aprobado,
    ).toBe(false);
  });

  it("aprueba con avance ≥ 70 (param) y todas las obligatorias aprobadas", () => {
    const actividades = [act("a1", 70, true), act("a2", 30)];
    const a = calcularAvance(inscripcion({ actividades, evidencias: [aprobada("a1")] }), AHORA);
    expect(a.avance).toBe(70);
    expect(a.obligatoriasPendientes).toBe(0);
    expect(a.aprobado).toBe(true);
    // El umbral es un parámetro, no un valor fijo.
    expect(
      calcularAvance(inscripcion({ actividades, evidencias: [aprobada("a1")] }), AHORA, {
        ...PARAMETROS_POR_DEFECTO,
        avanceAprobacion: 80,
      }).aprobado,
    ).toBe(false);
  });
});

describe("Semáforo de riesgo (business-rules §2 y §9)", () => {
  it("R01: curso aún no comienza → SIN_RIESGO, estado Por iniciar", () => {
    const i = inscripcion({
      fechaInicioCurso: dia(5),
      fechaInscripcion: dia(-1),
      evidencias: [],
      ultimaActividad: null,
    });
    const s = evaluarRiesgo(i, AHORA);
    expect(s.nivel).toBe("SIN_RIESGO");
    expect(s.motivos.map((m) => m.codigo)).toEqual(["CURSO_NO_INICIADO"]);
    expect(calcularAvance(i, AHORA).estadoProceso).toBe("POR_INICIAR");
  });

  it("R02: inscrito hace 2 días sin actividad, curso empezó hace 20 → no ALTO por inactividad", () => {
    const i = inscripcion({
      fechaInicioCurso: dia(-20),
      fechaInscripcion: dia(-2),
      fechaLimiteEfectiva: dia(48),
      evidencias: [],
      ultimaActividad: null,
    });
    expect(codigos(i)).not.toContain("INACTIVIDAD");
    expect(evaluarRiesgo(i, AHORA).nivel).not.toBe("ALTO");
  });

  it("R03: 7 días sin actividad → ALTO por inactividad", () => {
    const s = evaluarRiesgo(inscripcion({ ultimaActividad: dia(-7) }), AHORA);
    expect(s.nivel).toBe("ALTO");
    expect(s.motivos).toContainEqual(
      expect.objectContaining({ codigo: "INACTIVIDAD", nivel: "ALTO", valor: 7 }),
    );
  });

  it("R04: 6 días sin actividad y al día → no ALTO por inactividad", () => {
    // Avance 50 = esperado 50: brecha 0, sin otros motivos.
    const s = evaluarRiesgo(inscripcion({ ultimaActividad: dia(-6) }), AHORA);
    expect(s.motivos.map((m) => m.codigo)).toEqual(["SIN_MOTIVOS"]);
    expect(s.nivel).toBe("BAJO");
  });

  it("R05: 2 seguimientos sin respuesta pasadas 72 h → ALTO", () => {
    const s = evaluarRiesgo(
      inscripcion({ seguimientos: [seguimiento(73), seguimiento(100)] }),
      AHORA,
    );
    expect(s.nivel).toBe("ALTO");
    expect(s.motivos).toContainEqual(
      expect.objectContaining({ codigo: "SEGUIMIENTOS_SIN_RESPUESTA", valor: 2 }),
    );
  });

  it("R14: un seguimiento sin respuesta de solo 48 h no cuenta", () => {
    expect(
      codigos(inscripcion({ seguimientos: [seguimiento(100), seguimiento(48)] })),
    ).not.toContain("SEGUIMIENTOS_SIN_RESPUESTA");
    // Los respondidos y los que no requieren respuesta tampoco cuentan.
    expect(
      codigos(
        inscripcion({
          seguimientos: [
            seguimiento(100),
            seguimiento(100, true),
            { requiereRespuesta: false, fechaHora: hace(100), respondidoEn: null },
          ],
        }),
      ),
    ).not.toContain("SEGUIMIENTOS_SIN_RESPUESTA");
  });

  it("R06: pasó la mitad del plazo sin ninguna evidencia → ALTO", () => {
    const s = evaluarRiesgo(
      inscripcion({
        fechaInscripcion: dia(-60),
        fechaLimiteEfectiva: dia(40),
        evidencias: [],
      }),
      AHORA,
    );
    expect(s.nivel).toBe("ALTO");
    expect(s.motivos.map((m) => m.codigo)).toContain("MITAD_PLAZO_SIN_EVIDENCIA");
  });

  it("una evidencia rechazada cuenta como carga para la regla de la mitad del plazo", () => {
    expect(
      codigos(
        inscripcion({
          fechaInscripcion: dia(-60),
          fechaLimiteEfectiva: dia(40),
          evidencias: [{ actividadId: "a1", version: 1, estado: "RECHAZADA" }],
        }),
      ),
    ).not.toContain("MITAD_PLAZO_SIN_EVIDENCIA");
  });

  it("R07: brecha de 15 puntos con pendientes → MEDIO", () => {
    const s = evaluarRiesgo(
      inscripcion({ actividades: [act("a1", 35), act("a2", 65)] }),
      AHORA,
    );
    expect(s.nivel).toBe("MEDIO");
    expect(s.motivos).toContainEqual(
      expect.objectContaining({ codigo: "BRECHA_MEDIA", nivel: "MEDIO", valor: 15 }),
    );
  });

  it("R08: brecha de exactamente 20 → MEDIO (ALTO es > 20)", () => {
    const s = evaluarRiesgo(
      inscripcion({ actividades: [act("a1", 30), act("a2", 70)] }),
      AHORA,
    );
    expect(s.nivel).toBe("MEDIO");
    expect(s.motivos.map((m) => m.codigo)).toEqual(["BRECHA_MEDIA"]);
  });

  it("R09: brecha de 21 → ALTO", () => {
    const s = evaluarRiesgo(
      inscripcion({ actividades: [act("a1", 29), act("a2", 71)] }),
      AHORA,
    );
    expect(s.nivel).toBe("ALTO");
    expect(s.motivos).toContainEqual(
      expect.objectContaining({ codigo: "BRECHA_ALTA", valor: 21 }),
    );
    expect(s.motivos.map((m) => m.codigo)).not.toContain("BRECHA_MEDIA");
  });

  it("R10: brecha 25 y 8 días sin actividad → ALTO con ambos motivos", () => {
    const s = evaluarRiesgo(
      inscripcion({ actividades: [act("a1", 25), act("a2", 75)], ultimaActividad: dia(-8) }),
      AHORA,
    );
    expect(s.nivel).toBe("ALTO");
    const motivos = s.motivos.map((m) => m.codigo).sort();
    expect(motivos).toEqual<CodigoMotivo[]>(["BRECHA_ALTA", "INACTIVIDAD"]);
  });

  it("R11: plazo vencido con pendientes → ALTO y estado VENCIDO", () => {
    const i = inscripcion({ fechaLimiteEfectiva: dia(-1) });
    expect(evaluarRiesgo(i, AHORA).nivel).toBe("ALTO");
    expect(codigos(i)).toContain("PLAZO_VENCIDO");
    expect(calcularAvance(i, AHORA).estadoProceso).toBe("VENCIDO");
  });

  it("R12: con prórroga vigente después del vencimiento original se usa la fecha prorrogada", () => {
    const i = inscripcion({ fechaLimiteEfectiva: fechaLimiteEfectiva(dia(-1), dia(50)) });
    expect(codigos(i)).not.toContain("PLAZO_VENCIDO");
    expect(calcularAvance(i, AHORA)).toMatchObject({ estadoProceso: "EN_CURSO", diasRestantes: 50 });
  });

  it("R13: todas las actividades aprobadas → BAJO + COMPLETADO, aunque haya otros motivos", () => {
    const i = inscripcion({
      evidencias: [aprobada("a1"), aprobada("a2")],
      fechaLimiteEfectiva: dia(-3),
      ultimaActividad: dia(-30),
      seguimientos: [seguimiento(100), seguimiento(200)],
    });
    const s = evaluarRiesgo(i, AHORA);
    expect(s.nivel).toBe("BAJO");
    expect(s.motivos.map((m) => m.codigo)).toEqual(["COMPLETADO"]);
    expect(calcularAvance(i, AHORA)).toMatchObject({ avance: 100, estadoProceso: "COMPLETADO" });
  });

  it("R15: iniciar sesión no es actividad: 8 días sin subir nada → ALTO", () => {
    // La entrada solo trae la última carga o respuesta; los inicios de sesión nunca la actualizan.
    expect(codigos(inscripcion({ ultimaActividad: dia(-8) }))).toContain("INACTIVIDAD");
  });

  it("sin motivos → BAJO con SIN_MOTIVOS (avance por encima del esperado)", () => {
    const s = evaluarRiesgo(
      inscripcion({ actividades: [act("a1", 80), act("a2", 20)] }),
      AHORA,
    );
    expect(s).toEqual({
      nivel: "BAJO",
      motivos: [expect.objectContaining({ codigo: "SIN_MOTIVOS", nivel: "BAJO" })],
    });
  });

  it("los umbrales son parámetros: con brechaAlta 30, una brecha de 25 es MEDIO", () => {
    const i = inscripcion({ actividades: [act("a1", 25), act("a2", 75)] });
    expect(evaluarRiesgo(i, AHORA).nivel).toBe("ALTO");
    expect(
      evaluarRiesgo(i, AHORA, { ...PARAMETROS_POR_DEFECTO, brechaAlta: 30 }).nivel,
    ).toBe("MEDIO");
  });

  it("todo motivo trae una descripción legible", () => {
    const s = evaluarRiesgo(
      inscripcion({ actividades: [act("a1", 25), act("a2", 75)], ultimaActividad: dia(-8) }),
      AHORA,
    );
    for (const m of s.motivos) expect(m.descripcion.trim().length).toBeGreaterThan(0);
  });
});
