import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from "@nestjs/common";
import { AuthUser, CurrentUser, Internal, Roles } from "@sgm/auth";
import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  Matches,
  Max,
  Min,
} from "class-validator";
import { PrismaService } from "../prisma/prisma.service";
import { Prisma } from "../../generated/client";
import { Notifications } from "./notifications";
import { day } from "./recurrence";
const roles = ["admin", "coordinador", "tutor", "postulante"] as const;
class Page {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) size?: number;
}
class NoticeQuery extends Page {
  @IsOptional()
  @Transform(({ value }) =>
    value === "true" ? true : value === "false" ? false : value,
  )
  @IsBoolean()
  leida?: boolean;
}
class MailQuery extends Page {
  @IsOptional() @IsIn(["PENDING", "SENDING", "SENT", "FAILED"]) estado?: string;
  @IsOptional()
  @IsIn([
    "REGISTRO",
    "INSCRIPCION",
    "CARGA_DOCUMENTACION",
    "EVIDENCIA_APROBADA",
    "EVIDENCIA_RECHAZADA",
    "RECORDATORIO_VENCIMIENTO",
    "RIESGO_ALTO",
    "RESPUESTA_CONSULTA",
  ])
  tipo?: string;
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  desde?: string;
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  hasta?: string;
}
class ReviewBody {
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fecha?: string;
  @IsOptional() @IsIn(["CRON", "SQS", "MANUAL", "ARRANQUE"]) origen?: string;
}
const paging = (q: Page) => ({
  skip: ((q.page ?? 1) - 1) * (q.size ?? 20),
  take: q.size ?? 20,
});
const response = <T>(q: Page, items: T[], total: number) => ({
  items,
  total,
  page: q.page ?? 1,
  size: q.size ?? 20,
});
const notice = {
  id: true,
  tipo: true,
  titulo: true,
  mensaje: true,
  inscripcionId: true,
  leida: true,
  creadaEn: true,
  leidaEn: true,
} as const;
@Controller()
export class NotificationsController {
  constructor(
    private readonly db: PrismaService,
    private readonly service: Notifications,
  ) {}
  @Get("me/notificaciones")
  @Roles(...roles)
  async list(@CurrentUser() u: AuthUser, @Query() q: NoticeQuery) {
    const where = { destinatarioId: u.sub, leida: q.leida };
    const [items, total] = await this.db.$transaction([
      this.db.notificacion.findMany({
        where,
        select: notice,
        ...paging(q),
        orderBy: [{ creadaEn: "desc" }, { id: "asc" }],
      }),
      this.db.notificacion.count({ where }),
    ]);
    return response(q, items, total);
  }
  @Get("me/notificaciones/no-leidas")
  @Roles(...roles)
  async count(@CurrentUser() u: AuthUser) {
    return {
      noLeidas: await this.db.notificacion.count({
        where: { destinatarioId: u.sub, leida: false },
      }),
    };
  }
  @Post("me/notificaciones/lectura")
  @HttpCode(204)
  @Roles(...roles)
  async readAll(@CurrentUser() u: AuthUser) {
    await this.db.notificacion.updateMany({
      where: { destinatarioId: u.sub, leida: false },
      data: { leida: true, leidaEn: new Date() },
    });
  }
  @Post("me/notificaciones/:notificacionId/lectura")
  @HttpCode(200)
  @Roles(...roles)
  async read(
    @CurrentUser() u: AuthUser,
    @Param("notificacionId", ParseUUIDPipe) id: string,
  ) {
    const where = { id, destinatarioId: u.sub };
    await this.db.notificacion.updateMany({
      where: { ...where, leida: false },
      data: { leida: true, leidaEn: new Date() },
    });
    const item = await this.db.notificacion.findFirst({
      where,
      select: notice,
    });
    if (!item) throw new NotFoundException("Notificación no encontrada.");
    return item;
  }
  @Post("internal/v1/revision-diaria")
  @HttpCode(202)
  @Internal()
  review(@Body() body: ReviewBody) {
    return this.service.review(body?.fecha ?? day(), body?.origen ?? "CRON");
  }
  @Get("postulantes/:postulanteId/correos")
  @Roles("admin", "tutor", "coordinador")
  async mails(
    @CurrentUser() user: AuthUser,
    @Param("postulanteId", ParseUUIDPipe) postulanteId: string,
    @Query() q: MailQuery,
  ) {
    if (q.desde && q.hasta && new Date(q.desde) > new Date(q.hasta))
      throw new BadRequestException("Rango de fechas inválido.");
    const notificacion: Prisma.NotificacionWhereInput = {
      postulanteId,
      tipo: q.tipo,
    };
    if (!user.roles.includes("admin")) {
      const enrollments = await this.db.proyeccion.findMany({
        where: {
          tipo: "inscripcion",
          datos: { path: ["postulanteId"], equals: postulanteId },
        },
      });
      const rows = await this.db.proyeccion.findMany({
        where: {
          OR: [
            {
              tipo: { in: ["tutor", "cancelacion"] },
              id: { in: enrollments.map((i) => i.id) },
            },
            { tipo: "programa" },
          ],
        },
      });
      const owned = enrollments.filter((i) => {
        const e = i.datos as { programaId: string; tutorId?: string };
        const tutor = rows.find((r) => r.tipo === "tutor" && r.id === i.id);
        const cancelled = rows.some(
          (r) => r.tipo === "cancelacion" && r.id === i.id,
        );
        const program = rows.find(
          (r) => r.tipo === "programa" && r.id === e.programaId,
        )?.datos as { coordinadorIds?: string[] } | undefined;
        return (
          (!cancelled &&
            user.roles.includes("tutor") &&
            (tutor
              ? (tutor.datos as { tutorId: string }).tutorId
              : e.tutorId) === user.sub) ||
          (user.roles.includes("coordinador") &&
            program?.coordinadorIds?.includes(user.sub))
        );
      });
      if (!owned.length)
        throw new ForbiddenException(
          "El postulante no está asignado a tus programas o tutoría.",
        );
      notificacion.OR = [
        { inscripcionId: { in: owned.map((i) => i.id) } },
        { inscripcionId: null, programaId: null },
      ];
    } else if (
      !(await this.db.proyeccion.count({
        where: { id: postulanteId, tipo: { in: ["usuario", "postulante"] } },
      })) &&
      !(await this.db.notificacion.count({ where: { postulanteId } }))
    )
      throw new NotFoundException("Postulante no encontrado.");
    const where = {
      estado: q.estado,
      notificacion,
      creadoEn: {
        gte: q.desde ? new Date(q.desde) : undefined,
        lte: q.hasta ? new Date(q.hasta) : undefined,
      },
    };
    const [rows, total] = await this.db.$transaction([
      this.db.correo.findMany({
        where,
        include: { notificacion: true },
        ...paging(q),
        orderBy: [{ creadoEn: "desc" }, { id: "asc" }],
      }),
      this.db.correo.count({ where }),
    ]);
    return response(
      q,
      rows.map(({ notificacion: n, version: _v, siguiente: _s, ...r }) => ({
        ...r,
        destinatarioId: n.destinatarioId,
        tipo: n.tipo,
        asunto: n.titulo,
        inscripcionId: n.inscripcionId,
      })),
      total,
    );
  }
}
