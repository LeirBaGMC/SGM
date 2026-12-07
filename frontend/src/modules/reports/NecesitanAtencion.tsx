import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useApi } from "@/shared/api/useApi";
import type { Pagina } from "@/shared/api/cliente";
import { formatearFecha } from "@/shared/fechas";
import { ErrorEstado, Esqueleto } from "@/shared/ui/Estados";
import { AlertTriangle } from "lucide-react";
import { TONO } from "@/shared/ui/tonos";
import { Semaforo } from "@/shared/ui/Semaforo";
import { Tabla, type Columna } from "@/shared/ui/Tabla";
import { Tarjeta } from "@/shared/ui/Tarjeta";
import type {
  Curso,
  Inscripcion,
  Postulacion,
  UsuarioResumen,
} from "@/modules/academic/tipos";
import { textoMotivo, type Riesgo } from "@/modules/followup/tipos";
import type { ValorFiltros } from "./Filtros";

/** Máximo de inscripciones que se revisan: el preparatorio tiene decenas, no miles. */
const MAX = 100;

export type NivelAtencion = "ALTO" | "MEDIO";

export interface FilaAtencion {
  inscripcionId: string;
  postulante: string;
  curso: string;
  tutor: string;
  nivel: NivelAtencion;
  motivo: string;
  plazo: string;
}

const nombre = (u: UsuarioResumen | undefined) =>
  u ? `${u.nombres} ${u.apellidos}`.trim() : undefined;

/** Une inscripciones, semáforos y nombres; deja solo riesgo alto y medio, del más grave al de plazo más cercano. */
export function filasAtencion(
  inscripciones: Inscripcion[],
  riesgos: Map<string, Riesgo>,
  postulantes: Map<string, string>,
  cursos: Map<string, string>,
  tutores: Map<string, string>,
): FilaAtencion[] {
  return inscripciones
    .flatMap((i): FilaAtencion[] => {
      const r = riesgos.get(i.id);
      if (!r || (r.nivel !== "ALTO" && r.nivel !== "MEDIO")) return [];
      const motivos = r.motivos.filter((m) => m.codigo !== "SIN_MOTIVOS");
      const principal = motivos.find((m) => m.nivel === r.nivel) ?? motivos[0];
      return [
        {
          inscripcionId: i.id,
          postulante: postulantes.get(i.postulanteId) ?? "Postulante",
          curso: cursos.get(i.cursoId) ?? "Curso",
          tutor: (i.tutorId && tutores.get(i.tutorId)) || "Sin tutor",
          nivel: r.nivel,
          motivo: principal ? textoMotivo(principal) : "—",
          plazo: i.fechaLimiteEfectiva,
        },
      ];
    })
    .sort((a, b) =>
      a.nivel === b.nivel
        ? a.plazo.localeCompare(b.plazo)
        : a.nivel === "ALTO"
          ? -1
          : 1,
    );
}

const columnas: Columna<FilaAtencion>[] = [
  {
    clave: "postulante",
    titulo: "Postulante",
    celda: (f) => <span className="font-medium">{f.postulante}</span>,
  },
  {
    clave: "riesgo",
    titulo: "Riesgo",
    celda: (f) => <Semaforo nivel={f.nivel} />,
  },
  { clave: "motivo", titulo: "Motivo principal", celda: (f) => f.motivo },
  {
    clave: "curso",
    titulo: "Curso",
    prioridad: "secundaria",
    celda: (f) => f.curso,
  },
  {
    clave: "tutor",
    titulo: "Tutor",
    prioridad: "secundaria",
    celda: (f) => f.tutor,
  },
  {
    clave: "plazo",
    titulo: "Plazo",
    prioridad: "secundaria",
    celda: (f) => formatearFecha(f.plazo),
  },
];

/** Inscripciones activas con su semáforo (academic + followup). La comparten la lista y los gráficos del dashboard. */
export function useInscripcionesActivas(filtros: ValorFiltros) {
  const api = useApi();
  const inscripciones = useQuery({
    queryKey: [
      "academic",
      "inscripciones",
      "atencion",
      filtros.programaId,
      filtros.convocatoriaId,
      filtros.cursoId,
    ],
    queryFn: ({ signal }) =>
      api.get<Pagina<Inscripcion>>("academic", "/inscripciones", {
        query: {
          estado: "ACTIVA",
          programaId: filtros.programaId || undefined,
          convocatoriaId: filtros.convocatoriaId || undefined,
          cursoId: filtros.cursoId || undefined,
          size: MAX,
        },
        signal,
      }),
    refetchInterval: 30_000,
  });
  const lista = useMemo(
    () => inscripciones.data?.items ?? [],
    [inscripciones.data],
  );
  const consultas = useQueries({
    queries: lista.map((i) => ({
      queryKey: ["followup", "riesgo", i.id],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.get<Riesgo>("followup", `/inscripciones/${i.id}/riesgo`, {
          signal,
        }),
      staleTime: 25_000,
      retry: false,
    })),
  });
  const riesgos = new Map(
    consultas.flatMap((r) =>
      r.data ? [[r.data.inscripcionId, r.data] as const] : [],
    ),
  );
  const fallidas = consultas.filter((r) => r.isError);
  return {
    inscripciones,
    lista,
    riesgos,
    cargandoRiesgos: consultas.some((r) => r.isLoading),
    /** Semáforos que no se pudieron calcular: la lista no debe presentarse como completa. */
    riesgosFallidos: fallidas.length,
    reintentarRiesgos: () => fallidas.forEach((r) => void r.refetch()),
    /** Hay más inscripciones activas que las revisadas (se piden como máximo MAX). */
    totalActivas: inscripciones.data?.total ?? lista.length,
  };
}

/** Aviso visible cuando faltan datos: evita mostrar "Nadie en riesgo" si en realidad no se pudo comprobar. */
export function AvisoIncompleto({
  fallidos,
  revisadas,
  total,
  reintentar,
}: {
  fallidos: number;
  revisadas: number;
  total: number;
  reintentar: () => void;
}) {
  if (fallidos === 0 && total <= revisadas) return null;
  return (
    <div
      role="status"
      className={`mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg p-3 text-sm ${TONO.aviso}`}
    >
      <AlertTriangle aria-hidden className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        {fallidos > 0 &&
          `No se pudo calcular el riesgo de ${fallidos} ${fallidos === 1 ? "inscripción" : "inscripciones"}; la información puede estar incompleta. `}
        {total > revisadas &&
          `Se revisaron ${revisadas} de ${total} inscripciones activas; filtra por programa o curso para ver el resto.`}
      </span>
      {fallidos > 0 && (
        <button
          type="button"
          onClick={reintentar}
          className="font-semibold underline underline-offset-2 hover:no-underline"
        >
          Reintentar
        </button>
      )}
    </div>
  );
}

/** Nombre de cada curso presente en la lista (id → nombre). */
export function useNombresCurso(lista: Inscripcion[]) {
  const api = useApi();
  const cursoIds = [...new Set(lista.map((i) => i.cursoId))];
  const cursos = useQueries({
    queries: cursoIds.map((id) => ({
      queryKey: ["academic", "cursos", "uno", id],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.get<Curso>("academic", `/cursos/${id}`, { signal }),
      staleTime: 60_000,
    })),
  });
  return new Map(
    cursos.flatMap((c) =>
      c.data ? [[c.data.id, c.data.nombre] as const] : [],
    ),
  );
}

/**
 * Lista de quiénes están en riesgo alto o medio, debajo de los indicadores del dashboard.
 * Se arma con endpoints existentes (academic + followup); `nivel` viene de las tarjetas de riesgo.
 */
export function NecesitanAtencion({
  filtros,
  nivel,
}: {
  filtros: ValorFiltros;
  nivel: NivelAtencion | null;
}) {
  const api = useApi();
  const {
    inscripciones,
    lista,
    riesgos,
    cargandoRiesgos,
    riesgosFallidos,
    reintentarRiesgos,
    totalActivas,
  } = useInscripcionesActivas(filtros);
  const nombresCurso = useNombresCurso(lista);

  const programaIds = [...new Set(lista.map((i) => i.programaId))];
  const postulaciones = useQueries({
    queries: programaIds.map((id) => ({
      queryKey: ["academic", "postulaciones", "atencion", id],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.get<Pagina<Postulacion>>(
          "academic",
          `/programas/${id}/postulaciones`,
          { query: { size: MAX }, signal },
        ),
      staleTime: 60_000,
    })),
  });
  const tutores = useQuery({
    queryKey: ["academic", "tutores"],
    queryFn: ({ signal }) =>
      api.get<Pagina<UsuarioResumen>>("academic", "/tutores", {
        query: { size: 100 },
        signal,
      }),
    staleTime: 60_000,
  });

  const filas = filasAtencion(
    lista,
    riesgos,
    new Map(
      postulaciones.flatMap((p) =>
        (p.data?.items ?? []).flatMap((x) => {
          const n = nombre(x.postulante);
          return n ? [[x.postulanteId, n] as const] : [];
        }),
      ),
    ),
    nombresCurso,
    new Map(
      (tutores.data?.items ?? []).map(
        (t) => [t.id, nombre(t) ?? t.email] as const,
      ),
    ),
  );
  const visibles = nivel ? filas.filter((f) => f.nivel === nivel) : filas;

  const titulo =
    nivel === "ALTO"
      ? "Riesgo alto"
      : nivel === "MEDIO"
        ? "Riesgo medio"
        : "Necesitan atención";

  return (
    <Tarjeta>
      <section
        id="necesitan-atencion"
        aria-labelledby="titulo-atencion"
        tabIndex={-1}
        className="outline-none"
      >
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="titulo-atencion" className="text-lg font-semibold">
            {titulo}
          </h2>
          <p className="text-sm text-tinta/70">
            Riesgo alto primero; dentro de cada nivel, el plazo más cercano.
          </p>
        </div>
        {!inscripciones.isError && !inscripciones.isLoading && (
          <AvisoIncompleto
            fallidos={riesgosFallidos}
            revisadas={lista.length}
            total={totalActivas}
            reintentar={reintentarRiesgos}
          />
        )}
        {inscripciones.isError ? (
          <ErrorEstado
            mensaje={inscripciones.error.message}
            reintentar={() => void inscripciones.refetch()}
          />
        ) : inscripciones.isLoading ||
          (cargandoRiesgos && filas.length === 0) ? (
          <Esqueleto filas={3} />
        ) : visibles.length === 0 ? (
          <p className="rounded-lg bg-fondo/50 p-4 text-sm">
            {riesgosFallidos > 0
              ? "No se pudo confirmar quién está en riesgo. Usa Reintentar."
              : nivel
                ? `Nadie en ${titulo.toLowerCase()} con estos filtros.`
                : "Nadie en riesgo alto ni medio con estos filtros."}
          </p>
        ) : (
          <Tabla
            etiqueta={titulo}
            columnas={columnas}
            items={visibles}
            claveFila={(f) => f.inscripcionId}
          />
        )}
      </section>
    </Tarjeta>
  );
}
