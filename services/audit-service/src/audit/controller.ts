import {
  BadRequestException, Controller, ForbiddenException, Get, NotFoundException, Param, Query,
} from '@nestjs/common';
import { AuthUser, CurrentUser, Roles } from '@sgm/auth';
import { Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { HISTORY_TYPES, ID_PATTERN } from './recorder';

const BAD_REQUEST = { code: 'PETICION_INVALIDA' };
const NOT_FOUND = { code: 'NO_ENCONTRADO' };

class PageQuery {
  @IsOptional() @IsISO8601({ strict: true }) @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/) desde?: string;
  @IsOptional() @IsISO8601({ strict: true }) @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/) hasta?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(Math.floor(Number.MAX_SAFE_INTEGER / 100)) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) size = 20;

  period() {
    const gte = this.desde ? new Date(this.desde) : undefined;
    const lte = this.hasta ? new Date(this.hasta) : undefined;
    if (gte && lte && gte > lte) throw new BadRequestException(BAD_REQUEST);
    return { gte, lte };
  }
}

class AuditQuery extends PageQuery {
  @IsOptional() @IsString() actorId?: string;
  @IsOptional() @IsString() entidad?: string;
  @IsOptional() @Matches(ID_PATTERN) recursoId?: string;
  @IsOptional() @IsString() operacion?: string;
  @IsOptional() @IsString() tipoEvento?: string;
  @IsOptional() @Matches(ID_PATTERN) postulanteId?: string;
  @IsOptional() @IsIn(['EXITO', 'FALLO']) resultado?: string;
}

class HistoryQuery extends PageQuery {
  @IsOptional() @Matches(ID_PATTERN) inscripcionId?: string;
  @IsOptional() @IsIn(HISTORY_TYPES) tipo?: string;
  @IsIn(['asc', 'desc']) orden: 'asc' | 'desc' = 'asc';
}

const auditFields = {
  id: true, tipoEvento: true, actorId: true, actorRol: true, operacion: true, recurso: true,
  recursoId: true, postulanteId: true, resultado: true, ocurridoEn: true, correlationId: true,
} as const;

function auditResponse(row: Prisma.RegistroAuditoriaGetPayload<{ select: typeof auditFields }>) {
  return { ...row, eventId: row.id };
}

function pathId(value: string): string {
  if (!ID_PATTERN.test(value)) throw new BadRequestException(BAD_REQUEST);
  return value.toLowerCase();
}

@Controller()
export class AuditController {
  constructor(private readonly db: PrismaService) {}

  @Get('bitacora')
  @Roles('admin', 'coordinador')
  async list(@Query() query: AuditQuery) {
    const { actorId, entidad, recursoId, operacion, tipoEvento, postulanteId, resultado, page, size } = query;
    const where: Prisma.RegistroAuditoriaWhereInput = {
      actorId, recurso: entidad, recursoId, operacion, tipoEvento, postulanteId, resultado, ocurridoEn: query.period(),
    };
    const [total, rows] = await this.db.$transaction([
      this.db.registroAuditoria.count({ where }),
      this.db.registroAuditoria.findMany({
        where, select: auditFields, orderBy: [{ ocurridoEn: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * size, take: size,
      }),
    ], { isolationLevel: 'RepeatableRead' });
    return { page, size, total, items: rows.map(auditResponse) };
  }

  @Get('bitacora/:registroId')
  @Roles('admin', 'coordinador')
  async get(@Param('registroId') key: string) {
    const row = await this.db.registroAuditoria.findUnique({ where: { id: pathId(key) }, select: auditFields });
    if (!row) throw new NotFoundException(NOT_FOUND);
    return auditResponse(row);
  }

  @Get('postulantes/:postulanteId/historial')
  @Roles('admin', 'coordinador', 'tutor')
  async history(@CurrentUser() user: AuthUser, @Param('postulanteId') key: string, @Query() query: HistoryQuery) {
    const postulanteId = pathId(key);
    const { page, size, orden } = query;
    const ocurridoEn = query.period();
    return this.db.$transaction(async (tx) => {
      const enrollments = await tx.inscripcionAuditoria.findMany({ where: { postulanteId } });
      if (!enrollments.length && !await tx.postulanteAuditoria.findUnique({ where: { id: postulanteId } })
        && !await tx.registroAuditoria.findFirst({ where: { postulanteId }, select: { id: true } })) {
        throw new NotFoundException(NOT_FOUND);
      }
      const admin = user.roles.includes('admin');
      const sub = user.sub.toLowerCase();
      const programs = user.roles.includes('coordinador') && !admin
        ? await tx.programaAuditoria.findMany({ where: { coordinadorIds: { has: sub } }, select: { id: true } })
        : [];
      const allowedPrograms = new Set(programs.map(({ id }) => id));
      const allowed = enrollments.filter(({ tutorId, programaId }) =>
        admin || (user.roles.includes('tutor') && tutorId === sub) || (programaId && allowedPrograms.has(programaId)));
      if (!admin && !allowed.length) throw new ForbiddenException({ code: 'ACCESO_DENEGADO' });

      const enrollment = query.inscripcionId?.toLowerCase();
      if (enrollment && !allowed.some(({ id }) => id === enrollment)) {
        throw new NotFoundException(NOT_FOUND);
      }

      const where: Prisma.RegistroAuditoriaWhereInput = {
        postulanteId, ocurridoEn, tipoHistorial: query.tipo ?? { not: null },
      };
      if (enrollment) where.inscripcionId = enrollment;
      else if (!admin) {
        where.OR = [{ inscripcionId: { in: allowed.map(({ id }) => id) } }];
        // Los eventos sin inscripción explícita solo son visibles si el lector abarca todo el historial.
        if (allowed.length === enrollments.length) where.OR.push({ inscripcionId: null });
      }

      const total = await tx.registroAuditoria.count({ where });
      const rows = await tx.registroAuditoria.findMany({
        where, orderBy: [{ ocurridoEn: orden }, { id: orden }], skip: (page - 1) * size, take: size,
        select: {
          id: true, ocurridoEn: true, tipoHistorial: true, descripcion: true, tipoContacto: true,
          actorId: true, inscripcionId: true, recursoId: true, tipoEvento: true,
        },
      });
      return {
        page, size, total, items: rows.map((row) => ({
          id: row.id, fecha: row.ocurridoEn, tipo: row.tipoHistorial, descripcion: row.descripcion,
          ...(row.tipoContacto ? { tipoContacto: row.tipoContacto } : {}),
          actorId: row.actorId, inscripcionId: row.inscripcionId, recursoId: row.recursoId, tipoEvento: row.tipoEvento,
        })),
      };
    }, { isolationLevel: 'RepeatableRead' });
  }
}
