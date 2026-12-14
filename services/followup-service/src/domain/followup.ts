import { Injectable, HttpException } from "@nestjs/common";
import { AuthUser } from "@sgm/auth";
import { Prisma, Caso, Seguimiento } from "../../generated/client";
import { PrismaService } from "../prisma/prisma.service";
import { EventsService } from "../events/events.service";
import { Projections, Tx, projection } from "./projections";
import * as D from "./dto";
type Page = { page?: number; size?: number };
const fail = (status: number, code: string, detail: string): never => {
  throw new HttpException({ code, detail }, status);
};
const missing = () => fail(404, "NO_ENCONTRADO", "No se encontró el recurso.");
const denied = () =>
  fail(403, "ACCESO_DENEGADO", "No tienes acceso a esta inscripción.");
const parse = (value?: string) => (value ? new Date(value) : undefined);
const paging = (q: Page) => ({
  skip: ((q.page ?? 1) - 1) * (q.size ?? 20),
  take: q.size ?? 20,
});
const result = <T>(q: Page, items: T[], total: number) => ({
  items,
  total,
  page: q.page ?? 1,
  size: q.size ?? 20,
});
const paginate = <T>(q: Page, items: T[]) => {
  const { skip, take } = paging(q);
  return result(q, items.slice(skip, skip + take), items.length);
};
const include = {
  caso: { select: { numero: true } },
  compromisos: { orderBy: { id: "asc" as const } },
} as const;
type Full = Prisma.SeguimientoGetPayload<{ include: typeof include }>;
function responseTime(value: string | undefined, minimum: Date, now: Date) {
  const time = parse(value) ?? now;
  if (time > now)
    fail(422, "FECHA_FUTURA", "La fecha de respuesta no puede ser futura.");
  if (time < minimum)
    fail(
      422,
      "FECHA_INVALIDA",
      "La respuesta no puede ser anterior al seguimiento.",
    );
  return time;
}
@Injectable()
export class Followup {
  constructor(
    private readonly db: PrismaService,
    private readonly projections: Projections,
    private readonly events: EventsService,
  ) {}
  private async access(
    tx: Tx,
    u: AuthUser,
    id: string,
    mode: "read" | "owner" | "write" = "read",
  ) {
    const i = (await this.projections.enrollment(tx, id)) ?? missing();
    if (mode === "write") {
      if (!i.cancelled && u.roles.includes("tutor") && i.tutorId === u.sub)
        return i;
      return denied();
    }
    if (
      mode === "owner" &&
      u.roles.includes("postulante") &&
      i.postulanteId === u.sub
    )
      return i;
    if (
      u.roles.includes("admin") ||
      (!i.cancelled && u.roles.includes("tutor") && i.tutorId === u.sub)
    )
      return i;
    if (u.roles.includes("coordinador")) {
      const program = await projection(tx, "programa", i.programaId);
      if (
        Array.isArray(program?.coordinadorIds) &&
        program.coordinadorIds.includes(u.sub)
      )
        return i;
    }
    return denied();
  }
  private async calculation(id: string) {
    return (await this.db.calculo.findUnique({ where: { id } })) ?? missing();
  }
  async obtenerAvance(u: AuthUser, id: string) {
    await this.access(this.db, u, id, "owner");
    const c = await this.calculation(id);
    return {
      inscripcionId: id,
      ...(c.avance as object),
      calculadoEn: c.evaluadoEn,
    };
  }
  async obtenerSemaforo(u: AuthUser, id: string) {
    await this.access(this.db, u, id);
    const c = await this.calculation(id);
    return {
      inscripcionId: id,
      ...(c.riesgo as object),
      evaluadoEn: c.evaluadoEn,
    };
  }
  async listarMisAvances(u: AuthUser, q: D.ListarMisAvancesQuery) {
    const where = {
      tipo: "inscripcion",
      datos: { path: ["postulanteId"], equals: u.sub },
    };
    const [enrollments, total] = await this.db.$transaction([
      this.db.proyeccion.findMany({
        where,
        ...paging(q),
        orderBy: { id: "asc" },
      }),
      this.db.proyeccion.count({ where }),
    ]);
    const items = await Promise.all(
      enrollments.map(async ({ id, datos }) => {
        const i = datos as { cursoId: string; convocatoriaId: string };
        const [a, course, call] = await Promise.all([
          this.obtenerAvance(u, id),
          projection(this.db, "curso", i.cursoId),
          projection(this.db, "convocatoria", i.convocatoriaId),
        ]);
        return {
          ...a,
          cursoId: i.cursoId,
          cursoNombre: course?.nombre,
          programaNombre: call?.programaNombre,
        };
      }),
    );
    return result(q, items, total);
  }
  async listarMisPostulantes(u: AuthUser, q: D.ListarMisPostulantesQuery) {
    // Solo inscripciones donde el usuario figura como tutor (original o reasignado);
    // enrollment() confirma después el tutor vigente.
    const [asignadas, originales] = await Promise.all([
      this.db.proyeccion.findMany({
        where: { tipo: "tutor", datos: { path: ["tutorId"], equals: u.sub } },
        select: { id: true },
      }),
      this.db.proyeccion.findMany({
        where: {
          tipo: "inscripcion",
          datos: { path: ["tutorId"], equals: u.sub },
        },
        select: { id: true },
      }),
    ]);
    const base = [
      ...new Set([...asignadas, ...originales].map((x) => x.id)),
    ].sort();
    const items = [];
    const params = await this.projections.parameters(this.db);
    for (const id of base) {
      const i = await this.projections.enrollment(this.db, id);
      if (!i || i.cancelled || i.tutorId !== u.sub) continue;
      if (q.cursoId && i.cursoId !== q.cursoId) continue;
      const [c, user, course, call, followups] = await Promise.all([
        this.db.calculo.findUnique({ where: { id } }),
        projection(this.db, "usuario", i.postulanteId),
        projection(this.db, "curso", i.cursoId),
        projection(this.db, "convocatoria", i.convocatoriaId),
        this.db.seguimiento.findMany({
          where: { inscripcionId: id },
          orderBy: { fechaHora: "desc" },
        }),
      ]);
      // Sin cálculo todavía (evento en proceso): se omite la fila en lugar de fallar la lista.
      if (!c) continue;
      const name =
        [user?.nombres, user?.apellidos].filter(Boolean).join(" ") ||
        "Postulante";
      const a = c.avance as {
        avance: number;
        brecha: number;
        diasRestantes: number;
        estadoProceso: string;
        ultimaActividad: string | null;
      };
      const r = c.riesgo as { nivel: string; motivos: Prisma.JsonValue };
      if (
        (q.q && !name.toLowerCase().includes(q.q.toLowerCase())) ||
        (q.riesgo && r.nivel !== q.riesgo)
      )
        continue;
      items.push({
        inscripcionId: id,
        postulanteId: i.postulanteId,
        postulanteNombre: name,
        programaNombre: call?.programaNombre,
        cursoId: i.cursoId,
        cursoNombre: course?.nombre,
        avance: a.avance,
        brecha: a.brecha,
        diasRestantes: a.diasRestantes,
        estadoProceso: a.estadoProceso,
        ultimaActividad: a.ultimaActividad,
        riesgo: r.nivel,
        motivos: r.motivos,
        ultimoSeguimiento: followups[0]?.fechaHora ?? null,
        seguimientosSinRespuesta: followups.filter((f) =>
          this.unanswered(f, params.horasSinRespuesta),
        ).length,
      });
    }
    return paginate(q, items);
  }
  private async case(tx: Tx, u: AuthUser, id: string, write = false) {
    const c =
      (await tx.caso.findUnique({
        where: { id },
        include: { _count: { select: { seguimientos: true } } },
      })) ?? missing();
    await this.access(tx, u, c.inscripcionId, write ? "write" : "read");
    return c;
  }
  private caseView(c: Caso & { _count?: { seguimientos: number } }) {
    const { _count, ...fields } = c;
    return { ...fields, totalSeguimientos: _count?.seguimientos ?? 0 };
  }
  private emitCase(tx: Tx, u: AuthUser, c: Caso, previous: string | null) {
    return this.emit(tx, u, "caso.actualizado.v1", c, {
      casoId: c.id,
      numeroCaso: c.numero,
      inscripcionId: c.inscripcionId,
      postulanteId: c.postulanteId,
      estadoAnterior: previous,
      estado: c.estado,
    });
  }
  private emit(
    tx: Tx,
    u: AuthUser,
    eventType: string,
    row: { id: string; aggregateVersion: number },
    data: unknown,
  ) {
    return this.events.publish(tx, {
      eventType,
      aggregateId: row.id,
      aggregateVersion: row.aggregateVersion,
      actorId: u.sub,
      actorRoles: u.roles,
      data,
    });
  }
  async listarCasos(u: AuthUser, id: string, q: D.ListarCasosQuery) {
    await this.access(this.db, u, id);
    const where = { inscripcionId: id, estado: q.estado };
    const [rows, total] = await this.db.$transaction([
      this.db.caso.findMany({
        where,
        ...paging(q),
        orderBy: [{ abiertoEn: "desc" }, { id: "asc" }],
        include: { _count: { select: { seguimientos: true } } },
      }),
      this.db.caso.count({ where }),
    ]);
    return result(
      q,
      rows.map((c) => this.caseView(c)),
      total,
    );
  }
  async obtenerCaso(u: AuthUser, id: string) {
    return this.caseView(await this.case(this.db, u, id));
  }
  async crearCaso(u: AuthUser, id: string, b: D.CrearCaso) {
    return this.db.$transaction(async (tx) => {
      const i = await this.access(tx, u, id, "write");
      const anio = Number(
        new Intl.DateTimeFormat("en", {
          year: "numeric",
          timeZone: "America/Guayaquil",
        }).format(new Date()),
      );
      const [seq] = await tx.$queryRaw<
        { valor: number }[]
      >`INSERT INTO "SecuenciaCaso" (anio,valor) VALUES (${anio},1)
    ON CONFLICT (anio) DO UPDATE SET valor="SecuenciaCaso".valor+1 RETURNING valor`;
      if (seq.valor > 999999)
        fail(
          409,
          "SECUENCIA_AGOTADA",
          "Se agotaron los números de caso del año.",
        );
      const c = await tx.caso.create({
        data: {
          numero: "SEG-" + anio + "-" + String(seq.valor).padStart(6, "0"),
          inscripcionId: id,
          postulanteId: i.postulanteId,
          tutorId: u.sub,
          motivo: b.motivo,
        },
      });
      await this.emitCase(tx, u, c, null);
      return this.caseView(c);
    });
  }
  async cambiarEstadoCaso(u: AuthUser, id: string, b: D.CambiarEstadoCaso) {
    return this.db.$transaction(async (tx) => {
      const old = await this.case(tx, u, id, true);
      const next: Record<string, string[]> = {
        ABIERTO: ["EN_SEGUIMIENTO"],
        EN_SEGUIMIENTO: ["CON_COMPROMISO"],
        CON_COMPROMISO: ["CERRADO_RESUELTO", "CERRADO_SIN_RESPUESTA"],
      };
      if (!next[old.estado]?.includes(b.estado))
        fail(409, "TRANSICION_INVALIDA", "Transición de caso inválida.");
      const changed = await tx.caso.updateMany({
        where: { id, aggregateVersion: old.aggregateVersion },
        data: {
          estado: b.estado,
          cerradoEn: b.estado.startsWith("CERRADO") ? new Date() : null,
          aggregateVersion: { increment: 1 },
        },
      });
      if (!changed.count) fail(409, "TRANSICION_INVALIDA", "El caso cambió.");
      const c = await tx.caso.findUniqueOrThrow({ where: { id } });
      await this.emitCase(tx, u, c, old.estado);
      return this.caseView({ ...c, _count: old._count });
    });
  }
  private unanswered(f: Seguimiento, h: number) {
    return (
      f.requiereRespuesta &&
      !f.fechaRespuesta &&
      Date.now() - f.fechaHora.getTime() >= h * 3_600_000
    );
  }
  private followupView(f: Full, h: number) {
    const { caso, compromisos, ...rest } = f;
    return {
      ...rest,
      numeroCaso: caso.numero,
      compromisos: compromisos.map(({ seguimientoId: _id, ...c }) => c),
      sinRespuesta: this.unanswered(f, h),
    };
  }
  private async listFollowups(where: Prisma.SeguimientoWhereInput, q: Page) {
    const [rows, total] = await this.db.$transaction([
      this.db.seguimiento.findMany({
        where,
        ...paging(q),
        orderBy: [{ fechaHora: "desc" }, { id: "asc" }],
        include,
      }),
      this.db.seguimiento.count({ where }),
    ]);
    const p = await this.projections.parameters(this.db);
    return result(
      q,
      rows.map((f) => this.followupView(f, p.horasSinRespuesta)),
      total,
    );
  }
  async listarSeguimientosCaso(
    u: AuthUser,
    id: string,
    q: D.ListarSeguimientosCasoQuery,
  ) {
    await this.case(this.db, u, id);
    return this.listFollowups({ casoId: id }, q);
  }
  async listarSeguimientosInscripcion(
    u: AuthUser,
    id: string,
    q: D.ListarSeguimientosInscripcionQuery,
  ) {
    await this.access(this.db, u, id, "owner");
    if (q.desde && q.hasta && dateValue(q.desde) > dateValue(q.hasta))
      fail(400, "PETICION_INVALIDA", "El rango de fechas es inválido.");
    const dates: Prisma.SeguimientoWhereInput = {
      fechaHora: { gte: parse(q.desde), lte: parse(q.hasta) },
    };
    const { horasSinRespuesta } = await this.projections.parameters(this.db);
    const overdue = {
      requiereRespuesta: true,
      fechaRespuesta: null,
      fechaHora: { lte: new Date(Date.now() - horasSinRespuesta * 3_600_000) },
    };
    return this.listFollowups(
      {
        inscripcionId: id,
        AND: [
          dates,
          ...(q.sinRespuesta === undefined
            ? []
            : q.sinRespuesta
              ? [overdue]
              : [{ NOT: overdue }]),
        ],
      },
      q,
    );
  }
  async listarMisSeguimientos(u: AuthUser, q: D.ListarMisSeguimientosQuery) {
    return this.listFollowups(
      {
        postulanteId: u.sub,
        ...(q.pendientesDeRespuesta
          ? { requiereRespuesta: true, fechaRespuesta: null }
          : {}),
      },
      q,
    );
  }
  private async followup(
    tx: Tx,
    u: AuthUser,
    id: string,
    mode: "write" | "owner" = "owner",
  ) {
    const f =
      (await tx.seguimiento.findUnique({ where: { id }, include })) ??
      missing();
    await this.access(tx, u, f.inscripcionId, mode);
    return f;
  }
  async obtenerSeguimiento(u: AuthUser, id: string) {
    return this.followupView(
      await this.followup(this.db, u, id),
      (await this.projections.parameters(this.db)).horasSinRespuesta,
    );
  }
  async registrarSeguimiento(u: AuthUser, id: string, b: D.CrearSeguimiento) {
    return this.db.$transaction(async (tx) => {
      const c = await this.case(tx, u, id, true),
        now = new Date();
      if (c.estado.startsWith("CERRADO"))
        fail(409, "CASO_CERRADO", "El caso está cerrado.");
      const fechaHora = new Date(b.fechaHora);
      if (fechaHora > now)
        fail(
          422,
          "FECHA_FUTURA",
          "El seguimiento no puede tener fecha futura.",
        );
      if (Boolean(b.respuestaPostulante?.trim()) !== Boolean(b.fechaRespuesta))
        fail(
          422,
          "FECHA_RESPUESTA_REQUERIDA",
          "Indica la respuesta y su fecha.",
        );
      if (b.evidenciaId) {
        const e =
          (await projection(tx, "evidencia", b.evidenciaId)) ??
          (await projection(tx, "carga", b.evidenciaId));
        if (e?.inscripcionId !== c.inscripcionId) missing();
      }
      const fechaRespuesta = b.fechaRespuesta
        ? responseTime(b.fechaRespuesta, fechaHora, now)
        : undefined;
      const { ultimoSeguimiento } = await tx.caso.update({
        where: { id },
        data: { ultimoSeguimiento: { increment: 1 } },
        select: { ultimoSeguimiento: true },
      });
      const numeroSeguimiento = c.numero + "-" + String(ultimoSeguimiento).padStart(2, "0");
      let row = await tx.seguimiento.create({
        include,
        data: {
          casoId: id,
          numeroSeguimiento,
          inscripcionId: c.inscripcionId,
          postulanteId: c.postulanteId,
          tutorId: u.sub,
          fechaHora,
          tipoContacto: b.tipoContacto,
          accionRealizada: b.accionRealizada,
          resultado: b.resultado,
          observaciones: b.observaciones,
          recomendaciones: b.recomendaciones,
          proximaAccion: b.proximaAccion,
          fechaProximaAccion: parse(b.fechaProximaAccion),
          evidenciaId: b.evidenciaId,
          requiereRespuesta: b.requiereRespuesta,
          respuestaPostulante: b.respuestaPostulante,
          fechaRespuesta,
          compromisos: {
            create:
              b.compromisos?.map((x) => ({
                ...x,
                fechaLimite: parse(x.fechaLimite),
              })) ?? [],
          },
        },
      });
      await this.emit(tx, u, "seguimiento.registrado.v1", row, {
        seguimientoId: row.id,
        casoId: id,
        numeroCaso: c.numero,
        numeroSeguimiento,
        inscripcionId: c.inscripcionId,
        postulanteId: c.postulanteId,
        tutorId: u.sub,
        fechaHora: fechaHora.toISOString(),
        tipoContacto: row.tipoContacto,
        accion: row.accionRealizada,
        resultado: row.resultado ?? "",
        requiereRespuesta: row.requiereRespuesta,
        proximaAccion: row.proximaAccion,
        fechaProximaAccion: row.fechaProximaAccion?.toISOString() ?? null,
        observaciones: row.observaciones,
        recomendaciones: row.recomendaciones,
        compromisos: row.compromisos.map((x) => ({
          compromisoId: x.id,
          descripcion: x.descripcion,
          fechaLimite: x.fechaLimite?.toISOString() ?? null,
        })),
      });
      if (fechaRespuesta) {
        row = await tx.seguimiento.update({
          where: { id: row.id },
          data: { aggregateVersion: { increment: 1 } },
          include,
        });
        await this.emitResponse(tx, u, row);
      }
      const p = await this.projections.parameters(tx);
      await this.recalculateOwner(tx, c.postulanteId, now);
      return this.followupView(row, p.horasSinRespuesta);
    });
  }
  private emitResponse(tx: Tx, u: AuthUser, f: Full) {
    return this.emit(tx, u, "seguimiento.respondido.v1", f, {
      seguimientoId: f.id,
      casoId: f.casoId,
      inscripcionId: f.inscripcionId,
      postulanteId: f.postulanteId,
      respuesta: f.respuestaPostulante,
      registradaPor: u.sub,
      fechaRespuesta: f.fechaRespuesta?.toISOString(),
    });
  }
  private async recalculateOwner(tx: Tx, postulanteId: string, now: Date) {
    const rows = await tx.proyeccion.findMany({
      where: {
        tipo: "inscripcion",
        datos: { path: ["postulanteId"], equals: postulanteId },
      },
      orderBy: { id: "asc" },
    });
    for (const row of rows) await this.projections.calculate(tx, row.id, now);
  }
  async responderSeguimiento(
    u: AuthUser,
    id: string,
    b: D.ResponderSeguimiento,
  ) {
    return this.db.$transaction(async (tx) => {
      const old = await this.followup(tx, u, id);
      const i =
        (await this.projections.enrollment(tx, old.inscripcionId)) ?? missing();
      const isOwner =
        u.roles.includes("postulante") && u.sub === i.postulanteId;
      const isTutor =
        u.roles.includes("tutor") && u.sub === i.tutorId && !i.cancelled;
      if (!isOwner && !isTutor) denied();
      if (!b.respuesta.trim())
        fail(400, "PETICION_INVALIDA", "Indica una respuesta.");
      const now = new Date(),
        fechaRespuesta = responseTime(
          isTutor ? b.fechaRespuesta : undefined,
          old.fechaHora,
          now,
        );
      if (!old.requiereRespuesta)
        fail(
          409,
          "RESPUESTA_NO_REQUERIDA",
          "Este seguimiento no requiere respuesta.",
        );
      const changed = await tx.seguimiento.updateMany({
        where: { id, fechaRespuesta: null },
        data: {
          respuestaPostulante: b.respuesta,
          fechaRespuesta,
          aggregateVersion: { increment: 1 },
        },
      });
      if (!changed.count)
        fail(409, "SEGUIMIENTO_YA_RESPONDIDO", "Ya se registró una respuesta.");
      const f = await tx.seguimiento.findUniqueOrThrow({
        where: { id },
        include,
      });
      await this.emitResponse(tx, u, f);
      await this.recalculateOwner(tx, f.postulanteId, now);
      return this.followupView(
        f,
        (await this.projections.parameters(tx)).horasSinRespuesta,
      );
    });
  }
  /** compromiso.actualizado.v1: deja en la bitácora y el historial quién agregó o cerró cada compromiso. */
  private emitCommitment(
    tx: Tx,
    u: AuthUser,
    f: {
      id: string;
      aggregateVersion: number;
      casoId: string;
      inscripcionId: string;
      postulanteId: string;
    },
    c: {
      id: string;
      descripcion: string;
      fechaLimite: Date | null;
      cumplido: boolean;
    },
    operacion: "AGREGADO" | "CUMPLIDO" | "REABIERTO",
  ) {
    return this.emit(tx, u, "compromiso.actualizado.v1", f, {
      compromisoId: c.id,
      seguimientoId: f.id,
      casoId: f.casoId,
      inscripcionId: f.inscripcionId,
      postulanteId: f.postulanteId,
      operacion,
      descripcion: c.descripcion,
      fechaLimite: c.fechaLimite?.toISOString() ?? null,
      cumplido: c.cumplido,
    });
  }
  async agregarCompromiso(u: AuthUser, id: string, b: D.CrearCompromiso) {
    return this.db.$transaction(async (tx) => {
      await this.followup(tx, u, id, "write");
      const { seguimientoId, ...c } = await tx.compromiso.create({
        data: {
          seguimientoId: id,
          descripcion: b.descripcion,
          fechaLimite: parse(b.fechaLimite),
        },
      });
      const f = await tx.seguimiento.update({
        where: { id },
        data: { aggregateVersion: { increment: 1 } },
      });
      await this.emitCommitment(tx, u, f, c, "AGREGADO");
      return c;
    });
  }
  async actualizarCompromiso(
    u: AuthUser,
    id: string,
    compromisoId: string,
    b: D.ActualizarCompromiso,
  ) {
    return this.db.$transaction(async (tx) => {
      await this.followup(tx, u, id, "write");
      const updated = await tx.compromiso.updateMany({
        where: { id: compromisoId, seguimientoId: id },
        data: { cumplido: b.cumplido },
      });
      if (!updated.count) missing();
      const { seguimientoId, ...c } = await tx.compromiso.findUniqueOrThrow({
        where: { id: compromisoId },
      });
      const f = await tx.seguimiento.update({
        where: { id },
        data: { aggregateVersion: { increment: 1 } },
      });
      await this.emitCommitment(
        tx,
        u,
        f,
        c,
        c.cumplido ? "CUMPLIDO" : "REABIERTO",
      );
      return c;
    });
  }
}
const dateValue = (s: string) => new Date(s).getTime();
