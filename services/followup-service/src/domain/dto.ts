import { Transform, Type } from "class-transformer";
import {
  ValidateIf,
  IsString,
  IsIn,
  IsArray,
  ValidateNested,
  IsInt,
  IsBoolean,
  IsUUID,
  IsISO8601,
  Matches,
  Min,
  Max,
  MinLength,
} from "class-validator";
export class ListarMisAvancesQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  @Max(100)
  size?: number;
}

export class ListarMisPostulantesQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @IsIn(["SIN_RIESGO", "BAJO", "MEDIO", "ALTO"])
  riesgo?: "SIN_RIESGO" | "BAJO" | "MEDIO" | "ALTO";
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsUUID()
  cursoId?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  q?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  @Max(100)
  size?: number;
}

export class ListarCasosQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @IsIn([
    "ABIERTO",
    "EN_SEGUIMIENTO",
    "CON_COMPROMISO",
    "CERRADO_RESUELTO",
    "CERRADO_SIN_RESPUESTA",
  ])
  estado?:
    | "ABIERTO"
    | "EN_SEGUIMIENTO"
    | "CON_COMPROMISO"
    | "CERRADO_RESUELTO"
    | "CERRADO_SIN_RESPUESTA";
  @ValidateIf((_o, v) => v !== undefined)
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  @Max(100)
  size?: number;
}

export class CrearCaso {
  @IsString()
  @MinLength(1)
  motivo!: string;
}

export class CambiarEstadoCaso {
  @IsIn([
    "ABIERTO",
    "EN_SEGUIMIENTO",
    "CON_COMPROMISO",
    "CERRADO_RESUELTO",
    "CERRADO_SIN_RESPUESTA",
  ])
  estado!:
    | "ABIERTO"
    | "EN_SEGUIMIENTO"
    | "CON_COMPROMISO"
    | "CERRADO_RESUELTO"
    | "CERRADO_SIN_RESPUESTA";
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  motivo?: string;
}

export class ListarSeguimientosCasoQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  @Max(100)
  size?: number;
}

export class CrearCompromiso {
  @IsString()
  @MinLength(1)
  descripcion!: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaLimite?: string;
}

export class CrearSeguimiento {
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaHora!: string;
  @IsIn(["LLAMADA", "CORREO", "WHATSAPP", "VIDEOCONFERENCIA", "PRESENCIAL"])
  tipoContacto!:
    "LLAMADA" | "CORREO" | "WHATSAPP" | "VIDEOCONFERENCIA" | "PRESENCIAL";
  @IsString()
  @MinLength(1)
  accionRealizada!: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  resultado?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CrearCompromiso)
  compromisos?: CrearCompromiso[];
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  observaciones?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  recomendaciones?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  proximaAccion?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaProximaAccion?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsUUID()
  evidenciaId?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsBoolean()
  requiereRespuesta?: boolean;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  respuestaPostulante?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaRespuesta?: string;
}

export class ListarSeguimientosInscripcionQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @Transform(({ value }) =>
    value === "true" ? true : value === "false" ? false : value,
  )
  @IsBoolean()
  sinRespuesta?: boolean;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  desde?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  hasta?: string;
  @ValidateIf((_o, v) => v !== undefined)
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  @Max(100)
  size?: number;
}

export class ListarMisSeguimientosQuery {
  @ValidateIf((_o, v) => v !== undefined)
  @Transform(({ value }) =>
    value === "true" ? true : value === "false" ? false : value,
  )
  @IsBoolean()
  pendientesDeRespuesta?: boolean;
  @ValidateIf((_o, v) => v !== undefined)
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  page?: number;
  @ValidateIf((_o, v) => v !== undefined)
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  @Max(100)
  size?: number;
}

export class ResponderSeguimiento {
  @IsString()
  @MinLength(1)
  respuesta!: string;
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  fechaRespuesta?: string;
}

export class ActualizarCompromiso {
  @IsBoolean()
  cumplido!: boolean;
}
