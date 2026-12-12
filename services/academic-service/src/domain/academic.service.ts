import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { AuthUser, Rol } from "@sgm/auth";
import { randomUUID } from "node:crypto";
import {
  Prisma,
  Usuario,
  Curso,
  Actividad,
  Inscripcion,
} from "../../generated/client";
import { PrismaService } from "../prisma/prisma.service";
import { EventsService } from "../events/events.service";
import { IdentityProvider } from "./identity.provider";
import * as D from "./academic.dto";
import {
  conflict,
  invalid,
  requireEnrollmentProfile,
  validateDates,
  validateIdentification,
  validateParameter,
  validateWeights,
} from "./rules";

type Tx = Prisma.TransactionClient;
type Page = { page?: number; size?: number };
const summary = {
  id: true,
  nombres: true,
  apellidos: true,
  email: true,
} as const;
const programInclude = {
  coordinadores: { include: { usuario: { select: summary } } },
} as const;
const applicationInclude = {
  programa: true,
  postulante: { select: summary },
  asignacion: { include: { inscripcion: true } },
} as const;
const consentText = {
  version: "demo-2026-12-01",
  texto:
    "Autorizo el tratamiento de mis datos para gestionar mi postulación, inscripción y seguimiento académico. Puedo revocar mi consentimiento y ejercer mis derechos sobre mis datos ante la institución.",
  vigenteDesde: "2026-12-01T00:00:00.000Z",
  pendienteRevisionLegal: true,
};
const paging = (q: Page) => ({
  skip: ((q.page ?? 1) - 1) * (q.size ?? 20),
  take: q.size ?? 20,
});
const pageResult = <T>(items: T[], total: number, q: Page) => ({
  items,
  total,
  page: q.page ?? 1,
  size: q.size ?? 20,
});
function found<T>(value: T | null): T {
  if (!value) throw new NotFoundException("No se encontró el recurso.");
  return value;
}
const publicUser = ({
  username: _username,
  version: _version,
  ...user
}: Usuario) => user;
const programView = (
  p: Prisma.ProgramaGetPayload<{ include: typeof programInclude }>,
) => ({ ...p, coordinadores: p.coordinadores.map((c) => c.usuario) });
const applicationView = (
  p: Prisma.PostulacionGetPayload<{ include: typeof applicationInclude }>,
) => ({
  id: p.id,
  postulanteId: p.postulanteId,
  postulante: p.postulante,
  programaId: p.programaId,
  programaNombre: p.programa.nombre,
  creadaEn: p.creadaEn,
  asignacion: p.asignacion ? assignmentView(p.asignacion) : null,
});
const assignmentView = (
  a: Prisma.AsignacionGetPayload<{ include: { inscripcion: true } }>,
) => {
  const { inscripcion, ...rest } = a;
  return { ...rest, inscripcionId: inscripcion?.id ?? null };
};

@Injectable()
export class AcademicService {
  constructor(
    private readonly db: PrismaService,
    private readonly events: EventsService,
    private readonly identity: IdentityProvider,
  ) {}

  /** Serializable evita carreras entre cupos, bloqueos, asignaciones y versiones. */
  private async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.db.$transaction(fn, {
          isolationLevel: "Serializable",
          timeout: 15000,
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
          if (error.code === "P2034" && attempt < 3) continue;
          if (error.code === "P2002")
            conflict("RECURSO_DUPLICADO", "El recurso ya existe.");
          if (error.code === "P2025")
            throw new NotFoundException("No se encontró el recurso.");
          if (error.code === "P2034")
            conflict(
              "CAMBIO_CONCURRENTE",
              "El recurso cambió; vuelve a intentarlo.",
            );
        }
        throw error;
      }
    }
  }

  private async active(user: AuthUser, tx: Tx = this.db): Promise<Usuario> {
    const local = found(
      await tx.usuario.findUnique({ where: { id: user.sub } }),
    );
    if (!local.activo)
      throw new ForbiddenException("El usuario está desactivado.");
    if (user.roles.some((role) => !local.roles.includes(role)))
      throw new ForbiddenException("Los roles cambiaron. Renueva tu sesión.");
    return local;
  }

  private async manager(
    user: AuthUser,
    programId: string,
    tx: Tx = this.db,
  ): Promise<void> {
    await this.active(user, tx);
    found(await tx.programa.findUnique({ where: { id: programId } }));
    if (user.roles.includes("admin")) return;
    if (
      user.roles.includes("coordinador") &&
      (await tx.coordinadorPrograma.findUnique({
        where: {
          programaId_usuarioId: { programaId: programId, usuarioId: user.sub },
        },
      }))
    )
      return;
    throw new ForbiddenException("Solo puedes gestionar tus programas.");
  }

  private async admin(user: AuthUser, tx: Tx = this.db): Promise<void> {
    await this.active(user, tx);
    if (!user.roles.includes("admin")) throw new ForbiddenException();
  }

  private emit(
    tx: Tx,
    user: AuthUser,
    eventType: string,
    entity: { id: string; version: number },
    data: unknown,
  ) {
    return this.events.publish(tx, {
      eventType,
      aggregateId: entity.id,
      aggregateVersion: entity.version,
      actorId: user.sub,
      actorRoles: user.roles,
      correlationId: randomUUID(),
      data,
    });
  }

  async obtenerMe(user: AuthUser) {
    let local = await this.db.usuario.findUnique({ where: { id: user.sub } });
    if (!local) {
      const profile = await this.identity.profile(user);
      local = await this.transaction(async (tx) => {
        const existing = await tx.usuario.findUnique({
          where: { id: user.sub },
        });
        if (existing) return existing;
        const created = await tx.usuario.create({
          data: {
            id: user.sub,
            username: user.username,
            ...profile,
            roles: user.roles,
          },
        });
        // Todos los roles: da a los demás servicios el contacto (p. ej. el correo del tutor).
        await this.emit(tx, user, "usuario.registrado.v1", created, {
          usuarioId: created.id,
          email: created.email,
          nombres: created.nombres,
          apellidos: created.apellidos,
          roles: created.roles,
        });
        if (user.roles.includes("postulante"))
          await this.emit(tx, user, "postulante.registrado.v1", created, {
            postulanteId: created.id,
            nombres: created.nombres,
            apellidos: created.apellidos,
            email: created.email,
            perfilCompleto: false,
          });
        return created;
      });
    }
    await this.active(user);
    return this.meView(user);
  }

  private async meView(user: AuthUser, tx: Tx = this.db) {
    const local = await this.active(user, tx);
    const p = await tx.perfilPostulante.findUnique({
      where: { usuarioId: user.sub },
    });
    const perfil = p
      ? {
          tipoIdentificacion: p.tipoIdentificacion,
          numeroIdentificacion: p.numeroIdentificacion,
          ...(p.fechaNacimiento
            ? { fechaNacimiento: p.fechaNacimiento.toISOString().slice(0, 10) }
            : {}),
          ...(p.tituloTercerNivel !== null
            ? { tituloTercerNivel: p.tituloTercerNivel }
            : {}),
          ...(p.institucionTitulo !== null
            ? { institucionTitulo: p.institucionTitulo }
            : {}),
          ...(p.aniosExperiencia !== null
            ? { aniosExperiencia: p.aniosExperiencia }
            : {}),
          ...(p.ciudad !== null ? { ciudad: p.ciudad } : {}),
          ...(p.telefono !== null ? { telefono: p.telefono } : {}),
        }
      : null;
    return {
      usuario: publicUser(local),
      perfil,
      consentimiento: await this.consent(user.sub, tx),
    };
  }

  private async consent(id: string, tx: Tx = this.db) {
    const latest = await tx.consentimiento.findFirst({
      where: { usuarioId: id },
      orderBy: [{ aceptadoEn: "desc" }, { id: "desc" }],
    });
    const vigente = Boolean(
      latest && latest.version === consentText.version && !latest.revocadoEn,
    );
    return {
      vigente,
      requiereAceptacion: !vigente,
      version: latest?.version ?? null,
      aceptadoEn: latest?.aceptadoEn ?? null,
      revocadoEn: latest?.revocadoEn ?? null,
    };
  }

  private async publishUserUpdate(
    tx: Tx,
    actor: AuthUser,
    before: Usuario,
    after: Usuario,
  ) {
    const rolesChanged =
      before.roles.length !== after.roles.length ||
      before.roles.some((role) => !after.roles.includes(role));
    if (
      before.email === after.email &&
      before.nombres === after.nombres &&
      before.apellidos === after.apellidos &&
      !rolesChanged
    )
      return;
    await this.emit(tx, actor, "usuario.actualizado.v1", after, {
      usuarioId: after.id,
      email: after.email,
      nombres: after.nombres,
      apellidos: after.apellidos,
      roles: after.roles,
    });
  }

  async completarPerfil(user: AuthUser, body: D.ActualizarPerfilDto) {
    validateIdentification(
      body.perfil.tipoIdentificacion,
      body.perfil.numeroIdentificacion,
    );
    return this.transaction(async (tx) => {
      const old = await this.active(user, tx);
      if (!(await this.consent(user.sub, tx)).vigente)
        conflict(
          "CONSENTIMIENTO_REQUERIDO",
          "Acepta el consentimiento antes de guardar datos personales.",
        );
      const { fechaNacimiento, ...fields } = body.perfil;
      const data = {
        ...fields,
        ...(fechaNacimiento
          ? { fechaNacimiento: new Date(fechaNacimiento) }
          : {}),
      };
      await tx.perfilPostulante.upsert({
        where: { usuarioId: user.sub },
        create: { usuarioId: user.sub, ...data },
        update: data,
      });
      const nombres = body.nombres ?? old.nombres,
        apellidos = body.apellidos ?? old.apellidos;
      const updated = await tx.usuario.update({
        where: { id: user.sub },
        data: {
          nombres,
          apellidos,
          telefono: fields.telefono,
          perfilCompleto: Boolean(nombres.trim() && apellidos.trim()),
          version: { increment: 1 },
        },
      });
      await this.publishUserUpdate(tx, user, old, updated);
      return this.meView(user, tx);
    });
  }

  async obtenerConsentimientoVigente(user: AuthUser) {
    await this.active(user);
    return consentText;
  }
  async obtenerMiConsentimiento(user: AuthUser) {
    await this.active(user);
    return this.consent(user.sub);
  }
  async aceptarConsentimiento(
    user: AuthUser,
    body: D.AceptarConsentimientoDto,
    ip: string,
  ) {
    if (body.version !== consentText.version)
      conflict("CONSENTIMIENTO_VERSION_OBSOLETA", "Acepta la versión vigente.");
    return this.transaction(async (tx) => {
      await this.active(user, tx);
      if (!(await this.consent(user.sub, tx)).vigente)
        await tx.consentimiento.create({
          data: { usuarioId: user.sub, version: body.version, ip },
        });
      return this.consent(user.sub, tx);
    });
  }
  async revocarConsentimiento(user: AuthUser) {
    return this.transaction(async (tx) => {
      await this.active(user, tx);
      await tx.consentimiento.updateMany({
        where: { usuarioId: user.sub, revocadoEn: null },
        data: { revocadoEn: new Date() },
      });
      return this.consent(user.sub, tx);
    });
  }

  async listarUsuarios(user: AuthUser, q: D.ListarUsuariosQuery) {
    await this.admin(user);
    const where: Prisma.UsuarioWhereInput = {
      activo: q.activo,
      ...(q.rol ? { roles: { has: q.rol } } : {}),
      ...(q.q
        ? {
            OR: ["nombres", "apellidos", "email"].map((k) => ({
              [k]: { contains: q.q, mode: "insensitive" },
            })),
          }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.usuario.findMany({ where, ...paging(q), orderBy: { id: "asc" } }),
      this.db.usuario.count({ where }),
    ]);
    return pageResult(items.map(publicUser), total, q);
  }
  async obtenerUsuario(user: AuthUser, id: string) {
    await this.admin(user);
    return publicUser(
      found(await this.db.usuario.findUnique({ where: { id } })),
    );
  }
  async actualizarUsuario(
    user: AuthUser,
    id: string,
    body: D.ActualizarUsuarioDto,
  ) {
    // Cognito se llama al final de la transacción: si falla, la base se revierte.
    // Las llamadas son idempotentes, así que un reintento por P2034 es seguro.
    return this.transaction(async (tx) => {
      await this.admin(user, tx);
      // Quien actúa es un admin activo; basta con impedir que se desactive a sí mismo
      // para que siempre quede al menos un administrador.
      if (id === user.sub && !body.activo)
        throw new ForbiddenException("No puedes desactivar tu propia cuenta.");
      const target = found(await tx.usuario.findUnique({ where: { id } }));
      const updated = await tx.usuario.update({
        where: { id },
        data: { activo: body.activo, version: { increment: 1 } },
      });
      await this.identity.setEnabled(target.username, body.activo);
      return publicUser(updated);
    });
  }
  async asignarRoles(user: AuthUser, id: string, body: D.AsignarRolesDto) {
    return this.transaction(async (tx) => {
      await this.admin(user, tx);
      if (id === user.sub && !body.roles.includes("admin"))
        conflict(
          "AUTO_DEGRADACION",
          "No puedes quitarte tu propio rol de administrador.",
        );
      const target = found(await tx.usuario.findUnique({ where: { id } }));
      const updated = await tx.usuario.update({
        where: { id },
        data: { roles: body.roles, version: { increment: 1 } },
      });
      await this.identity.replaceRoles(target.username, body.roles);
      await this.publishUserUpdate(tx, user, target, updated);
      return publicUser(updated);
    });
  }
  async listarTutores(user: AuthUser, q: D.ListarTutoresQuery) {
    await this.active(user);
    const where: Prisma.UsuarioWhereInput = {
      activo: true,
      roles: { has: "tutor" },
      ...(q.q
        ? {
            OR: ["nombres", "apellidos", "email"].map((k) => ({
              [k]: { contains: q.q, mode: "insensitive" },
            })),
          }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.usuario.findMany({
        where,
        select: summary,
        ...paging(q),
        orderBy: { id: "asc" },
      }),
      this.db.usuario.count({ where }),
    ]);
    return pageResult(items, total, q);
  }

  async listarProgramas(user: AuthUser, q: D.ListarProgramasQuery) {
    await this.active(user);
    const where: Prisma.ProgramaWhereInput = {
      activo: q.activo,
      ...(q.q ? { nombre: { contains: q.q, mode: "insensitive" } } : {}),
      ...(!user.roles.includes("admin")
        ? { coordinadores: { some: { usuarioId: user.sub } } }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.programa.findMany({
        where,
        include: programInclude,
        ...paging(q),
        orderBy: { id: "asc" },
      }),
      this.db.programa.count({ where }),
    ]);
    return pageResult(items.map(programView), total, q);
  }
  async obtenerPrograma(user: AuthUser, id: string) {
    await this.manager(user, id);
    return programView(
      found(
        await this.db.programa.findUnique({
          where: { id },
          include: programInclude,
        }),
      ),
    );
  }
  async crearPrograma(user: AuthUser, body: D.CrearProgramaDto) {
    return this.transaction(async (tx) => {
      await this.active(user, tx);
      if (!user.roles.includes("admin") && !user.roles.includes("coordinador"))
        throw new ForbiddenException();
      const coordinadorId = user.roles.includes("admin") ? undefined : user.sub;
      const programa = await tx.programa.create({
        data: {
          ...body,
          coordinadores: coordinadorId ? { create: { usuarioId: coordinadorId } } : undefined,
        },
        include: programInclude,
      });
      if (coordinadorId) {
        await this.emit(tx, user, "programa.coordinadores.actualizados.v1", programa, {
          programaId: programa.id,
          coordinadorIds: [coordinadorId],
        });
      }
      return programView(programa);
    });
  }
  async actualizarPrograma(
    user: AuthUser,
    id: string,
    body: D.ActualizarProgramaDto,
  ) {
    return this.transaction(async (tx) => {
      await this.admin(user, tx);
      return programView(
        await tx.programa.update({
          where: { id },
          data: body,
          include: programInclude,
        }),
      );
    });
  }
  async listarCoordinadores(user: AuthUser, id: string) {
    return { items: (await this.obtenerPrograma(user, id)).coordinadores };
  }
  async asignarCoordinadores(
    user: AuthUser,
    id: string,
    body: D.AsignarCoordinadoresDto,
  ) {
    return this.transaction(async (tx) => {
      await this.admin(user, tx);
      found(await tx.programa.findUnique({ where: { id } }));
      const count = await tx.usuario.count({
        where: {
          id: { in: body.coordinadorIds },
          activo: true,
          roles: { has: "coordinador" },
        },
      });
      if (count !== body.coordinadorIds.length)
        invalid(
          "COORDINADOR_INVALIDO",
          "Todos los usuarios deben ser coordinadores activos.",
        );
      await tx.coordinadorPrograma.deleteMany({ where: { programaId: id } });
      await tx.coordinadorPrograma.createMany({
        data: body.coordinadorIds.map((usuarioId) => ({
          programaId: id,
          usuarioId,
        })),
      });
      const programa = await tx.programa.update({
        where: { id },
        data: { version: { increment: 1 } },
      });
      // Lista completa: los consumidores reemplazan su proyección, no la combinan.
      await this.emit(
        tx,
        user,
        "programa.coordinadores.actualizados.v1",
        programa,
        { programaId: id, coordinadorIds: body.coordinadorIds },
      );
      return programView(
        found(
          await tx.programa.findUnique({
            where: { id },
            include: programInclude,
          }),
        ),
      );
    });
  }

  private async callView(
    c: Prisma.ConvocatoriaGetPayload<object>,
    tx: Tx = this.db,
  ) {
    return {
      ...c,
      inscritos: await tx.inscripcion.count({
        where: { convocatoriaId: c.id, estado: "ACTIVA" },
      }),
    };
  }
  async listarConvocatorias(
    user: AuthUser,
    programaId: string,
    q: D.ListarConvocatoriasQuery,
  ) {
    await this.manager(user, programaId);
    const where = { programaId, estado: q.estado };
    const [rows, total] = await this.db.$transaction([
      this.db.convocatoria.findMany({
        where,
        ...paging(q),
        orderBy: { id: "asc" },
      }),
      this.db.convocatoria.count({ where }),
    ]);
    return pageResult(
      await Promise.all(rows.map((c) => this.callView(c))),
      total,
      q,
    );
  }
  async crearConvocatoria(
    user: AuthUser,
    programaId: string,
    body: D.CrearConvocatoriaDto,
  ) {
    const fechaInicio = new Date(body.fechaInicio),
      fechaCierre = new Date(body.fechaCierre);
    validateDates(fechaInicio, fechaCierre);
    return this.transaction(async (tx) => {
      await this.manager(user, programaId, tx);
      return this.callView(
        await tx.convocatoria.create({
          data: { ...body, programaId, fechaInicio, fechaCierre },
        }),
        tx,
      );
    });
  }
  async obtenerConvocatoria(user: AuthUser, id: string) {
    await this.active(user);
    const c = found(await this.db.convocatoria.findUnique({ where: { id } }));
    if (!(user.roles.includes("postulante") && c.estado === "PUBLICADA"))
      await this.manager(user, c.programaId);
    return this.callView(c);
  }
  async actualizarConvocatoria(
    user: AuthUser,
    id: string,
    body: D.ActualizarConvocatoriaDto,
  ) {
    return this.transaction(async (tx) => {
      const old = found(await tx.convocatoria.findUnique({ where: { id } }));
      await this.manager(user, old.programaId, tx);
      if (
        old.bloqueada &&
        body.avanceMinimo !== undefined &&
        body.avanceMinimo !== old.avanceMinimo
      )
        conflict("CONVOCATORIA_BLOQUEADA", "Los requisitos están bloqueados.");
      const fechaInicio = body.fechaInicio
        ? new Date(body.fechaInicio)
        : old.fechaInicio;
      const fechaCierre = body.fechaCierre
        ? new Date(body.fechaCierre)
        : old.fechaCierre;
      validateDates(fechaInicio, fechaCierre);
      if (
        body.cupos !== undefined &&
        body.cupos <
          (await tx.inscripcion.count({
            where: { convocatoriaId: id, estado: "ACTIVA" },
          }))
      )
        conflict(
          "SIN_CUPOS",
          "Los cupos no pueden ser menores que los inscritos.",
        );
      const c = await tx.convocatoria.update({
        where: { id },
        data: { ...body, fechaInicio, fechaCierre, version: { increment: 1 } },
      });
      if (c.estado === "PUBLICADA") await this.emitCall(tx, user, c);
      return this.callView(c, tx);
    });
  }
  private async emitCall(
    tx: Tx,
    user: AuthUser,
    c: Prisma.ConvocatoriaGetPayload<object>,
  ) {
    const p = found(
      await tx.programa.findUnique({ where: { id: c.programaId } }),
    );
    await this.emit(tx, user, "convocatoria.publicada.v1", c, {
      convocatoriaId: c.id,
      programaId: c.programaId,
      programaNombre: p.nombre,
      nombre: c.nombre,
      fechaInicio: c.fechaInicio.toISOString(),
      fechaCierre: c.fechaCierre.toISOString(),
      cupos: c.cupos,
      avanceMinimo: c.avanceMinimo,
      requisitos: `Avance mínimo ${c.avanceMinimo}% y todas las actividades obligatorias aprobadas.`,
    });
  }
  async publicarConvocatoria(user: AuthUser, id: string) {
    return this.transaction(async (tx) => {
      const c = found(await tx.convocatoria.findUnique({ where: { id } }));
      await this.manager(user, c.programaId, tx);
      if (c.estado !== "BORRADOR")
        conflict("ESTADO_INVALIDO", "Solo se puede publicar un borrador.");
      if (
        !(await tx.curso.count({
          where: { convocatoriaId: id, estado: "PUBLICADO" },
        }))
      )
        invalid(
          "CURSOS_REQUERIDOS",
          "Se requiere al menos un curso publicado.",
        );
      const updated = await tx.convocatoria.update({
        where: { id },
        data: { estado: "PUBLICADA", version: { increment: 1 } },
      });
      await this.emitCall(tx, user, updated);
      return this.callView(updated, tx);
    });
  }
  async listarProgramasAbiertos(
    user: AuthUser,
    q: D.ListarProgramasAbiertosQuery,
  ) {
    await this.active(user);
    const now = new Date();
    const calls = await this.db.convocatoria.findMany({
      where: {
        estado: "PUBLICADA",
        fechaInicio: { lte: now },
        fechaCierre: { gte: now },
        programa: { activo: true },
      },
      include: { programa: true },
      orderBy: { id: "asc" },
    });
    const rows = await Promise.all(
      calls.map(async (c) => ({
        programaId: c.programaId,
        nombre: c.programa.nombre,
        descripcion: c.programa.descripcion,
        convocatoriaId: c.id,
        convocatoriaNombre: c.nombre,
        fechaInicio: c.fechaInicio,
        fechaCierre: c.fechaCierre,
        cuposDisponibles:
          c.cupos -
          (await this.db.inscripcion.count({
            where: { convocatoriaId: c.id, estado: "ACTIVA" },
          })),
      })),
    );
    const available = rows.filter((c) => c.cuposDisponibles > 0);
    const p = paging(q);
    return pageResult(
      available.slice(p.skip, p.skip + p.take),
      available.length,
      q,
    );
  }

  private async course(id: string, tx: Tx = this.db) {
    return found(
      await tx.curso.findUnique({
        where: { id },
        include: {
          convocatoria: true,
          actividades: {
            where: { eliminada: false },
            orderBy: [{ orden: "asc" }, { id: "asc" }],
          },
        },
      }),
    );
  }
  private courseView(c: Curso & { actividades: Actividad[] }) {
    return {
      id: c.id,
      convocatoriaId: c.convocatoriaId,
      nombre: c.nombre,
      descripcion: c.descripcion,
      fechaInicio: c.fechaInicio,
      fechaLimite: c.fechaLimite,
      estado: c.estado,
      version: c.version,
      sumaPonderaciones: c.actividades.reduce(
        (sum, a) => sum + a.ponderacion,
        0,
      ),
    };
  }
  private async courseAccess(
    user: AuthUser,
    c: Awaited<ReturnType<AcademicService["course"]>>,
    tx: Tx = this.db,
  ) {
    await this.active(user, tx);
    if (user.roles.includes("admin") || user.roles.includes("coordinador"))
      return this.manager(user, c.convocatoria.programaId, tx);
    const own = await tx.inscripcion.count({
      where: {
        cursoId: c.id,
        estado: "ACTIVA",
        OR: [
          ...(user.roles.includes("tutor") ? [{ tutorId: user.sub }] : []),
          ...(user.roles.includes("postulante")
            ? [{ postulanteId: user.sub }]
            : []),
        ],
      },
    });
    const assigned =
      user.roles.includes("postulante") &&
      (await tx.asignacion.count({
        where: { cursoId: c.id, postulanteId: user.sub },
      }));
    if (!own && !assigned)
      throw new ForbiddenException("El curso no está asignado a tu usuario.");
  }
  private unlocked(blocked: boolean) {
    if (blocked)
      conflict(
        "CONVOCATORIA_BLOQUEADA",
        "La convocatoria tiene inscripciones y no admite este cambio.",
      );
  }
  private async emitCourse(
    tx: Tx,
    user: AuthUser,
    c: Curso,
    programaId: string,
  ) {
    await this.emit(tx, user, "curso.actualizado.v1", c, {
      cursoId: c.id,
      convocatoriaId: c.convocatoriaId,
      programaId,
      nombre: c.nombre,
      descripcion: c.descripcion ?? "",
      fechaInicio: c.fechaInicio.toISOString(),
      fechaLimite: c.fechaLimite.toISOString(),
      activo: c.estado === "PUBLICADO",
    });
  }
  private emitActivity(tx: Tx, user: AuthUser, a: Actividad) {
    return this.emit(tx, user, "actividad.actualizada.v1", a, {
      actividadId: a.id,
      cursoId: a.cursoId,
      nombre: a.nombre,
      tipo: a.tipo,
      obligatoria: a.obligatoria,
      ponderacion: a.ponderacion,
      fechaLimite: a.fechaLimite.toISOString(),
      eliminada: a.eliminada,
    });
  }
  async listarCursos(
    user: AuthUser,
    convocatoriaId: string,
    q: D.ListarCursosQuery,
  ) {
    await this.obtenerConvocatoria(user, convocatoriaId);
    const state =
      !user.roles.includes("admin") && !user.roles.includes("coordinador")
        ? "PUBLICADO"
        : q.estado;
    const where = { convocatoriaId, estado: state };
    const [rows, total] = await this.db.$transaction([
      this.db.curso.findMany({
        where,
        include: { actividades: { where: { eliminada: false } } },
        ...paging(q),
        orderBy: { id: "asc" },
      }),
      this.db.curso.count({ where }),
    ]);
    return pageResult(
      rows.map((c) => this.courseView(c)),
      total,
      q,
    );
  }
  async crearCurso(
    user: AuthUser,
    convocatoriaId: string,
    body: D.CrearCursoDto,
  ) {
    const fechaInicio = new Date(body.fechaInicio),
      fechaLimite = new Date(body.fechaLimite);
    validateDates(fechaInicio, fechaLimite);
    return this.transaction(async (tx) => {
      const call = found(
        await tx.convocatoria.findUnique({ where: { id: convocatoriaId } }),
      );
      await this.manager(user, call.programaId, tx);
      const c = await tx.curso.create({
        data: { ...body, convocatoriaId, fechaInicio, fechaLimite },
      });
      await this.emitCourse(tx, user, c, call.programaId);
      return this.courseView({ ...c, actividades: [] });
    });
  }
  async obtenerCurso(user: AuthUser, id: string) {
    const c = await this.course(id);
    await this.courseAccess(user, c);
    return this.courseView(c);
  }
  async actualizarCurso(
    user: AuthUser,
    id: string,
    body: D.ActualizarCursoDto,
  ) {
    return this.transaction(async (tx) => {
      const c = await this.course(id, tx);
      await this.manager(user, c.convocatoria.programaId, tx);
      const fechaInicio = body.fechaInicio
          ? new Date(body.fechaInicio)
          : c.fechaInicio,
        fechaLimite = body.fechaLimite
          ? new Date(body.fechaLimite)
          : c.fechaLimite;
      if (fechaLimite.getTime() !== c.fechaLimite.getTime())
        this.unlocked(c.convocatoria.bloqueada);
      validateDates(fechaInicio, fechaLimite);
      if (c.actividades.some((a) => a.fechaLimite > fechaLimite))
        invalid(
          "FECHA_LIMITE_INVALIDA",
          "Una actividad supera la fecha límite del curso.",
        );
      if ((body.estado ?? c.estado) === "PUBLICADO")
        validateWeights(c.actividades);
      const updated = await tx.curso.update({
        where: { id },
        data: { ...body, fechaInicio, fechaLimite, version: { increment: 1 } },
      });
      await this.emitCourse(tx, user, updated, c.convocatoria.programaId);
      return this.courseView({ ...updated, actividades: c.actividades });
    });
  }
  async listarActividades(user: AuthUser, id: string) {
    const c = await this.course(id);
    await this.courseAccess(user, c);
    return {
      items: c.actividades,
      sumaPonderaciones: this.courseView(c).sumaPonderaciones,
    };
  }
  async crearActividad(
    user: AuthUser,
    cursoId: string,
    body: D.CrearActividadDto,
  ) {
    return this.transaction(async (tx) => {
      const c = await this.course(cursoId, tx);
      await this.manager(user, c.convocatoria.programaId, tx);
      this.unlocked(c.convocatoria.bloqueada);
      const fechaLimite = new Date(body.fechaLimite);
      if (fechaLimite > c.fechaLimite)
        invalid(
          "FECHA_LIMITE_INVALIDA",
          "La actividad supera el plazo del curso.",
        );
      if (c.estado === "PUBLICADO")
        validateWeights([
          ...c.actividades,
          { id: "new", ponderacion: body.ponderacion },
        ]);
      const a = await tx.actividad.create({
        data: { ...body, cursoId, fechaLimite },
      });
      await this.emitActivity(tx, user, a);
      return a;
    });
  }
  async actualizarActividad(
    user: AuthUser,
    id: string,
    body: D.ActualizarActividadDto,
  ) {
    return this.transaction(async (tx) => {
      const old = found(
        await tx.actividad.findFirst({ where: { id, eliminada: false } }),
      );
      const c = await this.course(old.cursoId, tx);
      await this.manager(user, c.convocatoria.programaId, tx);
      this.unlocked(c.convocatoria.bloqueada);
      const fechaLimite = body.fechaLimite
        ? new Date(body.fechaLimite)
        : old.fechaLimite;
      if (fechaLimite > c.fechaLimite)
        invalid(
          "FECHA_LIMITE_INVALIDA",
          "La actividad supera el plazo del curso.",
        );
      if (c.estado === "PUBLICADO")
        validateWeights(
          c.actividades.map((a) =>
            a.id === id
              ? { ...a, ponderacion: body.ponderacion ?? a.ponderacion }
              : a,
          ),
        );
      const a = await tx.actividad.update({
        where: { id },
        data: { ...body, fechaLimite, version: { increment: 1 } },
      });
      await this.emitActivity(tx, user, a);
      return a;
    });
  }
  async eliminarActividad(user: AuthUser, id: string) {
    return this.transaction(async (tx) => {
      const old = found(
        await tx.actividad.findFirst({ where: { id, eliminada: false } }),
      );
      const c = await this.course(old.cursoId, tx);
      await this.manager(user, c.convocatoria.programaId, tx);
      this.unlocked(c.convocatoria.bloqueada);
      if (c.estado === "PUBLICADO")
        conflict(
          "CURSO_PUBLICADO",
          "Devuelve el curso a borrador antes de eliminar actividades.",
        );
      const a = await tx.actividad.update({
        where: { id },
        data: { eliminada: true, version: { increment: 1 } },
      });
      await this.emitActivity(tx, user, a);
    });
  }
  async guardarPonderaciones(
    user: AuthUser,
    id: string,
    body: D.GuardarPonderacionesDto,
  ) {
    return this.transaction(async (tx) => {
      const c = await this.course(id, tx);
      await this.manager(user, c.convocatoria.programaId, tx);
      this.unlocked(c.convocatoria.bloqueada);
      validateWeights(
        body.items.map((i) => ({
          id: i.actividadId,
          ponderacion: i.ponderacion,
        })),
        c.actividades.map((a) => a.id),
      );
      for (const item of body.items) {
        const a = await tx.actividad.update({
          where: { id: item.actividadId },
          data: { ponderacion: item.ponderacion, version: { increment: 1 } },
        });
        await this.emitActivity(tx, user, a);
      }
      return {
        items: (await this.course(id, tx)).actividades,
        sumaPonderaciones: 100,
      };
    });
  }

  async listarParametros(user: AuthUser) {
    await this.admin(user);
    return this.obtenerParametrosInternos();
  }
  async obtenerParametrosInternos() {
    return {
      items: await this.db.parametro.findMany({ orderBy: { clave: "asc" } }),
    };
  }
  async actualizarParametros(user: AuthUser, body: D.ActualizarParametrosDto) {
    return this.transaction(async (tx) => {
      await this.admin(user, tx);
      if (new Set(body.items.map((i) => i.clave)).size !== body.items.length)
        invalid("PARAMETRO_DUPLICADO", "No repitas claves.");
      for (const item of body.items) {
        const old = await tx.parametro.findUnique({
          where: { clave: item.clave },
        });
        if (!old) invalid("PARAMETRO_DESCONOCIDO", "La clave no existe.");
        validateParameter(old.tipoDato, item.valor);
        await tx.parametro.update({
          where: { clave: item.clave },
          data: { valor: item.valor },
        });
      }
      return {
        items: await tx.parametro.findMany({ orderBy: { clave: "asc" } }),
      };
    });
  }

  async listarMisPostulaciones(
    user: AuthUser,
    q: D.ListarMisPostulacionesQuery,
  ) {
    await this.active(user);
    return this.applications({ postulanteId: user.sub }, q);
  }
  private async applications(where: Prisma.PostulacionWhereInput, q: Page) {
    const [items, total] = await this.db.$transaction([
      this.db.postulacion.findMany({
        where,
        include: applicationInclude,
        ...paging(q),
        orderBy: { id: "asc" },
      }),
      this.db.postulacion.count({ where }),
    ]);
    return pageResult(items.map(applicationView), total, q);
  }
  async listarPostulacionesPrograma(
    user: AuthUser,
    programaId: string,
    q: D.ListarPostulacionesProgramaQuery,
  ) {
    await this.manager(user, programaId);
    return this.applications(
      {
        programaId,
        ...(q.sinAsignar === undefined
          ? {}
          : { asignacion: q.sinAsignar ? { is: null } : { isNot: null } }),
      },
      q,
    );
  }
  async crearPostulacion(user: AuthUser, body: D.CrearPostulacionDto) {
    return this.transaction(async (tx) => {
      await this.active(user, tx);
      const p = found(
        await tx.programa.findUnique({ where: { id: body.programaId } }),
      );
      if (
        await tx.postulacion.findUnique({
          where: {
            postulanteId_programaId: {
              postulanteId: user.sub,
              programaId: p.id,
            },
          },
        })
      )
        conflict("POSTULACION_DUPLICADA", "Ya postulaste a este programa.");
      const now = new Date();
      const calls = await tx.convocatoria.findMany({
        where: {
          programaId: p.id,
          estado: "PUBLICADA",
          fechaInicio: { lte: now },
          fechaCierre: { gte: now },
        },
      });
      let available = false;
      for (const c of calls)
        if (
          (await tx.inscripcion.count({
            where: { convocatoriaId: c.id, estado: "ACTIVA" },
          })) < c.cupos
        )
          available = true;
      if (!p.activo || !available)
        conflict(
          "CONVOCATORIA_NO_DISPONIBLE",
          "No hay convocatoria abierta con cupos.",
        );
      return applicationView(
        await tx.postulacion.create({
          data: { postulanteId: user.sub, programaId: p.id },
          include: applicationInclude,
        }),
      );
    });
  }
  private async tutor(id: string, tx: Tx) {
    const t = await tx.usuario.findUnique({ where: { id } });
    if (!t?.activo || !t.roles.includes("tutor"))
      invalid("TUTOR_INVALIDO", "El usuario debe ser un tutor activo.");
  }
  async asignarCursoYTutor(
    user: AuthUser,
    postulacionId: string,
    body: D.AsignarCursoDto,
  ) {
    return this.transaction(async (tx) => {
      const p = found(
        await tx.postulacion.findUnique({
          where: { id: postulacionId },
          include: { asignacion: { include: { inscripcion: true } } },
        }),
      );
      await this.manager(user, p.programaId, tx);
      if (p.asignacion?.inscripcion)
        conflict(
          "INSCRIPCION_EXISTENTE",
          "La asignación ya tiene una inscripción.",
        );
      const c = await this.course(body.cursoId, tx);
      if (
        c.convocatoria.programaId !== p.programaId ||
        c.estado !== "PUBLICADO"
      )
        invalid(
          "CURSO_INVALIDO",
          "Selecciona un curso publicado del programa.",
        );
      await this.tutor(body.tutorId, tx);
      const data = {
        ...body,
        postulanteId: p.postulanteId,
        asignadoPor: user.sub,
        asignadoEn: new Date(),
      };
      return assignmentView(
        await tx.asignacion.upsert({
          where: { postulacionId },
          create: { postulacionId, ...data },
          update: data,
          include: { inscripcion: true },
        }),
      );
    });
  }
  async quitarAsignacion(user: AuthUser, postulacionId: string) {
    return this.transaction(async (tx) => {
      const p = found(
        await tx.postulacion.findUnique({
          where: { id: postulacionId },
          include: { asignacion: { include: { inscripcion: true } } },
        }),
      );
      await this.manager(user, p.programaId, tx);
      const a = found(p.asignacion);
      if (a.inscripcion)
        conflict(
          "INSCRIPCION_EXISTENTE",
          "La asignación ya tiene una inscripción.",
        );
      await tx.asignacion.delete({ where: { id: a.id } });
    });
  }

  private async enrollmentScope(
    user: AuthUser,
  ): Promise<Prisma.InscripcionWhereInput> {
    await this.active(user);
    if (user.roles.includes("admin")) return {};
    const OR: Prisma.InscripcionWhereInput[] = [];
    if (user.roles.includes("coordinador"))
      OR.push({
        curso: {
          convocatoria: {
            programa: { coordinadores: { some: { usuarioId: user.sub } } },
          },
        },
      });
    if (user.roles.includes("tutor")) OR.push({ tutorId: user.sub });
    if (user.roles.includes("postulante")) OR.push({ postulanteId: user.sub });
    return { OR };
  }
  async listarInscripciones(user: AuthUser, q: D.ListarInscripcionesQuery) {
    const { page: _page, size: _size, ...filters } = q;
    const where: Prisma.InscripcionWhereInput = {
      AND: [await this.enrollmentScope(user), filters],
    };
    const [items, total] = await this.db.$transaction([
      this.db.inscripcion.findMany({
        where,
        ...paging(q),
        orderBy: { id: "asc" },
      }),
      this.db.inscripcion.count({ where }),
    ]);
    return pageResult(items, total, q);
  }
  async obtenerInscripcion(user: AuthUser, id: string) {
    const scope = await this.enrollmentScope(user);
    const row = found(await this.db.inscripcion.findUnique({ where: { id } }));
    if (!(await this.db.inscripcion.count({ where: { AND: [{ id }, scope] } })))
      throw new ForbiddenException(
        "La inscripción no está asignada a tu usuario.",
      );
    // Datos de contacto y formación para quien acompaña al postulante. No incluye la identificación ni
    // la fecha de nacimiento (mínimo privilegio, LOPDP).
    const u = await this.db.usuario.findUnique({
      where: { id: row.postulanteId },
      include: { perfil: true },
    });
    return {
      ...row,
      postulante: u && {
        nombres: u.nombres,
        apellidos: u.apellidos,
        email: u.email,
        telefono: u.perfil?.telefono ?? u.telefono ?? null,
        ciudad: u.perfil?.ciudad ?? null,
        tituloTercerNivel: u.perfil?.tituloTercerNivel ?? null,
        institucionTitulo: u.perfil?.institucionTitulo ?? null,
        aniosExperiencia: u.perfil?.aniosExperiencia ?? null,
      },
    };
  }
  async inscribirme(user: AuthUser, body: D.InscribirseAsignadoDto) {
    return this.enroll(user, body.asignacionId);
  }
  async inscribirEnNombre(user: AuthUser, body: D.InscribirEnNombreDto) {
    return this.enroll(user, body.asignacionId, body.motivo);
  }
  private async enroll(user: AuthUser, id: string, motivo?: string) {
    return this.transaction(async (tx) => {
      await this.active(user, tx);
      const a = found(
        await tx.asignacion.findUnique({
          where: { id },
          include: { inscripcion: true },
        }),
      );
      const c = await this.course(a.cursoId, tx),
        call = c.convocatoria;
      if (motivo !== undefined) {
        await this.manager(user, call.programaId, tx);
        if (!motivo.trim()) invalid("MOTIVO_REQUERIDO", "Indica el motivo.");
      } else if (a.postulanteId !== user.sub)
        throw new ForbiddenException("La asignación no te pertenece.");
      if (a.inscripcion)
        conflict(
          "INSCRIPCION_EXISTENTE",
          "Ya existe una inscripción para esta asignación.",
        );
      const target = found(
        await tx.usuario.findUnique({ where: { id: a.postulanteId } }),
      );
      if (!target.activo)
        throw new ForbiddenException("El postulante está desactivado.");
      requireEnrollmentProfile(
        target.perfilCompleto,
        (await this.consent(target.id, tx)).vigente,
      );
      const now = new Date();
      if (
        c.estado !== "PUBLICADO" ||
        call.estado !== "PUBLICADA" ||
        now < call.fechaInicio ||
        now > call.fechaCierre ||
        c.fechaLimite <= now
      )
        conflict(
          "CONVOCATORIA_NO_DISPONIBLE",
          "La convocatoria o el curso no están disponibles.",
        );
      if (
        !found(await tx.programa.findUnique({ where: { id: call.programaId } }))
          .activo
      )
        conflict("PROGRAMA_INACTIVO", "El programa está desactivado.");
      validateWeights(c.actividades);
      await this.tutor(a.tutorId, tx);
      if (
        (await tx.inscripcion.count({
          where: { convocatoriaId: call.id, estado: "ACTIVA" },
        })) >= call.cupos
      )
        conflict("SIN_CUPOS", "No quedan cupos.");
      await tx.convocatoria.update({
        where: { id: call.id },
        data: { bloqueada: true, version: { increment: 1 } },
      });
      const i = await tx.inscripcion.create({
        data: {
          asignacionId: id,
          postulanteId: target.id,
          cursoId: c.id,
          convocatoriaId: call.id,
          programaId: call.programaId,
          tutorId: a.tutorId,
          inscritoPor: user.sub,
          motivoInscripcion: motivo ?? null,
          fechaLimiteEfectiva: c.fechaLimite,
        },
      });
      await this.emit(tx, user, "inscripcion.creada.v1", i, {
        inscripcionId: i.id,
        postulanteId: i.postulanteId,
        programaId: i.programaId,
        convocatoriaId: i.convocatoriaId,
        cursoId: i.cursoId,
        tutorId: i.tutorId,
        fechaInscripcion: i.fechaInscripcion.toISOString(),
        fechaInicioCurso: c.fechaInicio.toISOString(),
        fechaLimite: c.fechaLimite.toISOString(),
        inscritoPor: user.sub,
        motivo: motivo ?? null,
      });
      const assigned = await tx.inscripcion.update({
        where: { id: i.id },
        data: { version: { increment: 1 } },
      });
      await this.emit(tx, user, "tutor.asignado.v1", assigned, {
        inscripcionId: i.id,
        postulanteId: i.postulanteId,
        tutorId: i.tutorId,
      });
      return assigned;
    });
  }
  private async managedEnrollment(
    user: AuthUser,
    id: string,
    tx: Tx,
  ): Promise<Inscripcion> {
    const i = found(await tx.inscripcion.findUnique({ where: { id } }));
    await this.manager(user, i.programaId, tx);
    if (i.estado !== "ACTIVA")
      conflict("INSCRIPCION_INACTIVA", "La inscripción está cancelada.");
    return i;
  }
  async cancelarInscripcion(
    user: AuthUser,
    id: string,
    body: D.CancelarInscripcionDto,
  ) {
    return this.transaction(async (tx) => {
      await this.managedEnrollment(user, id, tx);
      const i = await tx.inscripcion.update({
        where: { id },
        data: { estado: "CANCELADA", version: { increment: 1 } },
      });
      await this.emit(tx, user, "inscripcion.cancelada.v1", i, {
        inscripcionId: id,
        postulanteId: i.postulanteId,
        motivo: body.motivo,
      });
      return i;
    });
  }
  async reasignarTutor(user: AuthUser, id: string, body: D.ReasignarTutorDto) {
    return this.transaction(async (tx) => {
      const old = await this.managedEnrollment(user, id, tx);
      await this.tutor(body.tutorId, tx);
      if (old.tutorId === body.tutorId) return old;
      const i = await tx.inscripcion.update({
        where: { id },
        data: { tutorId: body.tutorId, version: { increment: 1 } },
      });
      await tx.asignacion.update({
        where: { id: old.asignacionId },
        data: { tutorId: body.tutorId },
      });
      await tx.cambioTutor.create({
        data: {
          inscripcionId: id,
          tutorAnteriorId: old.tutorId,
          tutorId: body.tutorId,
          motivo: body.motivo,
          actorId: user.sub,
        },
      });
      await this.emit(tx, user, "tutor.reasignado.v1", i, {
        inscripcionId: id,
        postulanteId: i.postulanteId,
        tutorAnteriorId: old.tutorId,
        tutorId: i.tutorId,
      });
      return i;
    });
  }
  async listarProrrogas(
    user: AuthUser,
    inscripcionId: string,
    q: D.ListarProrrogasQuery,
  ) {
    await this.obtenerInscripcion(user, inscripcionId);
    const where = { inscripcionId };
    const [items, total] = await this.db.$transaction([
      this.db.prorroga.findMany({
        where,
        ...paging(q),
        orderBy: [{ otorgadaEn: "desc" }, { id: "asc" }],
      }),
      this.db.prorroga.count({ where }),
    ]);
    return pageResult(items, total, q);
  }
  async crearProrroga(user: AuthUser, id: string, body: D.CrearProrrogaDto) {
    return this.transaction(async (tx) => {
      const old = await this.managedEnrollment(user, id, tx);
      const fechaLimiteNueva = new Date(body.fechaLimiteNueva);
      if (fechaLimiteNueva <= old.fechaLimiteEfectiva)
        invalid(
          "PRORROGA_INVALIDA",
          "La nueva fecha debe ser posterior al plazo vigente.",
        );
      await tx.prorroga.updateMany({
        where: { inscripcionId: id, vigente: true },
        data: { vigente: false },
      });
      const p = await tx.prorroga.create({
        data: {
          inscripcionId: id,
          fechaLimiteAnterior: old.fechaLimiteEfectiva,
          fechaLimiteNueva,
          motivo: body.motivo,
          otorgadaPor: user.sub,
        },
      });
      const i = await tx.inscripcion.update({
        where: { id },
        data: {
          fechaLimiteEfectiva: fechaLimiteNueva,
          version: { increment: 1 },
        },
      });
      await this.emit(tx, user, "plazo.prorrogado.v1", i, {
        inscripcionId: id,
        postulanteId: i.postulanteId,
        fechaLimiteAnterior: old.fechaLimiteEfectiva.toISOString(),
        fechaLimite: fechaLimiteNueva.toISOString(),
        motivo: body.motivo,
      });
      return p;
    });
  }
  async obtenerTutorVigente(id: string) {
    const i = found(await this.db.inscripcion.findUnique({ where: { id } }));
    const t = await this.db.usuario.findUnique({ where: { id: i.tutorId } });
    return {
      inscripcionId: i.id,
      postulanteId: i.postulanteId,
      cursoId: i.cursoId,
      tutorId:
        i.estado === "ACTIVA" && t?.activo && t.roles.includes("tutor")
          ? i.tutorId
          : null,
      estadoInscripcion: i.estado,
    };
  }
}
