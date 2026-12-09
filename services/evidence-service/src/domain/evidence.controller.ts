import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  Query,
  UseInterceptors,
  UploadedFile,
  HttpCode,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { CurrentUser, Roles, ParseIdPipe, ID_REGEX } from "@sgm/auth";
import { Transform } from "class-transformer";
import {
  Matches,
  IsIn,
  IsInt,
  IsBoolean,
  IsOptional,
  IsString,
  Max,
  Min,
} from "class-validator";
import { EvidenceService } from "./evidence.service";
import { MB } from "./storage";
import type { Upload } from "./storage";
import type { AuthUser } from "@sgm/auth";
const types = [
  "CEDULA_PASAPORTE",
  "TITULO_GRADO",
  "RECORD_ACADEMICO",
  "HOJA_VIDA",
  "CERTIFICADO_IDIOMA",
  "CARTA_MOTIVACION",
  "CARTA_RECOMENDACION",
  "CERTIFICADO_CURSO",
];
const states = ["PENDIENTE", "EN_REVISION", "APROBADA", "RECHAZADA"];
const readers = ["admin", "coordinador", "tutor", "postulante"] as const;
const integer = () =>
  Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  );
class Page {
  @IsOptional() @integer() @IsInt() @Min(1) @Max(2147483647) page?: number;
  @IsOptional() @integer() @IsInt() @Min(1) @Max(100) size?: number;
}
class Documents extends Page {
  @IsOptional() @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." }) postulanteId?: string;
  @IsOptional() @IsIn(types) tipo?: string;
}
class Evidences extends Page {
  @IsOptional() @IsIn(states) estado?: string;
  @IsOptional() @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." }) actividadId?: string;
  @IsOptional()
  @Transform(({ value }) =>
    value === "true" ? true : value === "false" ? false : value,
  )
  @IsBoolean()
  soloUltima?: boolean;
}
class Pending extends Page {
  @IsOptional() @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." }) inscripcionId?: string;
  @IsOptional() @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." }) cursoId?: string;
}
class DocumentUpload {
  @IsIn(types) tipo!: string;
  @IsOptional() @integer() @IsInt() @Min(1) @Max(2147483647) numero?: number;
}
class EvidenceUpload {
  @IsOptional() @IsString() comentario?: string;
}
class Review {
  @IsOptional() @IsString() observacion?: string;
}
const upload = (max: number, fields: number) =>
  FileInterceptor("archivo", {
    limits: { fileSize: max + 1, files: 1, fields },
  });
@Controller()
export class EvidenceController {
  constructor(private readonly service: EvidenceService) {}
  @Get("documentos")
  @Roles(...readers)
  documents(@CurrentUser() u: AuthUser, @Query() q: Documents) {
    return this.service.documents(u, q);
  }
  @Post("documentos")
  @Roles("postulante")
  @UseInterceptors(upload(10 * MB, 2))
  putDocument(
    @CurrentUser() u: AuthUser,
    @Body() b: DocumentUpload,
    @UploadedFile() f?: Upload,
  ) {
    return this.service.uploadDocument(u, b.tipo, b.numero ?? 1, f);
  }
  @Get("documentos/:id")
  @Roles(...readers)
  document(@CurrentUser() u: AuthUser, @Param("id", ParseIdPipe) id: string) {
    return this.service.document(u, id);
  }
  @Get("documentos/:id/descarga")
  @Roles(...readers)
  signDocument(
    @CurrentUser() u: AuthUser,
    @Param("id", ParseIdPipe) id: string,
  ) {
    return this.service.document(u, id, true);
  }
  @Post("inscripciones/:id/actividades/:activity/evidencias")
  @Roles("postulante")
  @UseInterceptors(upload(25 * MB, 1))
  putEvidence(
    @CurrentUser() u: AuthUser,
    @Param("id", ParseIdPipe) id: string,
    @Param("activity", ParseIdPipe) activity: string,
    @Body() b: EvidenceUpload,
    @UploadedFile() f?: Upload,
  ) {
    return this.service.uploadEvidence(u, id, activity, b.comentario, f);
  }
  @Get("inscripciones/:id/evidencias")
  @Roles(...readers)
  list(
    @CurrentUser() u: AuthUser,
    @Param("id", ParseIdPipe) id: string,
    @Query() q: Evidences,
  ) {
    return this.service.list(u, id, q);
  }
  @Get("evidencias/:id")
  @Roles(...readers)
  detail(@CurrentUser() u: AuthUser, @Param("id", ParseIdPipe) id: string) {
    return this.service.detail(u, id);
  }
  @Get("evidencias/:id/descarga")
  @Roles(...readers)
  signEvidence(
    @CurrentUser() u: AuthUser,
    @Param("id", ParseIdPipe) id: string,
  ) {
    return this.service.detail(u, id, true);
  }
  @Post("evidencias/:id/aprobacion")
  @Roles("tutor", "coordinador")
  @HttpCode(200)
  approve(
    @CurrentUser() u: AuthUser,
    @Param("id", ParseIdPipe) id: string,
    @Body() b: Review,
  ) {
    return this.service.review(u, id, true, b?.observacion);
  }
  @Post("evidencias/:id/rechazo")
  @Roles("tutor", "coordinador")
  @HttpCode(200)
  reject(
    @CurrentUser() u: AuthUser,
    @Param("id", ParseIdPipe) id: string,
    @Body() b: Review,
  ) {
    return this.service.review(u, id, false, b?.observacion);
  }
  @Get("tutor/evidencias-por-revisar")
  @Roles("tutor", "coordinador")
  pending(@CurrentUser() u: AuthUser, @Query() q: Pending) {
    return this.service.pending(u, q);
  }
}
