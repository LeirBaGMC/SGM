import { Injectable, Logger } from "@nestjs/common";
import { AuthUser } from "@sgm/auth";
import { randomUUID } from "node:crypto";
import { Prisma, InscripcionProyectada } from "../../generated/client";
import { PrismaService } from "../prisma/prisma.service";
import { EventsService } from "../events/events.service";
import { AcademicClient } from "./academic";
import { fail, inspect, StorageProvider, Upload } from "./storage";
type Tx = Prisma.TransactionClient;
type Query = {
  page?: number;
  size?: number;
  estado?: string;
  actividadId?: string;
  inscripcionId?: string;
  cursoId?: string;
  postulanteId?: string;
  tipo?: string;
  soloUltima?: boolean;
};
const missing = () => fail(404, "NO_ENCONTRADO", "No se encontró el recurso.");
const denied = () =>
  fail(403, "ACCESO_DENEGADO", "No tienes acceso al recurso.");
const view = <T extends { objeto: string }>(row: T) => {
  const { objeto, ...body } = row;
  return body;
};

function documentBody<T extends { objeto: string; aggregateVersion: number }>(
  row: T,
) {
  const { aggregateVersion, ...body } = view(row);
  return body;
}
export function nextVersion(last?: { version: number; estado: string } | null) {
  if (last?.estado === "EN_REVISION")
    fail(409, "EVIDENCIA_EN_REVISION", "Ya existe una evidencia en revisión.");
  if (last?.estado === "APROBADA")
    fail(
      409,
      "EVIDENCIA_YA_APROBADA",
      "La actividad ya tiene una evidencia aprobada.",
    );
  return (last?.version ?? 0) + 1;
}
@Injectable()
export class EvidenceService {
  private readonly logger = new Logger(EvidenceService.name);
  constructor(
    private readonly db: PrismaService,
    private readonly events: EventsService,
    private readonly storage: StorageProvider,
    private readonly academic: AcademicClient,
  ) {}
  private emit(
    tx: Tx,
    user: AuthUser,
    eventType: string,
    row: { id: string; aggregateVersion: number },
    data: unknown,
  ) {
    return this.events.publish(tx, {
      eventType,
      aggregateId: row.id,
      aggregateVersion: row.aggregateVersion,
      actorId: user.sub,
      actorRoles: user.roles,
      correlationId: randomUUID(),
      data,
    });
  }
  private async write<T>(operation: (tx: Tx) => Promise<T>): Promise<T> {
    for (let retry = 0; ; retry++) {
      try {
        return await this.db.$transaction(operation, {
          isolationLevel: "Serializable",
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          ["P2034", "P2002"].includes(error.code)
        ) {
          if (retry < 3) continue;
          fail(409, "CONFLICTO", "El recurso cambió. Vuelve a intentarlo.");
        }
        throw error;
      }
    }
  }
  private async cleanup(key: string) {
    await this.storage
      .remove(key)
      .catch(() => this.logger.error("No se pudo limpiar el objeto " + key));
  }
  private async uploaded<T>(
    file: Upload | undefined,
    project: boolean,
    save: (
      tx: Tx,
      key: string,
      info: Awaited<ReturnType<typeof inspect>>,
    ) => Promise<T>,
  ) {
    const info = await inspect(file, project),
      key = randomUUID();
    await this.storage.put(key, file!.buffer, info.tipoMime);
    try {
      return await this.write((tx) => save(tx, key, info));
    } catch (error) {
      await this.cleanup(key);
      throw error;
    }
  }
  private async sign(row: { objeto: string; archivo: Prisma.JsonValue }) {
    const expiraEn = new Date(Date.now() + 300000);
    return {
      url: await this.storage.sign(row.objeto),
      expiraEn,
      nombreOriginal: (row.archivo as { nombreOriginal: string })
        .nombreOriginal,
    };
  }
  private async enrollment(id: string, db: Tx = this.db) {
    return (
      (await db.inscripcionProyectada.findUnique({ where: { id } })) ??
      missing()
    );
  }
  private async coordinator(u: AuthUser, p: string | null) {
    return Boolean(
      u.roles.includes("coordinador") &&
      p &&
      (await this.db.programaProyectado.count({
        where: { id: p, coordinadorIds: { has: u.sub } },
      })),
    );
  }
  private async access(
    u: AuthUser,
    i: InscripcionProyectada,
    sensitive = false,
  ) {
    if (
      u.roles.includes("admin") ||
      (u.roles.includes("postulante") &&
        i.postulanteId === u.sub) ||
      (await this.coordinator(u, i.programaId))
    )
      return;
    if (
      u.roles.includes("tutor") &&
      i.estado === "ACTIVA" &&
      (sensitive
        ? await this.academic.confirm(i.id, u.sub, i.postulanteId)
        : i.tutorId === u.sub)
    )
      return;
    denied();
  }
  private async documentAccess(u: AuthUser, owner: string, sensitive = false) {
    if (
      u.roles.includes("admin") ||
      (u.roles.includes("postulante") && u.sub === owner)
    )
      return;
    const candidates = await this.db.inscripcionProyectada.findMany({
      where: { postulanteId: owner, estado: "ACTIVA" },
    });
    for (const i of candidates)
      if (await this.coordinator(u, i.programaId)) return;
    if (u.roles.includes("tutor")) {
      let unverifiable = false;
      for (const i of candidates) {
        if (!sensitive && i.tutorId === u.sub) return;
        if (sensitive) {
          try {
            if (await this.academic.confirm(i.id, u.sub, owner)) return;
          } catch {
            unverifiable = true;
          }
        }
      }
      if (unverifiable)
        fail(
          403,
          "ASIGNACION_NO_VERIFICABLE",
          "No se pudo confirmar el tutor vigente.",
        );
    }
    denied();
  }
  private page<T>(rows: T[], q: Query) {
    const page = q.page ?? 1,
      size = q.size ?? 20;
    return {
      page,
      size,
      total: rows.length,
      items: rows.slice((page - 1) * size, page * size),
    };
  }
  async documents(u: AuthUser, q: Query) {
    if (!q.postulanteId && !u.roles.includes("postulante"))
      fail(400, "PETICION_INVALIDA", "Indica el postulante.");
    const postulanteId = q.postulanteId ?? u.sub;
    await this.documentAccess(u, postulanteId);
    const rows = await this.db.documentoPersonal.findMany({
      where: { postulanteId, tipo: q.tipo },
      orderBy: [{ cargadoEn: "desc" }, { id: "asc" }],
    });
    return this.page(rows.map(documentBody), q);
  }
  async document(u: AuthUser, id: string, download = false) {
    const row =
      (await this.db.documentoPersonal.findUnique({ where: { id } })) ??
      missing();
    await this.documentAccess(u, row.postulanteId, download);
    return download ? this.sign(row) : documentBody(row);
  }
  async uploadDocument(
    u: AuthUser,
    tipo: string,
    numero: number,
    file?: Upload,
  ) {
    if (
      numero >
      (tipo === "CARTA_RECOMENDACION"
        ? Number(process.env.MAX_CARTAS_RECOMENDACION ?? "3")
        : 1)
    )
      fail(
        422,
        "NUMERO_DOCUMENTO_INVALIDO",
        "El número excede el permitido para el tipo.",
      );
    const where = {
      postulanteId_tipo_numero: { postulanteId: u.sub, tipo, numero },
    };
    const result = await this.uploaded(
      file,
      false,
      async (tx, objeto, archivo) => {
        const previous = await tx.documentoPersonal.findUnique({ where });
        const cargadoEn = new Date();
        const row = await tx.documentoPersonal.upsert({
          where,
          create: {
            ...where.postulanteId_tipo_numero,
            objeto,
            archivo,
            cargadoEn,
          },
          update: {
            objeto,
            archivo,
            cargadoEn,
            aggregateVersion: { increment: 1 },
          },
        });
        await this.emit(tx, u, "documento.cargado.v1", row, {
          documentoId: row.id,
          postulanteId: u.sub,
          tipo,
          nombreArchivo: archivo.nombreOriginal,
          fechaCarga: cargadoEn.toISOString(),
        });
        return { row, previous };
      },
    );
    if (result.previous) await this.cleanup(result.previous.objeto);
    return documentBody(result.row);
  }
  private async uploadContext(
    db: Tx,
    u: AuthUser,
    inscripcionId: string,
    actividadId: string,
  ) {
    const i = await this.enrollment(inscripcionId, db);
    if (i.postulanteId !== u.sub) denied();
    if (i.estado !== "ACTIVA")
      fail(409, "INSCRIPCION_INACTIVA", "La inscripción no está activa.");
    const a = await db.actividadProyectada.findUnique({
      where: { id: actividadId },
    });
    if (!a || a.eliminada || a.cursoId !== i.cursoId) return missing();
    return a;
  }
  async uploadEvidence(
    u: AuthUser,
    inscripcionId: string,
    actividadId: string,
    comentario: string | undefined,
    file?: Upload,
  ) {
    const a = await this.uploadContext(this.db, u, inscripcionId, actividadId);
    return this.uploaded(
      file,
      a.tipo === "PROYECTO",
      async (tx, objeto, archivo) => {
        await this.uploadContext(tx, u, inscripcionId, actividadId);
        const last = await tx.evidencia.findFirst({
          where: { inscripcionId, actividadId },
          orderBy: { version: "desc" },
        });
        const row = await tx.evidencia.create({
          data: {
            inscripcionId,
            actividadId,
            postulanteId: u.sub,
            version: nextVersion(last),
            estado: "EN_REVISION",
            comentarioPostulante: comentario,
            objeto,
            archivo,
            cargadaEn: new Date(),
          },
        });
        await this.emit(tx, u, "evidencia.cargada.v1", row, {
          evidenciaId: row.id,
          inscripcionId,
          actividadId,
          postulanteId: u.sub,
          version: row.version,
          nombreArchivo: archivo.nombreOriginal,
          fechaCarga: row.cargadaEn.toISOString(),
        });
        return view(row);
      },
    );
  }
  async list(u: AuthUser, id: string, q: Query) {
    await this.access(u, await this.enrollment(id));
    const rows = await this.db.evidencia.findMany({
      where: { inscripcionId: id, actividadId: q.actividadId },
      orderBy: [{ version: "desc" }, { id: "asc" }],
    });
    const seen = new Set<string>();
    return this.page(
      rows
        .filter((r) => {
          if ((q.soloUltima ?? true) && seen.has(r.actividadId)) return false;
          seen.add(r.actividadId);
          return !q.estado || q.estado === r.estado;
        })
        .map(view),
      q,
    );
  }
  async detail(u: AuthUser, id: string, download = false) {
    const row =
      (await this.db.evidencia.findUnique({ where: { id } })) ?? missing();
    await this.access(u, await this.enrollment(row.inscripcionId), download);
    if (download) return this.sign(row);
    const versions = await this.db.evidencia.findMany({
      where: { inscripcionId: row.inscripcionId, actividadId: row.actividadId },
      orderBy: { version: "asc" },
    });
    return {
      ...view(row),
      versiones: versions.map(view),
      revisiones: row.revisadoEn
        ? [
            {
              estado: row.estado,
              observacion: row.observacion,
              revisadoPor: row.revisadoPor,
              revisadoEn: row.revisadoEn,
            },
          ]
        : [],
    };
  }
  async review(
    u: AuthUser,
    id: string,
    approved: boolean,
    observation?: string,
  ) {
    const row =
      (await this.db.evidencia.findUnique({ where: { id } })) ?? missing();
    // Revisa el tutor vigente (confirmado con academic, fail closed) o el coordinador del programa.
    const enrollment = await this.db.inscripcionProyectada.findUnique({
      where: { id: row.inscripcionId },
    });
    const byCoordinator =
      enrollment?.estado === "ACTIVA" &&
      (await this.coordinator(u, enrollment.programaId));
    if (
      !byCoordinator &&
      !(
        u.roles.includes("tutor") &&
        (await this.academic.confirm(
          row.inscripcionId,
          u.sub,
          row.postulanteId,
        ))
      )
    )
      denied();
    const observacion = observation?.trim() || null;
    if (!approved && !observacion)
      fail(
        422,
        "OBSERVACION_REQUERIDA",
        "Indica por qué se rechaza la evidencia.",
      );
    return this.write(async (tx) => {
      const estado = approved ? "APROBADA" : "RECHAZADA",
        revisadoEn = new Date();
      const updated = await tx.evidencia.updateMany({
        where: { id, estado: "EN_REVISION" },
        data: {
          estado,
          observacion,
          revisadoPor: u.sub,
          revisadoEn,
          aggregateVersion: { increment: 1 },
        },
      });
      if (!updated.count)
        fail(409, "ESTADO_INVALIDO", "Solo se revisan evidencias en revisión.");
      const e = await tx.evidencia.findUniqueOrThrow({ where: { id } });
      await this.emit(
        tx,
        u,
        approved ? "evidencia.aprobada.v1" : "evidencia.rechazada.v1",
        e,
        {
          evidenciaId: id,
          inscripcionId: e.inscripcionId,
          actividadId: e.actividadId,
          postulanteId: e.postulanteId,
          version: e.version,
          revisadoPor: u.sub,
          fechaRevision: revisadoEn.toISOString(),
          observacion,
        },
      );
      return view(e);
    });
  }
  async pending(u: AuthUser, q: Query) {
    // Tutor: sus asignados. Coordinador: además, las inscripciones de sus programas.
    const programs = u.roles.includes("coordinador")
      ? (
          await this.db.programaProyectado.findMany({
            where: { coordinadorIds: { has: u.sub } },
            select: { id: true },
          })
        ).map((p) => p.id)
      : [];
    const scope = [
      ...(u.roles.includes("tutor") ? [{ tutorId: u.sub }] : []),
      ...(programs.length ? [{ programaId: { in: programs } }] : []),
    ];
    if (!scope.length) return this.page([], q);
    const enrollments = await this.db.inscripcionProyectada.findMany({
      where: {
        OR: scope,
        estado: "ACTIVA",
        id: q.inscripcionId,
        cursoId: q.cursoId,
      },
    });
    const byId = new Map(enrollments.map((i) => [i.id, i]));
    const rows = await this.db.evidencia.findMany({
      where: { estado: "EN_REVISION", inscripcionId: { in: [...byId.keys()] } },
      orderBy: [{ cargadaEn: "asc" }, { id: "asc" }],
    });
    const page = this.page(rows, q);
    const items = await Promise.all(
      page.items.map(async (e) => {
        const a = await this.db.actividadProyectada.findUnique({
          where: { id: e.actividadId },
        });
        return {
          evidenciaId: e.id,
          inscripcionId: e.inscripcionId,
          actividadId: e.actividadId,
          postulanteId: e.postulanteId,
          actividadNombre: a?.nombre,
          cursoId: byId.get(e.inscripcionId)?.cursoId ?? undefined,
          version: e.version,
          cargadaEn: e.cargadaEn,
          diasEsperando: Math.floor(
            (Date.now() - e.cargadaEn.getTime()) / 86400000,
          ),
        };
      }),
    );
    return { ...page, items };
  }
}
