import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useApi } from "@/shared/api/useApi";
import type { Pagina } from "@/shared/api/cliente";
import type { Inscripcion, Postulacion } from "@/modules/academic/tipos";
import { useNombresCurso } from "@/modules/reports/NecesitanAtencion";

const MAX = 100;

/**
 * Nombres de postulante y curso por inscripción para el coordinador (academic): la bandeja de evidence
 * no siempre los trae y /tutor/postulantes es solo del tutor.
 */
export function useNombresCoordinador(habilitado: boolean) {
  const api = useApi();
  const inscripciones = useQuery({
    enabled: habilitado,
    queryKey: ["academic", "inscripciones", "revision"],
    queryFn: ({ signal }) =>
      api.get<Pagina<Inscripcion>>("academic", "/inscripciones", {
        query: { estado: "ACTIVA", size: MAX },
        signal,
      }),
    staleTime: 60_000,
  });
  const lista = useMemo(
    () => inscripciones.data?.items ?? [],
    [inscripciones.data],
  );
  const cursos = useNombresCurso(lista);
  const programaIds = [...new Set(lista.map((i) => i.programaId))];
  const postulaciones = useQueries({
    queries: programaIds.map((id) => ({
      queryKey: ["academic", "postulaciones", "revision", id],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.get<Pagina<Postulacion>>(
          "academic",
          `/programas/${id}/postulaciones`,
          { query: { size: MAX }, signal },
        ),
      staleTime: 60_000,
    })),
  });
  const postulantes = new Map(
    postulaciones.flatMap((p) =>
      (p.data?.items ?? []).flatMap((x) =>
        x.postulante
          ? [
              [
                x.postulanteId,
                `${x.postulante.nombres} ${x.postulante.apellidos}`.trim(),
              ] as const,
            ]
          : [],
      ),
    ),
  );
  return new Map(
    lista.map(
      (i) =>
        [
          i.id,
          {
            postulanteNombre: postulantes.get(i.postulanteId),
            cursoNombre: cursos.get(i.cursoId),
          },
        ] as const,
    ),
  );
}
