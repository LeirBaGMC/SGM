import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/shared/api/useApi";
import type { Rol } from "./roles";

export interface PerfilPostulante {
  tipoIdentificacion: "CEDULA" | "PASAPORTE";
  numeroIdentificacion: string;
  fechaNacimiento?: string | null;
  tituloTercerNivel?: string | null;
  institucionTitulo?: string | null;
  aniosExperiencia?: number | null;
  ciudad?: string | null;
  telefono?: string | null;
}

export interface EstadoConsentimiento {
  vigente: boolean;
  requiereAceptacion: boolean;
  version?: string | null;
  aceptadoEn?: string | null;
  revocadoEn?: string | null;
}

export interface Me {
  usuario: {
    id: string;
    email: string;
    nombres: string;
    apellidos: string;
    roles: Rol[];
    activo: boolean;
    perfilCompleto: boolean;
  };
  perfil: PerfilPostulante | null;
  consentimiento: EstadoConsentimiento;
}

/**
 * GET /me registra al usuario en academic en su primer ingreso (contrato academic-service).
 * Las demás pantallas dependen de ese registro, por eso se pide antes de mostrarlas.
 */
export function useMe(sub: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: ["academic", "me", sub],
    queryFn: ({ signal }) => api.get<Me>("academic", "/me", { signal }),
    enabled: Boolean(sub),
    staleTime: 5 * 60_000,
  });
}
