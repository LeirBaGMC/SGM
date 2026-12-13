import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/shared/api/useApi";
import type { Pagina } from "@/shared/api/cliente";
import type { AvanceInscripcion, PostulanteDelTutor, Riesgo } from "./tipos";

export const CLAVE_AVANCES = ["followup", "me", "avances"] as const;

/** Mis inscripciones con su avance (followup). Es la lista de inscripciones del postulante. */
export function useMisAvances(inscripcionEsperada?: string) {
  const api = useApi();
  const [esperarHasta] = useState(() => Date.now() + 15_000);
  return useQuery<Pagina<AvanceInscripcion>>({
    queryKey: [...CLAVE_AVANCES],
    refetchInterval: ({ state }) =>
      inscripcionEsperada &&
      state.status === "success" &&
      !state.data?.items.some((avance) => avance.inscripcionId === inscripcionEsperada) &&
      Date.now() < esperarHasta
        ? 1500
        : false,
    queryFn: ({ signal }) => api.get<Pagina<AvanceInscripcion>>("followup", "/me/avances", { query: { size: 100 }, signal }),
  });
}

export function useRiesgo(inscripcionId: string) {
  const api = useApi();
  return useQuery({
    queryKey: ["followup", "riesgo", inscripcionId],
    queryFn: ({ signal }) => api.get<Riesgo>("followup", `/inscripciones/${inscripcionId}/riesgo`, { signal }),
  });
}

export const CLAVE_MIS_POSTULANTES = ["followup", "tutor", "postulantes"] as const;

/** Postulantes asignados al tutor, con nombres de postulante y curso (followup). */
export function useMisPostulantes(habilitado = true) {
  const api = useApi();
  return useQuery({
    enabled: habilitado,
    queryKey: [...CLAVE_MIS_POSTULANTES],
    queryFn: ({ signal }) => api.get<Pagina<PostulanteDelTutor>>("followup", "/tutor/postulantes", { query: { size: 100 }, signal }),
  });
}
