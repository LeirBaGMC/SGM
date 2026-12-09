import type { Rol } from "@/shared/auth/roles";

export interface UsuarioResumen {
  id: string;
  nombres: string;
  apellidos: string;
  email: string;
}

export interface Usuario extends UsuarioResumen {
  roles: Rol[];
  activo: boolean;
}

export interface Programa {
  id: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  coordinadores?: UsuarioResumen[];
  creadoEn?: string;
}

export type TipoParametro = "INT" | "DECIMAL" | "TEXT" | "BOOL" | "LISTA_INT" | "LISTA_TEXTO";

export interface Parametro {
  clave: string;
  valor: string;
  tipoDato: TipoParametro;
  descripcion?: string | null;
  actualizadoEn?: string;
}

export const nombreCompleto = (u: UsuarioResumen) => `${u.nombres} ${u.apellidos}`.trim() || u.email;

export type EstadoConvocatoria = "BORRADOR" | "PUBLICADA" | "CERRADA";
export type EstadoCurso = "BORRADOR" | "PUBLICADO" | "ARCHIVADO";
export type TipoActividad = "CERTIFICADO" | "PROYECTO";
export type EstadoInscripcion = "ACTIVA" | "CANCELADA";

export interface Convocatoria {
  id: string;
  programaId: string;
  nombre: string;
  fechaInicio: string;
  fechaCierre: string;
  cupos: number;
  inscritos?: number;
  avanceMinimo: number;
  estado: EstadoConvocatoria;
  bloqueada: boolean;
}

export interface Curso {
  id: string;
  convocatoriaId: string;
  nombre: string;
  descripcion: string | null;
  fechaInicio: string;
  fechaLimite: string;
  estado: EstadoCurso;
  sumaPonderaciones: number;
}

export interface Actividad {
  id: string;
  cursoId: string;
  tipo: TipoActividad;
  nombre: string;
  descripcion: string | null;
  obligatoria: boolean;
  ponderacion: number;
  fechaLimite: string;
  orden: number;
}

export interface ListaActividades {
  items: Actividad[];
  sumaPonderaciones: number;
}

export interface Asignacion {
  id: string;
  postulacionId: string;
  postulanteId: string;
  cursoId: string;
  tutorId: string;
  asignadoEn: string;
  inscripcionId: string | null;
}

export interface Postulacion {
  id: string;
  postulanteId: string;
  postulante?: UsuarioResumen;
  programaId: string;
  programaNombre?: string;
  creadaEn: string;
  asignacion: Asignacion | null;
}

/** Datos de contacto y formación del postulante (solo en GET /inscripciones/{id}). */
export interface ContactoPostulante {
  nombres: string;
  apellidos: string;
  email: string;
  telefono?: string | null;
  ciudad?: string | null;
  tituloTercerNivel?: string | null;
  institucionTitulo?: string | null;
  aniosExperiencia?: number | null;
}

export interface Inscripcion {
  postulante?: ContactoPostulante | null;
  id: string;
  postulanteId: string;
  cursoId: string;
  convocatoriaId: string;
  programaId: string;
  tutorId: string | null;
  estado: EstadoInscripcion;
  fechaInscripcion: string;
  fechaLimiteEfectiva: string;
}
