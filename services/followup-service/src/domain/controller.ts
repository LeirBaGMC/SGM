import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  HttpCode,
  Param,
  Query,
  Body,
  ParseUUIDPipe,
} from "@nestjs/common";
import { AuthUser, CurrentUser, Roles } from "@sgm/auth";
import * as D from "./dto";
import { Followup } from "./followup";
@Controller()
export class FollowupController {
  constructor(private readonly service: Followup) {}
  @Get("inscripciones/:inscripcionId/avance")
  @Roles("postulante", "tutor", "coordinador", "admin")
  @HttpCode(200)
  obtenerAvance(
    @CurrentUser() user: AuthUser,
    @Param("inscripcionId", ParseUUIDPipe) inscripcionId: string,
  ) {
    return this.service.obtenerAvance(user, inscripcionId);
  }

  @Get("me/avances")
  @Roles("postulante")
  @HttpCode(200)
  listarMisAvances(
    @CurrentUser() user: AuthUser,
    @Query() query: D.ListarMisAvancesQuery,
  ) {
    return this.service.listarMisAvances(user, query);
  }

  @Get("inscripciones/:inscripcionId/riesgo")
  @Roles("tutor", "coordinador", "admin")
  @HttpCode(200)
  obtenerSemaforo(
    @CurrentUser() user: AuthUser,
    @Param("inscripcionId", ParseUUIDPipe) inscripcionId: string,
  ) {
    return this.service.obtenerSemaforo(user, inscripcionId);
  }

  @Get("tutor/postulantes")
  @Roles("tutor")
  @HttpCode(200)
  listarMisPostulantes(
    @CurrentUser() user: AuthUser,
    @Query() query: D.ListarMisPostulantesQuery,
  ) {
    return this.service.listarMisPostulantes(user, query);
  }

  @Get("inscripciones/:inscripcionId/casos")
  @Roles("tutor", "coordinador", "admin")
  @HttpCode(200)
  listarCasos(
    @CurrentUser() user: AuthUser,
    @Param("inscripcionId", ParseUUIDPipe) inscripcionId: string,
    @Query() query: D.ListarCasosQuery,
  ) {
    return this.service.listarCasos(user, inscripcionId, query);
  }

  @Post("inscripciones/:inscripcionId/casos")
  @Roles("tutor")
  @HttpCode(201)
  crearCaso(
    @CurrentUser() user: AuthUser,
    @Param("inscripcionId", ParseUUIDPipe) inscripcionId: string,
    @Body() body: D.CrearCaso,
  ) {
    return this.service.crearCaso(user, inscripcionId, body);
  }

  @Get("casos/:casoId")
  @Roles("tutor", "coordinador", "admin")
  @HttpCode(200)
  obtenerCaso(
    @CurrentUser() user: AuthUser,
    @Param("casoId", ParseUUIDPipe) casoId: string,
  ) {
    return this.service.obtenerCaso(user, casoId);
  }

  @Put("casos/:casoId/estado")
  @Roles("tutor")
  @HttpCode(200)
  cambiarEstadoCaso(
    @CurrentUser() user: AuthUser,
    @Param("casoId", ParseUUIDPipe) casoId: string,
    @Body() body: D.CambiarEstadoCaso,
  ) {
    return this.service.cambiarEstadoCaso(user, casoId, body);
  }

  @Get("casos/:casoId/seguimientos")
  @Roles("tutor", "coordinador", "admin")
  @HttpCode(200)
  listarSeguimientosCaso(
    @CurrentUser() user: AuthUser,
    @Param("casoId", ParseUUIDPipe) casoId: string,
    @Query() query: D.ListarSeguimientosCasoQuery,
  ) {
    return this.service.listarSeguimientosCaso(user, casoId, query);
  }

  @Post("casos/:casoId/seguimientos")
  @Roles("tutor")
  @HttpCode(201)
  registrarSeguimiento(
    @CurrentUser() user: AuthUser,
    @Param("casoId", ParseUUIDPipe) casoId: string,
    @Body() body: D.CrearSeguimiento,
  ) {
    return this.service.registrarSeguimiento(user, casoId, body);
  }

  @Get("inscripciones/:inscripcionId/seguimientos")
  @Roles("tutor", "coordinador", "admin", "postulante")
  @HttpCode(200)
  listarSeguimientosInscripcion(
    @CurrentUser() user: AuthUser,
    @Param("inscripcionId", ParseUUIDPipe) inscripcionId: string,
    @Query() query: D.ListarSeguimientosInscripcionQuery,
  ) {
    return this.service.listarSeguimientosInscripcion(
      user,
      inscripcionId,
      query,
    );
  }

  @Get("me/seguimientos")
  @Roles("postulante")
  @HttpCode(200)
  listarMisSeguimientos(
    @CurrentUser() user: AuthUser,
    @Query() query: D.ListarMisSeguimientosQuery,
  ) {
    return this.service.listarMisSeguimientos(user, query);
  }

  @Get("seguimientos/:seguimientoId")
  @Roles("tutor", "coordinador", "admin", "postulante")
  @HttpCode(200)
  obtenerSeguimiento(
    @CurrentUser() user: AuthUser,
    @Param("seguimientoId", ParseUUIDPipe) seguimientoId: string,
  ) {
    return this.service.obtenerSeguimiento(user, seguimientoId);
  }

  @Post("seguimientos/:seguimientoId/respuesta")
  @Roles("postulante", "tutor")
  @HttpCode(200)
  responderSeguimiento(
    @CurrentUser() user: AuthUser,
    @Param("seguimientoId", ParseUUIDPipe) seguimientoId: string,
    @Body() body: D.ResponderSeguimiento,
  ) {
    return this.service.responderSeguimiento(user, seguimientoId, body);
  }

  @Post("seguimientos/:seguimientoId/compromisos")
  @Roles("tutor")
  @HttpCode(201)
  agregarCompromiso(
    @CurrentUser() user: AuthUser,
    @Param("seguimientoId", ParseUUIDPipe) seguimientoId: string,
    @Body() body: D.CrearCompromiso,
  ) {
    return this.service.agregarCompromiso(user, seguimientoId, body);
  }

  @Patch("seguimientos/:seguimientoId/compromisos/:compromisoId")
  @Roles("tutor")
  @HttpCode(200)
  actualizarCompromiso(
    @CurrentUser() user: AuthUser,
    @Param("seguimientoId", ParseUUIDPipe) seguimientoId: string,
    @Param("compromisoId", ParseUUIDPipe) compromisoId: string,
    @Body() body: D.ActualizarCompromiso,
  ) {
    return this.service.actualizarCompromiso(
      user,
      seguimientoId,
      compromisoId,
      body,
    );
  }
}
