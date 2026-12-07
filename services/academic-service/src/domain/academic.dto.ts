import { ID_REGEX } from "@sgm/auth";
import { Type, Transform } from "class-transformer";
import {
  ValidateIf,
  IsDefined,
  IsObject,
  ValidateNested,
  IsArray,
  ArrayMinSize,
  ArrayUnique,
  IsIn,
  IsString,
  IsBoolean,
  IsInt,
  IsNumber,
  IsISO8601,
  Matches,
  Min,
  Max,
  MinLength,
  MaxLength,
} from "class-validator";

export class CrearProrrogaDto {
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaLimiteNueva!: string;
  @IsString()
  @MinLength(1)
  motivo!: string;
}

export class ListarProrrogasQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  size?: number;
}

export class ReasignarTutorDto {
  @IsString()
  @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." })
  tutorId!: string;
  @IsString()
  motivo!: string;
}

export class CancelarInscripcionDto {
  @IsString()
  @MinLength(1)
  motivo!: string;
}

export class InscribirseAsignadoDto {
  @IsString()
  @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." })
  asignacionId!: string;
}

export class InscribirEnNombreDto {
  @IsString()
  @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." })
  asignacionId!: string;
  @IsString()
  @MinLength(1)
  motivo!: string;
}

export class ListarInscripcionesQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." })
  programaId?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." })
  convocatoriaId?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." })
  cursoId?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." })
  tutorId?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsIn(["ACTIVA", "CANCELADA"])
  estado?: "ACTIVA" | "CANCELADA";
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  size?: number;
}

export class AsignarCursoDto {
  @IsString()
  @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." })
  cursoId!: string;
  @IsString()
  @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." })
  tutorId!: string;
}

export class ListarPostulacionesProgramaQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @IsBoolean()
  @Transform(({ value }) =>
    value === "true" ? true : value === "false" ? false : value,
  )
  sinAsignar?: boolean;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  size?: number;
}

export class CrearPostulacionDto {
  @IsString()
  @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." })
  programaId!: string;
}

export class ListarMisPostulacionesQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  size?: number;
}

export class ActualizarParametrosDtoItemsItem {
  @IsString()
  clave!: string;
  @IsString()
  valor!: string;
}

export class ActualizarParametrosDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ActualizarParametrosDtoItemsItem)
  items!: ActualizarParametrosDtoItemsItem[];
}

export class ActualizarActividadDto {
  @ValidateIf((_o, v) => v !== undefined)
  @IsIn(["CERTIFICADO", "PROYECTO"])
  tipo?: "CERTIFICADO" | "PROYECTO";
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  nombre?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  descripcion?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsBoolean()
  obligatoria?: boolean;
  @ValidateIf((_o, v) => v !== undefined)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Max(100)
  @Min(0 + Number.EPSILON)
  ponderacion?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaLimite?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  orden?: number;
}

export class GuardarPonderacionesDtoItemsItem {
  @IsString()
  @Matches(ID_REGEX, { message: "$property debe ser un identificador válido." })
  actividadId!: string;
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Max(100)
  @Min(0 + Number.EPSILON)
  ponderacion!: number;
}

export class GuardarPonderacionesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GuardarPonderacionesDtoItemsItem)
  items!: GuardarPonderacionesDtoItemsItem[];
}

export class CrearActividadDto {
  @IsIn(["CERTIFICADO", "PROYECTO"])
  tipo!: "CERTIFICADO" | "PROYECTO";
  @IsString()
  nombre!: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  descripcion?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsBoolean()
  obligatoria?: boolean;
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Max(100)
  @Min(0 + Number.EPSILON)
  ponderacion!: number;
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaLimite!: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  orden?: number;
}

export class ActualizarCursoDto {
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  nombre?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  descripcion?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaInicio?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaLimite?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsIn(["BORRADOR", "PUBLICADO", "ARCHIVADO"])
  estado?: "BORRADOR" | "PUBLICADO" | "ARCHIVADO";
}

export class CrearCursoDto {
  @IsString()
  nombre!: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  descripcion?: string;
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaInicio!: string;
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaLimite!: string;
}

export class ListarCursosQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @IsIn(["BORRADOR", "PUBLICADO", "ARCHIVADO"])
  estado?: "BORRADOR" | "PUBLICADO" | "ARCHIVADO";
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  size?: number;
}

export class ActualizarConvocatoriaDto {
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  nombre?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaInicio?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaCierre?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  cupos?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100)
  avanceMinimo?: number;
}

export class CrearConvocatoriaDto {
  @IsString()
  nombre!: string;
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaInicio!: string;
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaCierre!: string;
  @IsInt()
  @Min(1)
  cupos!: number;
  @ValidateIf((_o, v) => v !== undefined)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100)
  avanceMinimo?: number;
}

export class ListarConvocatoriasQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @IsIn(["BORRADOR", "PUBLICADA", "CERRADA"])
  estado?: "BORRADOR" | "PUBLICADA" | "CERRADA";
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  size?: number;
}

export class AsignarCoordinadoresDto {
  @IsArray()
  @ArrayUnique()
  @Matches(ID_REGEX, { each: true, message: "Cada valor de $property debe ser un identificador válido." })
  coordinadorIds!: string[];
}

export class ActualizarProgramaDto {
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  nombre?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  descripcion?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsBoolean()
  activo?: boolean;
}

export class ListarProgramasAbiertosQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  size?: number;
}

export class CrearProgramaDto {
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  nombre!: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  descripcion?: string;
}

export class ListarProgramasQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @IsBoolean()
  @Transform(({ value }) =>
    value === "true" ? true : value === "false" ? false : value,
  )
  activo?: boolean;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  q?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  size?: number;
}

export class AceptarConsentimientoDto {
  @IsString()
  version!: string;
}

export class ActualizarPerfilDtoPerfil {
  @IsIn(["CEDULA", "PASAPORTE"])
  tipoIdentificacion!: "CEDULA" | "PASAPORTE";
  @IsString()
  numeroIdentificacion!: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fechaNacimiento?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  tituloTercerNivel?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  institucionTitulo?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(0)
  aniosExperiencia?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  ciudad?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  telefono?: string;
}

export class ActualizarPerfilDto {
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  nombres?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  apellidos?: string;
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => ActualizarPerfilDtoPerfil)
  perfil!: ActualizarPerfilDtoPerfil;
}

export class ListarTutoresQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  q?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  size?: number;
}

export class AsignarRolesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsIn(["admin", "coordinador", "tutor", "postulante"], { each: true })
  roles!: ("admin" | "coordinador" | "tutor" | "postulante")[];
}

export class ActualizarUsuarioDto {
  @IsBoolean()
  activo!: boolean;
}

export class ListarUsuariosQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @IsIn(["admin", "coordinador", "tutor", "postulante"])
  rol?: "admin" | "coordinador" | "tutor" | "postulante";
  @ValidateIf((_o, v) => v !== undefined)
  @IsBoolean()
  @Transform(({ value }) =>
    value === "true" ? true : value === "false" ? false : value,
  )
  activo?: boolean;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  q?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  size?: number;
}
