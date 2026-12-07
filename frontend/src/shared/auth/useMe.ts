import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/shared/api/useApi";
import type { Rol } from "./roles";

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
  perfil: unknown;
  consentimiento?: unknown;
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
