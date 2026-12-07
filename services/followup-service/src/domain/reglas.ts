/**
 * Reglas puras de avance y semáforo de riesgo (docs/business-rules.md §1, §2 y §9).
 *
 * Contrato TDD: Claude define las firmas y las pruebas (test/reglas.spec.ts); Codex implementa
 * el cuerpo de cada función hasta que todas pasen. No cambies las firmas ni los tipos sin la
 * directora técnica. Estas funciones no leen la base, el reloj ni variables de entorno: todo
 * llega por parámetro, para que el resultado dependa solo de la entrada.
 *
 * Convenciones de tiempo (todas fijas, America/Guayaquil = UTC−5, sin horario de verano):
 * - Los "días" son días de calendario en America/Guayaquil (diferencia entre fechas locales,
 *   no bloques de 24 h). Ver `diasCalendario`.
 * - Las horas de un seguimiento sin respuesta sí son horas reales transcurridas.
 *
 * Redondeo: avance y avanceEsperado se redondean a 2 decimales y la brecha se calcula con esos
 * valores ya redondeados (así una brecha de "exactamente 20" no queda en 20.000000000000004).
 */

export type NivelRiesgo = "SIN_RIESGO" | "BAJO" | "MEDIO" | "ALTO";

export type EstadoProceso =
  | "POR_INICIAR"
  | "EN_CURSO"
  | "COMPLETADO"
  | "SIN_ACTIVIDADES"
  | "VENCIDO";

/** Mismos códigos que `MotivoRiesgo.codigo` en contracts/openapi/followup-service.yaml. */
export type CodigoMotivo =
  | "CURSO_NO_INICIADO"
  | "COMPLETADO"
  | "PLAZO_VENCIDO"
  | "BRECHA_ALTA"
  | "INACTIVIDAD"
  | "SEGUIMIENTOS_SIN_RESPUESTA"
  | "MITAD_PLAZO_SIN_EVIDENCIA"
  | "BRECHA_MEDIA"
  | "SIN_MOTIVOS";

/** Valores (param) de business-rules: en ejecución se leen de academic (`/internal/v1/parametros`). */
export interface Parametros {
  /** Brecha estrictamente mayor que este valor → ALTO. */
  brechaAlta: number;
  /** Días sin actividad mayores o iguales → ALTO. */
  diasInactividad: number;
  /** Seguimientos sin respuesta mayores o iguales → ALTO. */
  seguimientosSinRespuesta: number;
  /** Horas desde el seguimiento para contarlo como sin respuesta (≥). */
  horasSinRespuesta: number;
  /** Avance mínimo para "aprobado" (≥), además de todas las obligatorias aprobadas. */
  avanceAprobacion: number;
}

export const PARAMETROS_POR_DEFECTO: Parametros = {
  brechaAlta: 20,
  diasInactividad: 7,
  seguimientosSinRespuesta: 2,
  horasSinRespuesta: 72,
  avanceAprobacion: 70,
};

/**
 * Clave en la tabla `parametro` de academic para cada valor. followup los lee de
 * `GET /internal/v1/parametros` y guarda los últimos valores leídos; si academic no responde,
 * usa los últimos conocidos y, si nunca los obtuvo, PARAMETROS_POR_DEFECTO (con un warning en el log).
 */
export const CLAVES_PARAMETROS: Record<keyof Parametros, string> = {
  brechaAlta: "BRECHA_RIESGO_ALTO",
  diasInactividad: "DIAS_INACTIVIDAD_RIESGO_ALTO",
  seguimientosSinRespuesta: "SEGUIMIENTOS_SIN_RESPUESTA_RIESGO_ALTO",
  horasSinRespuesta: "HORAS_SEGUIMIENTO_SIN_RESPUESTA",
  avanceAprobacion: "AVANCE_MINIMO_APROBACION",
};

export interface Actividad {
  id: string;
  ponderacion: number;
  obligatoria: boolean;
}

/** Cada versión cargada de cada evidencia (también las rechazadas y las que están en revisión). */
export interface Evidencia {
  actividadId: string;
  version: number;
  estado: "EN_REVISION" | "APROBADA" | "RECHAZADA";
}

export interface Seguimiento {
  requiereRespuesta: boolean;
  fechaHora: Date;
  respondidoEn: Date | null;
}

export interface Inscripcion {
  fechaInscripcion: Date;
  fechaInicioCurso: Date;
  /** Fecha límite del curso o la prórroga vigente (ver `fechaLimiteEfectiva`). */
  fechaLimiteEfectiva: Date;
  /** Actividades vigentes del curso (sin las eliminadas). */
  actividades: Actividad[];
  evidencias: Evidencia[];
  /** Última carga de evidencia o respuesta a un seguimiento. Iniciar sesión NO cuenta. */
  ultimaActividad: Date | null;
  seguimientos: Seguimiento[];
}

export interface Avance {
  /** 0–100. Σ ponderación de actividades con alguna evidencia APROBADA / Σ ponderación total × 100. */
  avance: number;
  /** 0–100. min(100, díasDesdeInscripción / díasDesdeInscripciónHastaFechaLimiteEfectiva × 100). */
  avanceEsperado: number;
  /** avanceEsperado − avance, en puntos (puede ser negativa). */
  brecha: number;
  /** fechaLimiteEfectiva − hoy, en días de calendario. Negativo si venció. */
  diasRestantes: number;
  estadoProceso: EstadoProceso;
  /** avance ≥ avanceAprobacion y todas las obligatorias aprobadas. */
  aprobado: boolean;
  actividadesTotal: number;
  actividadesAprobadas: number;
  actividadesPendientes: number;
  obligatoriasPendientes: number;
}

export interface Motivo {
  codigo: CodigoMotivo;
  /** Texto legible, por ejemplo "Brecha de 25 puntos". */
  descripcion: string;
  nivel: NivelRiesgo;
  /** Valor medido (puntos, días o cantidad), cuando aplica. */
  valor?: number;
}

export interface Semaforo {
  /** El más grave de los motivos (ALTO > MEDIO > BAJO). */
  nivel: NivelRiesgo;
  /** Todos los motivos que se cumplen; nunca vacío (SIN_MOTIVOS si no hay ninguno). */
  motivos: Motivo[];
}

const pendiente = (nombre: string): never => {
  throw new Error(`No implementado: ${nombre} (TDD, ver test/reglas.spec.ts)`);
};

/** Días de calendario entre dos instantes, comparando sus fechas locales en America/Guayaquil. */
export function diasCalendario(_desde: Date, _hasta: Date): number {
  return pendiente("diasCalendario");
}

/** La prórroga vigente reemplaza a la fecha del curso (aunque la original ya haya vencido). */
export function fechaLimiteEfectiva(
  _fechaLimiteCurso: Date,
  _prorrogaVigente: Date | null,
): Date {
  return pendiente("fechaLimiteEfectiva");
}

/**
 * Estado del proceso, en este orden: POR_INICIAR (ahora < inicio del curso), SIN_ACTIVIDADES,
 * COMPLETADO (avance 100), VENCIDO (diasRestantes < 0 con pendientes), EN_CURSO.
 */
export function calcularAvance(
  _inscripcion: Inscripcion,
  _ahora: Date,
  _parametros: Parametros = PARAMETROS_POR_DEFECTO,
): Avance {
  return pendiente("calcularAvance");
}

/**
 * Semáforo de business-rules §2. Excepciones primero: curso no iniciado → SIN_RIESGO
 * (solo CURSO_NO_INICIADO); avance 100 → BAJO (solo COMPLETADO). Si no, se evalúan TODAS las
 * condiciones 1–6, se guardan todos los motivos y el nivel es el más grave; sin motivos → BAJO
 * con SIN_MOTIVOS.
 * - Inactividad: días desde max(ultimaActividad, fechaInscripcion) hasta ahora.
 * - Mitad del plazo: díasDesdeInscripción > díasDesdeInscripciónHastaFechaLimiteEfectiva / 2
 *   y ninguna evidencia cargada (de cualquier estado).
 */
export function evaluarRiesgo(
  _inscripcion: Inscripcion,
  _ahora: Date,
  _parametros: Parametros = PARAMETROS_POR_DEFECTO,
): Semaforo {
  return pendiente("evaluarRiesgo");
}
