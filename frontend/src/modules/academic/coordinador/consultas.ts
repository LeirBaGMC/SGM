import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/shared/api/useApi";
import type { Pagina } from "@/shared/api/cliente";
import type { Convocatoria, Curso, Programa, UsuarioResumen } from "../tipos";

/** Claves de TanStack Query: invalidar un prefijo recarga todo lo que cuelga de él. */
export const CLAVES = {
  programas: ["academic", "programas"] as const,
  convocatorias: ["academic", "convocatorias"] as const,
  cursos: ["academic", "cursos"] as const,
  actividades: ["academic", "actividades"] as const,
  postulaciones: ["academic", "postulaciones"] as const,
  inscripciones: ["academic", "inscripciones"] as const,
  tutores: ["academic", "tutores"] as const,
};

export function usePrograma(id: string) {
  const api = useApi();
  return useQuery({
    queryKey: [...CLAVES.programas, "uno", id],
    queryFn: ({ signal }) => api.get<Programa>("academic", `/programas/${id}`, { signal }),
    enabled: !!id,
  });
}

export function useConvocatoria(id: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: [...CLAVES.convocatorias, "una", id],
    queryFn: ({ signal }) => api.get<Convocatoria>("academic", `/convocatorias/${id}`, { signal }),
    enabled: !!id,
  });
}

export function useCurso(id: string) {
  const api = useApi();
  return useQuery({
    queryKey: [...CLAVES.cursos, "uno", id],
    queryFn: ({ signal }) => api.get<Curso>("academic", `/cursos/${id}`, { signal }),
  });
}

/** Tutores activos (máximo 100: suficiente para un preparatorio). */
export function useTutores() {
  const api = useApi();
  return useQuery({
    queryKey: [...CLAVES.tutores],
    queryFn: ({ signal }) => api.get<Pagina<UsuarioResumen>>("academic", "/tutores", { query: { size: 100 }, signal }),
    staleTime: 60_000,
  });
}
