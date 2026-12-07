import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { EventEnvelope, SqlExecutor } from "@sgm/events";
import { Prisma } from "../../generated/client";
import { EventsService } from "../events/events.service";
import {
  calcularAvance,
  evaluarRiesgo,
  PARAMETROS_POR_DEFECTO,
  CLAVES_PARAMETROS,
  Parametros,
  Semaforo,
  Evidencia,
  fechaLimiteEfectiva,
} from "./reglas";
export type Tx = Prisma.TransactionClient;
export type Data = Record<string, unknown>;
export async function projection(tx: Tx, tipo: string, id: string) {
  return (await tx.proyeccion.findUnique({ where: { tipo_id: { tipo, id } } }))
    ?.datos as Data | undefined;
}
const str = (v: unknown) => String(v);
const date = (v: unknown) => new Date(str(v));
const paramsId = "academic";
/** Academic no publica un evento al cambiar parámetros: se vuelven a leer como máximo cada 5 minutos. */
const PARAMS_TTL_MS = 5 * 60_000;
@Injectable()
export class Projections implements OnModuleInit {
  private readonly log = new Logger(Projections.name);
  private paramsReadAt = 0;
  constructor(private readonly events: EventsService) {}
  onModuleInit() {
    // En pruebas de salud RabbitBus se sustituye por un doble sin canal de consumo.
    return this.events.subscribe(
      "academico",
      [
        "inscripcion.creada.v1",
        "inscripcion.cancelada.v1",
        "tutor.asignado.v1",
        "tutor.reasignado.v1",
        "actividad.actualizada.v1",
        "curso.actualizado.v1",
        "plazo.prorrogado.v1",
        "evidencia.cargada.v1",
        "evidencia.aprobada.v1",
        "evidencia.rechazada.v1",
        "programa.coordinadores.actualizados.v1",
        "revision.diaria.solicitada.v1",
        "usuario.registrado.v1",
        "usuario.actualizado.v1",
        "convocatoria.publicada.v1",
      ],
      (event, tx) => this.apply(event, tx),
    );
  }
  async parameters(tx: Tx, refresh = false): Promise<Parametros> {
    if (refresh && process.env.ACADEMIC_URL && process.env.INTERNAL_TOKEN) {
      // También tras un fallo, para no repetir la espera de 2 s en cada evento.
      this.paramsReadAt = Date.now();
      try {
        const res = await fetch(
          new URL("/internal/v1/parametros", process.env.ACADEMIC_URL),
          {
            headers: { "X-Internal-Token": process.env.INTERNAL_TOKEN },
            signal: AbortSignal.timeout(2000),
            redirect: "error",
          },
        );
        if (!res.ok) throw Error("respuesta inválida");
        const body = (await res.json()) as {
          items: { clave: string; valor: string }[];
        };
        const prior =
          ((await projection(tx, "parametros", paramsId)) as unknown as
            Parametros | undefined) ?? PARAMETROS_POR_DEFECTO;
        const p = { ...prior };
        let count = 0;
        for (const [key, code] of Object.entries(CLAVES_PARAMETROS) as [
          keyof Parametros,
          string,
        ][]) {
          const item = body.items.find((i) => i.clave === code);
          if (
            item &&
            item.valor.trim() &&
            Number.isFinite(Number(item.valor)) &&
            Number(item.valor) >= 0
          ) {
            p[key] = Number(item.valor);
            count++;
          }
        }
        if (count) {
          await tx.proyeccion.upsert({
            where: { tipo_id: { tipo: "parametros", id: paramsId } },
            create: {
              tipo: "parametros",
              id: paramsId,
              version: 1,
              datos: p as unknown as Prisma.InputJsonValue,
            },
            update: {
              datos: p as unknown as Prisma.InputJsonValue,
              version: { increment: 1 },
            },
          });
          return p;
        }
      } catch {
        /* Se conserva la última lectura persistida. */
      }
    }
    const cached = await projection(tx, "parametros", paramsId);
    if (!cached && refresh)
      this.log.warn(
        "Academic sin parámetros disponibles. Se usan valores iniciales.",
      );
    return (
      (cached as unknown as Parametros | undefined) ?? PARAMETROS_POR_DEFECTO
    );
  }
  async apply(event: EventEnvelope, raw: SqlExecutor): Promise<void> {
    const tx = raw as Tx,
      d = event.data,
      id = event.aggregateId,
      t = event.eventType,
      v = event.aggregateVersion;
    const types: Record<string, string> = {
      "inscripcion.creada.v1": "inscripcion",
      "inscripcion.cancelada.v1": "cancelacion",
      "tutor.asignado.v1": "tutor",
      "tutor.reasignado.v1": "tutor",
      "actividad.actualizada.v1": "actividad",
      "curso.actualizado.v1": "curso",
      "plazo.prorrogado.v1": "plazo",
      "programa.coordinadores.actualizados.v1": "programa",
      "revision.diaria.solicitada.v1": "revision",
      "usuario.registrado.v1": "usuario",
      "usuario.actualizado.v1": "usuario",
      "convocatoria.publicada.v1": "convocatoria",
      "evidencia.cargada.v1": "carga",
      "evidencia.aprobada.v1": "evidencia",
      "evidencia.rechazada.v1": "evidencia",
    };
    const tipo = types[t];
    if (!tipo) return;
    const expected = t.startsWith("evidencia.")
      ? "evidence-service"
      : tipo === "revision"
        ? "notifications-service"
        : "academic-service";
    if (event.producer !== expected) throw Error("Productor inesperado");
    const data =
      tipo === "evidencia"
        ? {
            ...d,
            estado: t === "evidencia.aprobada.v1" ? "APROBADA" : "RECHAZADA",
          }
        : d;
    const changed =
      await tx.$executeRaw`INSERT INTO "Proyeccion" (tipo,id,datos,version) VALUES (${tipo},${id},${JSON.stringify(data)}::jsonb,${v})
    ON CONFLICT (tipo,id) DO UPDATE SET datos=excluded.datos,version=excluded.version WHERE "Proyeccion".version<excluded.version`;
    if (
      !changed ||
      ["programa", "usuario", "convocatoria", "cancelacion"].includes(tipo)
    )
      return;
    const now = new Date();
    // La llamada HTTP ocurre dentro de la transacción del evento: se limita a la revisión
    // diaria y a una vez cada PARAMS_TTL_MS; el resto usa la copia persistida.
    const p = await this.parameters(
      tx,
      tipo === "revision" || Date.now() - this.paramsReadAt >= PARAMS_TTL_MS,
    );
    const ids =
      tipo === "revision" || tipo === "curso" || tipo === "actividad"
        ? (
            await tx.proyeccion.findMany({
              where: {
                tipo: "inscripcion",
                ...(tipo === "revision"
                  ? {}
                  : {
                      datos: {
                        path: ["cursoId"],
                        equals: tipo === "curso" ? id : str(d.cursoId),
                      },
                    }),
              },
              orderBy: { id: "asc" },
              select: { id: true },
            })
          ).map((i) => i.id)
        : [typeof d.inscripcionId === "string" ? d.inscripcionId : id];
    for (const enrollment of ids)
      await this.calculate(tx, enrollment, now, p, event.correlationId);
  }
  async enrollment(tx: Tx, id: string) {
    const i = await projection(tx, "inscripcion", id);
    if (!i) return;
    const [tutor, cancelled] = await Promise.all([
      projection(tx, "tutor", id),
      projection(tx, "cancelacion", id),
    ]);
    return {
      ...i,
      id,
      fechaInscripcion: i.fechaInscripcion,
      fechaInicioCurso: i.fechaInicioCurso,
      fechaLimite: i.fechaLimite,
      postulanteId: str(i.postulanteId),
      programaId: str(i.programaId),
      cursoId: str(i.cursoId),
      convocatoriaId: str(i.convocatoriaId),
      tutorId: (tutor?.tutorId ?? i.tutorId ?? null) as string | null,
      cancelled: Boolean(cancelled),
    };
  }
  async calculate(
    tx: Tx,
    id: string,
    now = new Date(),
    parameters?: Parametros,
    correlationId?: string,
  ) {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id},0))::text`;
    const i = await this.enrollment(tx, id);
    if (!i || i.cancelled) return;
    const [course, extension, activities, evidence, followups] =
      await Promise.all([
        projection(tx, "curso", i.cursoId),
        projection(tx, "plazo", id),
        tx.proyeccion.findMany({
          where: {
            tipo: "actividad",
            datos: { path: ["cursoId"], equals: i.cursoId },
          },
        }),
        tx.proyeccion.findMany({
          where: {
            tipo: { in: ["evidencia", "carga"] },
            datos: { path: ["inscripcionId"], equals: id },
          },
        }),
        tx.seguimiento.findMany({ where: { postulanteId: i.postulanteId } }),
      ]);
    const activityDates = [
      ...evidence
        .filter((e) => e.tipo === "carga")
        .map((e) => date((e.datos as Data).fechaCarga).getTime()),
      ...followups.flatMap((f) =>
        f.fechaRespuesta ? [f.fechaRespuesta.getTime()] : [],
      ),
    ].filter(Number.isFinite);
    const versions = new Map<string, Evidencia>();
    for (const e of evidence.sort((a, b) => a.version - b.version)) {
      const d = e.datos as Data;
      versions.set(e.id, {
        actividadId: str(d.actividadId),
        version: Number(d.version),
        estado: (d.estado ?? "EN_REVISION") as Evidencia["estado"],
      });
    }
    const input = {
      fechaInscripcion: date(i["fechaInscripcion"]),
      fechaInicioCurso: date(course?.fechaInicio ?? i["fechaInicioCurso"]),
      fechaLimiteEfectiva: fechaLimiteEfectiva(
        date(course?.fechaLimite ?? i["fechaLimite"]),
        extension ? date(extension.fechaLimite) : null,
      ),
      actividades: activities.flatMap((a) => {
        const d = a.datos as Data;
        return d.eliminada
          ? []
          : [
              {
                id: a.id,
                ponderacion: Number(d.ponderacion),
                obligatoria: Boolean(d.obligatoria),
              },
            ];
      }),
      evidencias: [...versions.values()],
      ultimaActividad: activityDates.length
        ? new Date(Math.max(...activityDates))
        : null,
      seguimientos: followups.map((f) => ({
        fechaHora: f.fechaHora,
        requiereRespuesta: f.requiereRespuesta,
        respondidoEn: f.fechaRespuesta,
      })),
    };
    const p = parameters ?? (await this.parameters(tx));
    const a = calcularAvance(input, now, p),
      r = evaluarRiesgo(input, now, p);
    const avance = {
      ...a,
      ultimaActividad: input.ultimaActividad?.toISOString() ?? null,
      fechaLimiteEfectiva: input.fechaLimiteEfectiva.toISOString(),
    };
    const risk = r as unknown as Prisma.InputJsonValue;
    const old = await tx.calculo.findUnique({ where: { id } });
    const previous = old?.riesgo as unknown as Semaforo | undefined;
    const previousAdvance = old?.avance as unknown as typeof avance | undefined;
    const changed =
      !previousAdvance ||
      Object.entries(avance).some(
        ([key, value]) => previousAdvance[key as keyof typeof avance] !== value,
      );
    const levelChanged = r.nivel !== (previous?.nivel ?? "SIN_RIESGO");
    let version = old?.version ?? 0;
    if (changed) {
      const {
        avance,
        avanceEsperado,
        brecha,
        diasRestantes,
        actividadesPendientes,
        estadoProceso,
        aprobado,
      } = a;
      await this.events.publish(tx, {
        eventType: "avance.actualizado.v1",
        aggregateId: id,
        aggregateVersion: ++version,
        correlationId,
        data: {
          inscripcionId: id,
          postulanteId: i.postulanteId,
          avance,
          avanceEsperado,
          brecha,
          diasRestantes,
          actividadesPendientes,
          estadoProceso,
          aprobado,
        },
      });
    }
    if (levelChanged)
      await this.events.publish(tx, {
        eventType: "riesgo.cambiado.v1",
        aggregateId: id,
        aggregateVersion: ++version,
        correlationId,
        data: {
          inscripcionId: id,
          postulanteId: i.postulanteId,
          tutorId: i.tutorId,
          nivelAnterior: previous?.nivel ?? "SIN_RIESGO",
          nivel: r.nivel,
          motivos: r.motivos.map((m) => m.descripcion),
        },
      });
    await tx.calculo.upsert({
      where: { id },
      create: { id, avance, riesgo: risk, version, evaluadoEn: now },
      update: { avance, riesgo: risk, version, evaluadoEn: now },
    });
  }
}
