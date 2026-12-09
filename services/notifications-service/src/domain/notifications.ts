import { Injectable, OnModuleInit } from "@nestjs/common";
import { EventEnvelope, SqlExecutor } from "@sgm/events";
import { Prisma } from "../../generated/client";
import { PrismaService } from "../prisma/prisma.service";
import { EventsService } from "../events/events.service";
import { day, remaining, threshold } from "./recurrence";
type Tx = Prisma.TransactionClient;
type Data = Record<string, string | number | boolean | string[] | null>;
const notices: Record<string, [string, string]> = {
  "postulante.registrado.v1": ["REGISTRO", "Registro completado"],
  "inscripcion.creada.v1": ["INSCRIPCION", "Inscripción registrada"],
  "documento.cargado.v1": ["CARGA_DOCUMENTACION", "Documento cargado"],
  "evidencia.cargada.v1": ["CARGA_DOCUMENTACION", "Evidencia recibida"],
  "evidencia.aprobada.v1": ["EVIDENCIA_APROBADA", "Evidencia aprobada"],
  "evidencia.rechazada.v1": ["EVIDENCIA_RECHAZADA", "Evidencia rechazada"],
  "riesgo.cambiado.v1": ["RIESGO_ALTO", "Postulante en riesgo alto"],
  "faq.aprobada.v1": ["RESPUESTA_CONSULTA", "Respuesta a tu consulta"],
};
export function queue(
  tx: Tx,
  input: Prisma.NotificacionUncheckedCreateInput,
  diasRestantes?: number,
) {
  return tx.notificacion.upsert({
    where: {
      origen_destinatarioId: {
        origen: input.origen,
        destinatarioId: input.destinatarioId,
      },
    },
    update: {},
    create: { ...input, correo: { create: { diasRestantes } } },
  });
}
export async function project(
  tx: Tx,
  tipo: string,
  id: string,
  v: number,
  d: Data,
) {
  return tx.$executeRaw`INSERT INTO "Proyeccion" (tipo,id,version,datos) VALUES (${tipo},${id}::uuid,${v},${JSON.stringify(d)}::jsonb)
  ON CONFLICT (tipo,id) DO UPDATE SET version=excluded.version, datos=excluded.datos WHERE "Proyeccion".version < excluded.version`;
}
@Injectable()
export class Notifications implements OnModuleInit {
  constructor(
    private readonly db: PrismaService,
    private readonly events: EventsService,
  ) {}
  onModuleInit() {
    return this.events.subscribe(
      "proyecciones",
      [
        ...Object.keys(notices),
        "usuario.registrado.v1",
        "usuario.actualizado.v1",
        "programa.coordinadores.actualizados.v1",
        "inscripcion.cancelada.v1",
        "tutor.asignado.v1",
        "tutor.reasignado.v1",
        "actividad.actualizada.v1",
        "plazo.prorrogado.v1",
        "avance.actualizado.v1",
        "revision.diaria.solicitada.v1",
      ],
      (e, tx) => this.consume(e, tx),
    );
  }
  async consume(e: EventEnvelope, raw: SqlExecutor) {
    const tx = raw as Tx,
      d = e.data as Data,
      id = e.aggregateId,
      v = e.aggregateVersion,
      t = e.eventType;
    let accepted = 1;
    if (t === "usuario.registrado.v1" || t === "usuario.actualizado.v1")
      accepted = await project(tx, "usuario", id, v, d);
    if (t === "postulante.registrado.v1")
      accepted = await project(tx, "postulante", id, v, d);
    if (t === "inscripcion.creada.v1")
      accepted = await project(tx, "inscripcion", id, v, d);
    if (t === "inscripcion.cancelada.v1")
      await project(tx, "cancelacion", id, v, d);
    if (t.startsWith("tutor.")) await project(tx, "tutor", id, v, d);
    if (t === "plazo.prorrogado.v1") await project(tx, "plazo", id, v, d);
    if (t === "actividad.actualizada.v1")
      await project(tx, "actividad", id, v, d);
    if (t === "programa.coordinadores.actualizados.v1")
      await project(tx, "programa", id, v, d);
    if (t.startsWith("evidencia."))
      accepted = await project(tx, "evidencia", id, v, {
        ...d,
        aprobada: t === "evidencia.aprobada.v1",
      });
    if (t === "riesgo.cambiado.v1")
      accepted = await project(tx, "riesgo", id, v, d);
    if (!accepted || !notices[t]) return;
    if (
      t === "riesgo.cambiado.v1" &&
      (d.nivel !== "ALTO" || d.nivelAnterior === "ALTO")
    )
      return;
    const postulanteId = d.postulanteId as string;
    const destinatarioId =
      t === "riesgo.cambiado.v1" ? (d.tutorId as string) : postulanteId;
    if (!destinatarioId || !postulanteId) return;
    const [tipo, titulo] = notices[t];
    const inscripcionId =
      typeof d.inscripcionId === "string" ? d.inscripcionId : null;
    const enrollment = inscripcionId
      ? await tx.proyeccion.findUnique({
          where: { tipo_id: { tipo: "inscripcion", id: inscripcionId } },
        })
      : null;
    const programaId = (d.programaId ??
      (enrollment?.datos as Data | null)?.programaId ??
      null) as string | null;
    const mensaje =
      t === "evidencia.rechazada.v1"
        ? titulo + ": " + String(d.observacion ?? "")
        : titulo + ".";
    await queue(tx, {
      origen: e.eventId,
      destinatarioId,
      postulanteId,
      tipo,
      titulo,
      mensaje,
      inscripcionId,
      programaId,
    });
  }
  async review(fecha = day(), origen = "CRON") {
    return this.db.$transaction(
      async (tx) => {
        const id = crypto.randomUUID();
        const inserted = await tx.revisionDiaria.createMany({
          data: { fecha, id },
          skipDuplicates: true,
        });
        if (!inserted.count)
          return {
            solicitudId: (
              await tx.revisionDiaria.findUniqueOrThrow({ where: { fecha } })
            ).id,
            estado: "YA_EJECUTADA",
          };
        const entries = await tx.proyeccion.findMany({
          where: {
            tipo: {
              in: [
                "inscripcion",
                "cancelacion",
                "plazo",
                "actividad",
                "evidencia",
              ],
            },
          },
        });
        const cancelled = new Set(
          entries.filter((x) => x.tipo === "cancelacion").map((x) => x.id),
        );
        const deadlines = new Map(
          entries
            .filter((x) => x.tipo === "plazo")
            .map((x) => [x.id, (x.datos as Data).fechaLimite]),
        );
        const approved = new Set(
          entries
            .filter((x) => x.tipo === "evidencia" && (x.datos as Data).aprobada)
            .map((x) => {
              const d = x.datos as Data;
              return d.inscripcionId + ":" + d.actividadId;
            }),
        );
        const activities = entries.filter(
          (x) => x.tipo === "actividad" && !(x.datos as Data).eliminada,
        );
        for (const i of entries.filter(
          (x) => x.tipo === "inscripcion" && !cancelled.has(x.id),
        )) {
          const d = i.datos as Data,
            prorroga = deadlines.get(i.id);
          /* Cada actividad avisa según su propia fecha límite. Una prórroga extiende todo el
             plazo del postulante, y siempre es posterior a la fecha de cada actividad. */
          const groups = new Map<number, string[]>();
          for (const a of activities.filter(
            (x) =>
              (x.datos as Data).cursoId === d.cursoId &&
              !approved.has(i.id + ":" + x.id),
          )) {
            const fechaLimiteEfectiva = new Date(
              String(prorroga ?? (a.datos as Data).fechaLimite ?? d.fechaLimite),
            );
            const days = remaining(fecha, fechaLimiteEfectiva),
              umbral = threshold(days);
            if (umbral === undefined) continue;
            const created = await tx.recordatorio.createMany({
              data: {
                inscripcionId: i.id,
                actividadId: a.id,
                umbral,
                fechaLimiteEfectiva,
              },
              skipDuplicates: true,
            });
            if (!created.count) continue;
            groups.set(days, [
              ...(groups.get(days) ?? []),
              String((a.datos as Data).nombre),
            ]);
          }
          for (const [days, names] of [...groups].sort(
            ([a], [b]) => a - b,
          ))
            await queue(
              tx,
              {
                origen: id + ":" + i.id + ":" + days,
                destinatarioId: String(d.postulanteId),
                postulanteId: String(d.postulanteId),
                inscripcionId: i.id,
                programaId: String(d.programaId),
                tipo: "RECORDATORIO_VENCIMIENTO",
                titulo: "Recordatorio de vencimiento",
                mensaje: `Te quedan ${days} ${days === 1 ? "día" : "días"}. Actividades pendientes: ${names.join(", ")}.`,
              },
              days,
            );
        }
        await this.events.publish(tx, {
          eventType: "revision.diaria.solicitada.v1",
          aggregateId: fecha,
          aggregateVersion: 1,
          data: { fecha, origen: origen.toLowerCase() },
        });
        return { solicitudId: id, estado: "ACEPTADA" };
      },
      { timeout: 30000 },
    );
  }
}
