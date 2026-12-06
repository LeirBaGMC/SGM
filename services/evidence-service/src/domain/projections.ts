import { Injectable, OnModuleInit } from "@nestjs/common";
import { EventEnvelope, SqlExecutor } from "@sgm/events";
import { Prisma } from "../../generated/client";
import { EventsService } from "../events/events.service";
@Injectable()
export class Projections implements OnModuleInit {
  constructor(private readonly events: EventsService) {}
  onModuleInit() {
    return this.events.subscribe(
      "academic",
      [
        "inscripcion.creada.v1",
        "inscripcion.cancelada.v1",
        "tutor.asignado.v1",
        "tutor.reasignado.v1",
        "actividad.actualizada.v1",
        "programa.coordinadores.actualizados.v1",
      ],
      (e, tx) => this.apply(e, tx),
    );
  }
  async apply(e: EventEnvelope, tx: SqlExecutor) {
    if (e.producer !== "academic-service")
      throw new Error("Productor inválido");
    const d = e.data as Record<string, unknown>;
    const v = e.aggregateVersion,
      id = e.aggregateId;
    const db = tx as Prisma.TransactionClient;
    if (e.eventType === "actividad.actualizada.v1") {
      if (d.actividadId !== id) throw new Error("Agregado inválido");
      await db.$executeRaw`INSERT INTO "ActividadProyectada" (id,"cursoId",nombre,tipo,eliminada,version)
        VALUES (${id}::uuid,${d.cursoId as string}::uuid,${d.nombre as string},${d.tipo as string},${d.eliminada as boolean},${v})
        ON CONFLICT (id) DO UPDATE SET "cursoId"=excluded."cursoId",nombre=excluded.nombre,tipo=excluded.tipo,
          eliminada=excluded.eliminada,version=excluded.version WHERE "ActividadProyectada".version < excluded.version`;
    } else if (e.eventType === "programa.coordinadores.actualizados.v1") {
      if (d.programaId !== id || !Array.isArray(d.coordinadorIds))
        throw new Error("Programa inválido");
      await db.$executeRaw`INSERT INTO "ProgramaProyectado" (id,"coordinadorIds",version)
        VALUES (${id}::uuid,${d.coordinadorIds}::uuid[],${v})
        ON CONFLICT (id) DO UPDATE SET "coordinadorIds"=excluded."coordinadorIds",version=excluded.version
        WHERE "ProgramaProyectado".version < excluded.version`;
    } else {
      if (d.inscripcionId !== id) throw new Error("Inscripción inválida");
      const created = e.eventType === "inscripcion.creada.v1";
      const cancelled = e.eventType === "inscripcion.cancelada.v1";
      const state = created ? "ACTIVA" : cancelled ? "CANCELADA" : null;
      // Los eventos son parciales: la creación tardía rellena datos sin revertir tutor ni estado.
      await db.$executeRaw`INSERT INTO "InscripcionProyectada" AS i
        (id,"postulanteId","programaId","cursoId","tutorId",estado,version,"tutorVersion","estadoVersion")
        VALUES (${id}::uuid,${d.postulanteId as string}::uuid,${created ? (d.programaId as string) : null}::uuid,
          ${created ? (d.cursoId as string) : null}::uuid,${cancelled ? null : (d.tutorId as string | null)}::uuid,
          ${state},${v},${cancelled ? 0 : v},${state ? v : 0})
        ON CONFLICT (id) DO UPDATE SET
          "programaId"=coalesce(i."programaId",excluded."programaId"),
          "cursoId"=coalesce(i."cursoId",excluded."cursoId"),
          "tutorId"=CASE WHEN excluded."tutorVersion">i."tutorVersion" THEN excluded."tutorId" ELSE i."tutorId" END,
          estado=CASE WHEN excluded."estadoVersion">i."estadoVersion" THEN excluded.estado ELSE i.estado END,
          version=greatest(i.version,excluded.version),
          "tutorVersion"=greatest(i."tutorVersion",excluded."tutorVersion"),
          "estadoVersion"=greatest(i."estadoVersion",excluded."estadoVersion")
        WHERE i."postulanteId"=excluded."postulanteId"`;
    }
  }
}
