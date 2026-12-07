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
