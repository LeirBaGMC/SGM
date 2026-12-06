import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  HttpCode,
  Param,
  Query,
  Req,
  ParseUUIDPipe,
} from "@nestjs/common";
import { AuthUser, CurrentUser, Roles, Internal } from "@sgm/auth";
import { Request } from "express";
import * as D from "./academic.dto";
import { AcademicService } from "./academic.service";

@Controller()
export class AcademicController {
  constructor(private readonly service: AcademicService) {}

  @Get("usuarios")
  @Roles("admin")
  @HttpCode(200)
  listarUsuarios(
    @CurrentUser() user: AuthUser,
    @Query() query: D.ListarUsuariosQuery,
  ) {
    return this.service.listarUsuarios(user, query);
  }

  @Get("usuarios/:usuarioId")
  @Roles("admin")
  @HttpCode(200)
  obtenerUsuario(
    @CurrentUser() user: AuthUser,
    @Param("usuarioId", new ParseUUIDPipe()) usuarioId: string,
  ) {
    return this.service.obtenerUsuario(user, usuarioId);
  }

  @Patch("usuarios/:usuarioId")
  @Roles("admin")
  @HttpCode(200)
  actualizarUsuario(
    @CurrentUser() user: AuthUser,
    @Param("usuarioId", new ParseUUIDPipe()) usuarioId: string,
    @Body() body: D.ActualizarUsuarioDto,
  ) {
    return this.service.actualizarUsuario(user, usuarioId, body);
  }

  @Put("usuarios/:usuarioId/roles")
  @Roles("admin")
  @HttpCode(200)
  asignarRoles(
    @CurrentUser() user: AuthUser,
    @Param("usuarioId", new ParseUUIDPipe()) usuarioId: string,
    @Body() body: D.AsignarRolesDto,
  ) {
    return this.service.asignarRoles(user, usuarioId, body);
  }

  @Get("tutores")
  @Roles("admin", "coordinador")
  @HttpCode(200)
  listarTutores(
    @CurrentUser() user: AuthUser,
    @Query() query: D.ListarTutoresQuery,
  ) {
    return this.service.listarTutores(user, query);
  }

  @Get("me")
  @Roles("admin", "coordinador", "tutor", "postulante")
  @HttpCode(200)
  obtenerMe(@CurrentUser() user: AuthUser) {
    return this.service.obtenerMe(user);
  }

  @Put("me/perfil")
  @Roles("postulante")
  @HttpCode(200)
  completarPerfil(
    @CurrentUser() user: AuthUser,
    @Body() body: D.ActualizarPerfilDto,
  ) {
    return this.service.completarPerfil(user, body);
  }

  @Get("consentimiento/vigente")
  @Roles("admin", "coordinador", "tutor", "postulante")
  @HttpCode(200)
  obtenerConsentimientoVigente(@CurrentUser() user: AuthUser) {
    return this.service.obtenerConsentimientoVigente(user);
  }

  @Get("me/consentimiento")
  @Roles("postulante")
  @HttpCode(200)
  obtenerMiConsentimiento(@CurrentUser() user: AuthUser) {
    return this.service.obtenerMiConsentimiento(user);
  }

  @Post("me/consentimiento")
  @Roles("postulante")
  @HttpCode(201)
  aceptarConsentimiento(
    @CurrentUser() user: AuthUser,
    @Body() body: D.AceptarConsentimientoDto,
    @Req() request: Request,
  ) {
    return this.service.aceptarConsentimiento(user, body, request.ip ?? "");
  }

  @Post("me/consentimiento/revocacion")
  @Roles("postulante")
  @HttpCode(200)
  revocarConsentimiento(@CurrentUser() user: AuthUser) {
    return this.service.revocarConsentimiento(user);
  }

  @Get("programas")
  @Roles("admin", "coordinador")
  @HttpCode(200)
  listarProgramas(
    @CurrentUser() user: AuthUser,
    @Query() query: D.ListarProgramasQuery,
  ) {
    return this.service.listarProgramas(user, query);
  }

  @Post("programas")
  @Roles("admin")
  @HttpCode(201)
  crearPrograma(
    @CurrentUser() user: AuthUser,
    @Body() body: D.CrearProgramaDto,
  ) {
    return this.service.crearPrograma(user, body);
  }

  @Get("programas/con-convocatoria-abierta")
  @Roles("postulante")
  @HttpCode(200)
  listarProgramasAbiertos(
    @CurrentUser() user: AuthUser,
    @Query() query: D.ListarProgramasAbiertosQuery,
  ) {
    return this.service.listarProgramasAbiertos(user, query);
  }

  @Get("programas/:programaId")
  @Roles("admin", "coordinador")
  @HttpCode(200)
  obtenerPrograma(
    @CurrentUser() user: AuthUser,
    @Param("programaId", new ParseUUIDPipe()) programaId: string,
  ) {
    return this.service.obtenerPrograma(user, programaId);
  }

  @Patch("programas/:programaId")
  @Roles("admin")
  @HttpCode(200)
  actualizarPrograma(
    @CurrentUser() user: AuthUser,
    @Param("programaId", new ParseUUIDPipe()) programaId: string,
    @Body() body: D.ActualizarProgramaDto,
  ) {
    return this.service.actualizarPrograma(user, programaId, body);
  }

  @Get("programas/:programaId/coordinadores")
  @Roles("admin", "coordinador")
  @HttpCode(200)
  listarCoordinadores(
    @CurrentUser() user: AuthUser,
    @Param("programaId", new ParseUUIDPipe()) programaId: string,
  ) {
    return this.service.listarCoordinadores(user, programaId);
  }

  @Put("programas/:programaId/coordinadores")
  @Roles("admin")
  @HttpCode(200)
  asignarCoordinadores(
    @CurrentUser() user: AuthUser,
    @Param("programaId", new ParseUUIDPipe()) programaId: string,
    @Body() body: D.AsignarCoordinadoresDto,
  ) {
    return this.service.asignarCoordinadores(user, programaId, body);
  }

  @Get("programas/:programaId/convocatorias")
  @Roles("admin", "coordinador")
  @HttpCode(200)
  listarConvocatorias(
    @CurrentUser() user: AuthUser,
    @Param("programaId", new ParseUUIDPipe()) programaId: string,
    @Query() query: D.ListarConvocatoriasQuery,
  ) {
    return this.service.listarConvocatorias(user, programaId, query);
  }

  @Post("programas/:programaId/convocatorias")
  @Roles("admin", "coordinador")
  @HttpCode(201)
  crearConvocatoria(
    @CurrentUser() user: AuthUser,
    @Param("programaId", new ParseUUIDPipe()) programaId: string,
    @Body() body: D.CrearConvocatoriaDto,
  ) {
    return this.service.crearConvocatoria(user, programaId, body);
  }

  @Get("convocatorias/:convocatoriaId")
  @Roles("admin", "coordinador", "postulante")
  @HttpCode(200)
  obtenerConvocatoria(
    @CurrentUser() user: AuthUser,
    @Param("convocatoriaId", new ParseUUIDPipe()) convocatoriaId: string,
  ) {
    return this.service.obtenerConvocatoria(user, convocatoriaId);
  }

  @Patch("convocatorias/:convocatoriaId")
  @Roles("admin", "coordinador")
  @HttpCode(200)
  actualizarConvocatoria(
    @CurrentUser() user: AuthUser,
    @Param("convocatoriaId", new ParseUUIDPipe()) convocatoriaId: string,
    @Body() body: D.ActualizarConvocatoriaDto,
  ) {
    return this.service.actualizarConvocatoria(user, convocatoriaId, body);
  }

  @Post("convocatorias/:convocatoriaId/publicacion")
  @Roles("admin", "coordinador")
  @HttpCode(200)
  publicarConvocatoria(
    @CurrentUser() user: AuthUser,
    @Param("convocatoriaId", new ParseUUIDPipe()) convocatoriaId: string,
  ) {
    return this.service.publicarConvocatoria(user, convocatoriaId);
  }

  @Get("convocatorias/:convocatoriaId/cursos")
  @Roles("admin", "coordinador", "postulante")
  @HttpCode(200)
  listarCursos(
    @CurrentUser() user: AuthUser,
    @Param("convocatoriaId", new ParseUUIDPipe()) convocatoriaId: string,
    @Query() query: D.ListarCursosQuery,
  ) {
    return this.service.listarCursos(user, convocatoriaId, query);
  }

  @Post("convocatorias/:convocatoriaId/cursos")
  @Roles("admin", "coordinador")
  @HttpCode(201)
  crearCurso(
    @CurrentUser() user: AuthUser,
    @Param("convocatoriaId", new ParseUUIDPipe()) convocatoriaId: string,
    @Body() body: D.CrearCursoDto,
  ) {
    return this.service.crearCurso(user, convocatoriaId, body);
  }

  @Get("cursos/:cursoId")
  @Roles("admin", "coordinador", "tutor", "postulante")
  @HttpCode(200)
  obtenerCurso(
    @CurrentUser() user: AuthUser,
    @Param("cursoId", new ParseUUIDPipe()) cursoId: string,
  ) {
    return this.service.obtenerCurso(user, cursoId);
  }

  @Patch("cursos/:cursoId")
  @Roles("admin", "coordinador")
  @HttpCode(200)
  actualizarCurso(
    @CurrentUser() user: AuthUser,
    @Param("cursoId", new ParseUUIDPipe()) cursoId: string,
    @Body() body: D.ActualizarCursoDto,
  ) {
    return this.service.actualizarCurso(user, cursoId, body);
  }

  @Get("cursos/:cursoId/actividades")
  @Roles("admin", "coordinador", "tutor", "postulante")
  @HttpCode(200)
  listarActividades(
    @CurrentUser() user: AuthUser,
    @Param("cursoId", new ParseUUIDPipe()) cursoId: string,
  ) {
    return this.service.listarActividades(user, cursoId);
  }

  @Post("cursos/:cursoId/actividades")
  @Roles("admin", "coordinador")
  @HttpCode(201)
  crearActividad(
    @CurrentUser() user: AuthUser,
    @Param("cursoId", new ParseUUIDPipe()) cursoId: string,
    @Body() body: D.CrearActividadDto,
  ) {
    return this.service.crearActividad(user, cursoId, body);
  }

  @Put("cursos/:cursoId/ponderaciones")
  @Roles("admin", "coordinador")
  @HttpCode(200)
  guardarPonderaciones(
    @CurrentUser() user: AuthUser,
    @Param("cursoId", new ParseUUIDPipe()) cursoId: string,
    @Body() body: D.GuardarPonderacionesDto,
  ) {
    return this.service.guardarPonderaciones(user, cursoId, body);
  }

  @Patch("actividades/:actividadId")
  @Roles("admin", "coordinador")
  @HttpCode(200)
  actualizarActividad(
    @CurrentUser() user: AuthUser,
    @Param("actividadId", new ParseUUIDPipe()) actividadId: string,
    @Body() body: D.ActualizarActividadDto,
  ) {
    return this.service.actualizarActividad(user, actividadId, body);
  }

  @Delete("actividades/:actividadId")
  @Roles("admin", "coordinador")
  @HttpCode(204)
  eliminarActividad(
    @CurrentUser() user: AuthUser,
    @Param("actividadId", new ParseUUIDPipe()) actividadId: string,
  ) {
    return this.service.eliminarActividad(user, actividadId);
  }

  @Get("parametros")
  @Roles("admin")
  @HttpCode(200)
  listarParametros(@CurrentUser() user: AuthUser) {
    return this.service.listarParametros(user);
  }

  @Put("parametros")
  @Roles("admin")
  @HttpCode(200)
  actualizarParametros(
    @CurrentUser() user: AuthUser,
    @Body() body: D.ActualizarParametrosDto,
  ) {
    return this.service.actualizarParametros(user, body);
  }

  @Get("me/postulaciones")
  @Roles("postulante")
  @HttpCode(200)
  listarMisPostulaciones(
    @CurrentUser() user: AuthUser,
    @Query() query: D.ListarMisPostulacionesQuery,
  ) {
    return this.service.listarMisPostulaciones(user, query);
  }

  @Post("me/postulaciones")
  @Roles("postulante")
  @HttpCode(201)
  crearPostulacion(
    @CurrentUser() user: AuthUser,
    @Body() body: D.CrearPostulacionDto,
  ) {
    return this.service.crearPostulacion(user, body);
  }

  @Get("programas/:programaId/postulaciones")
  @Roles("admin", "coordinador")
  @HttpCode(200)
  listarPostulacionesPrograma(
    @CurrentUser() user: AuthUser,
    @Param("programaId", new ParseUUIDPipe()) programaId: string,
    @Query() query: D.ListarPostulacionesProgramaQuery,
  ) {
    return this.service.listarPostulacionesPrograma(user, programaId, query);
  }

  @Put("postulaciones/:postulacionId/asignacion")
  @Roles("admin", "coordinador")
  @HttpCode(200)
  asignarCursoYTutor(
    @CurrentUser() user: AuthUser,
    @Param("postulacionId", new ParseUUIDPipe()) postulacionId: string,
    @Body() body: D.AsignarCursoDto,
  ) {
    return this.service.asignarCursoYTutor(user, postulacionId, body);
  }

  @Delete("postulaciones/:postulacionId/asignacion")
  @Roles("admin", "coordinador")
  @HttpCode(204)
  quitarAsignacion(
    @CurrentUser() user: AuthUser,
    @Param("postulacionId", new ParseUUIDPipe()) postulacionId: string,
  ) {
    return this.service.quitarAsignacion(user, postulacionId);
  }

  @Get("inscripciones")
  @Roles("admin", "coordinador", "tutor", "postulante")
  @HttpCode(200)
  listarInscripciones(
    @CurrentUser() user: AuthUser,
    @Query() query: D.ListarInscripcionesQuery,
  ) {
    return this.service.listarInscripciones(user, query);
  }

  @Post("inscripciones")
  @Roles("admin", "coordinador")
  @HttpCode(201)
  inscribirEnNombre(
    @CurrentUser() user: AuthUser,
    @Body() body: D.InscribirEnNombreDto,
  ) {
    return this.service.inscribirEnNombre(user, body);
  }

  @Post("me/inscripciones")
  @Roles("postulante")
  @HttpCode(201)
  inscribirme(
    @CurrentUser() user: AuthUser,
    @Body() body: D.InscribirseAsignadoDto,
  ) {
    return this.service.inscribirme(user, body);
  }

  @Get("inscripciones/:inscripcionId")
  @Roles("admin", "coordinador", "tutor", "postulante")
  @HttpCode(200)
  obtenerInscripcion(
    @CurrentUser() user: AuthUser,
    @Param("inscripcionId", new ParseUUIDPipe()) inscripcionId: string,
  ) {
    return this.service.obtenerInscripcion(user, inscripcionId);
  }

  @Post("inscripciones/:inscripcionId/cancelacion")
  @Roles("admin", "coordinador")
  @HttpCode(200)
  cancelarInscripcion(
    @CurrentUser() user: AuthUser,
    @Param("inscripcionId", new ParseUUIDPipe()) inscripcionId: string,
    @Body() body: D.CancelarInscripcionDto,
  ) {
    return this.service.cancelarInscripcion(user, inscripcionId, body);
  }

  @Put("inscripciones/:inscripcionId/tutor")
  @Roles("admin", "coordinador")
  @HttpCode(200)
  reasignarTutor(
    @CurrentUser() user: AuthUser,
    @Param("inscripcionId", new ParseUUIDPipe()) inscripcionId: string,
    @Body() body: D.ReasignarTutorDto,
  ) {
    return this.service.reasignarTutor(user, inscripcionId, body);
  }

  @Get("inscripciones/:inscripcionId/prorrogas")
  @Roles("admin", "coordinador", "tutor", "postulante")
  @HttpCode(200)
  listarProrrogas(
    @CurrentUser() user: AuthUser,
    @Param("inscripcionId", new ParseUUIDPipe()) inscripcionId: string,
    @Query() query: D.ListarProrrogasQuery,
  ) {
    return this.service.listarProrrogas(user, inscripcionId, query);
  }

  @Post("inscripciones/:inscripcionId/prorrogas")
  @Roles("admin", "coordinador")
  @HttpCode(201)
  crearProrroga(
    @CurrentUser() user: AuthUser,
    @Param("inscripcionId", new ParseUUIDPipe()) inscripcionId: string,
    @Body() body: D.CrearProrrogaDto,
  ) {
    return this.service.crearProrroga(user, inscripcionId, body);
  }

  @Get("internal/v1/inscripciones/:inscripcionId/tutor")
  @Internal()
  @HttpCode(200)
  obtenerTutorVigente(
    @Param("inscripcionId", new ParseUUIDPipe()) inscripcionId: string,
  ) {
    return this.service.obtenerTutorVigente(inscripcionId);
  }

  @Get("internal/v1/parametros")
  @Internal()
  @HttpCode(200)
  obtenerParametrosInternos() {
    return this.service.obtenerParametrosInternos();
  }
}
