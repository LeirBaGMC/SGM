import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Circle,
  type LucideIcon,
} from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import { cn } from "@/shared/ui/cn";
import { Esqueleto } from "@/shared/ui/Estados";
import { Tarjeta } from "@/shared/ui/Tarjeta";
import type { Riesgo } from "@/modules/followup/tipos";
import { consultaFiltros, type ValorFiltros } from "./Filtros";
import {
  AvisoIncompleto,
  useInscripcionesActivas,
  useNombresCurso,
} from "./NecesitanAtencion";
import type { Dashboard } from "./tipos";

type Clave = "ALTO" | "MEDIO" | "BAJO" | "SIN_RIESGO";

/** Colores de estado reservados del semáforo (tokens.md): siempre con ícono y texto. */
const CATEGORIAS: {
  clave: Clave;
  texto: string;
  color: string;
  Icono: LucideIcon;
}[] = [
  {
    clave: "ALTO",
    texto: "Riesgo alto",
    color: "var(--color-riesgo-alto)",
    Icono: AlertOctagon,
  },
  {
    clave: "MEDIO",
    texto: "Riesgo medio",
    color: "var(--color-riesgo-medio)",
    Icono: AlertTriangle,
  },
  {
    clave: "BAJO",
    texto: "Riesgo bajo",
    color: "var(--color-riesgo-bajo)",
    Icono: CheckCircle2,
  },
  {
    clave: "SIN_RIESGO",
    texto: "Sin riesgo o por iniciar",
    color: "color-mix(in oklab, var(--color-tinta) 22%, white)",
    Icono: Circle,
  },
];

/** Cuenta inscripciones por nivel; las que aún no tienen semáforo cuentan como "sin riesgo o por iniciar". */
export function contarRiesgos(
  ids: string[],
  riesgos: Map<string, Pick<Riesgo, "nivel">>,
): Record<Clave, number> {
  const c: Record<Clave, number> = {
    ALTO: 0,
    MEDIO: 0,
    BAJO: 0,
    SIN_RIESGO: 0,
  };
  for (const id of ids) {
    const n = riesgos.get(id)?.nivel;
    c[n === "ALTO" || n === "MEDIO" || n === "BAJO" ? n : "SIN_RIESGO"] += 1;
  }
  return c;
}

const R = 42;
const CIRC = 2 * Math.PI * R;
/** Separación de superficie entre segmentos (en unidades del viewBox). */
const HUECO = 1.6;

/** Dona de distribución del riesgo de las inscripciones activas, con leyenda que también es la vista en tabla. */
export function DistribucionRiesgo({ filtros }: { filtros: ValorFiltros }) {
  const {
    inscripciones,
    lista,
    riesgos,
    cargandoRiesgos,
    riesgosFallidos,
    reintentarRiesgos,
    totalActivas,
  } = useInscripcionesActivas(filtros);
  const [activa, setActiva] = useState<Clave | null>(null);
  const conteo = contarRiesgos(
    lista.map((i) => i.id),
    riesgos,
  );
  const total = lista.length;
  const visibles = CATEGORIAS.filter((c) => conteo[c.clave] > 0);

  let acumulado = 0;
  const segmentos = visibles.map((c) => {
    const largo = (conteo[c.clave] / Math.max(total, 1)) * CIRC;
    const s = {
      ...c,
      inicio: acumulado,
      largo: visibles.length > 1 ? Math.max(largo - HUECO, 0.5) : largo,
    };
    acumulado += largo;
    return s;
  });
  const enfoque = activa ? CATEGORIAS.find((c) => c.clave === activa) : null;

  return (
    <Tarjeta className="flex flex-col">
      <h2 className="text-base font-semibold">Distribución del riesgo</h2>
      <p className="text-xs text-tinta/70">
        Inscripciones activas según el semáforo
      </p>
      {!inscripciones.isLoading &&
        (riesgosFallidos > 0 || totalActivas > lista.length) && (
          <div className="mt-3 -mb-1">
            <AvisoIncompleto
              fallidos={riesgosFallidos}
              revisadas={lista.length}
              total={totalActivas}
              reintentar={reintentarRiesgos}
            />
          </div>
        )}
      {inscripciones.isLoading || (cargandoRiesgos && riesgos.size === 0) ? (
        <Esqueleto filas={3} />
      ) : total === 0 ? (
        <p className="mt-4 rounded-lg bg-fondo p-4 text-sm">
          No hay inscripciones activas con estos filtros.
        </p>
      ) : (
        <div className="mt-4 flex flex-1 flex-col items-center gap-5 sm:flex-row sm:items-center">
          <div className="relative size-40 shrink-0">
            <svg
              viewBox="0 0 100 100"
              className="size-full -rotate-90"
              role="img"
              aria-label="Distribución del riesgo"
            >
              <circle
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke="var(--color-suave)"
                strokeWidth="10"
              />
              {segmentos.map((s) => (
                <circle
                  key={s.clave}
                  cx="50"
                  cy="50"
                  r={R}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={activa === s.clave ? 12 : 10}
                  strokeDasharray={`${s.largo} ${CIRC - s.largo}`}
                  strokeDashoffset={-s.inicio}
                  className={cn(
                    "cursor-pointer transition-[stroke-width,opacity] duration-200",
                    activa && activa !== s.clave && "opacity-35",
                  )}
                  onMouseEnter={() => setActiva(s.clave)}
                  onMouseLeave={() => setActiva(null)}
                >
                  <title>{`${s.texto}: ${conteo[s.clave]} de ${total}`}</title>
                </circle>
              ))}
            </svg>
            <div
              className="pointer-events-none absolute inset-0 grid place-items-center text-center"
              aria-live="polite"
            >
              <div>
                <p className="text-3xl font-semibold tabular-nums">
                  {enfoque ? conteo[enfoque.clave] : total}
                </p>
                <p className="max-w-24 text-[11px] leading-tight text-tinta/70">
                  {enfoque ? enfoque.texto : "inscripciones"}
                </p>
              </div>
            </div>
          </div>
          <ul
            className="w-full space-y-1.5 text-sm"
            aria-label="Detalle por nivel de riesgo"
          >
            {CATEGORIAS.map((c) => (
              <li
                key={c.clave}
                onMouseEnter={() => conteo[c.clave] > 0 && setActiva(c.clave)}
                onMouseLeave={() => setActiva(null)}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2 py-1 transition-colors duration-150",
                  activa === c.clave && "bg-fondo",
                )}
              >
                <c.Icono
                  aria-hidden
                  className="size-4 shrink-0"
                  style={{ color: c.color }}
                />
                <span className="flex-1">{c.texto}</span>
                <span className="font-semibold tabular-nums">
                  {conteo[c.clave]}
                </span>
                <span className="w-10 text-right text-xs text-tinta/70 tabular-nums">
                  {Math.round((conteo[c.clave] / total) * 100)} %
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Tarjeta>
  );
}

/** Barras horizontales del cumplimiento promedio de cada curso (GET /dashboard filtrado por curso). */
export function CumplimientoPorCurso({ filtros }: { filtros: ValorFiltros }) {
  const api = useApi();
  const { inscripciones, lista } = useInscripcionesActivas(filtros);
  const nombres = useNombresCurso(lista);
  const cursoIds = [...new Set(lista.map((i) => i.cursoId))];
  const consultas = useQueries({
    queries: cursoIds.map((cursoId) => {
      const q = { ...consultaFiltros(filtros), cursoId };
      return {
        queryKey: ["reports", "dashboard", q],
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          api.get<Dashboard>("reports", "/dashboard", { query: q, signal }),
        staleTime: 25_000,
      };
    }),
  });
  const filas = cursoIds
    .map((id, i) => ({
      id,
      nombre: nombres.get(id) ?? "Curso",
      d: consultas[i]?.data,
    }))
    .filter((f) => f.d)
    .sort(
      (a, b) =>
        (b.d?.porcentajeCumplimiento ?? 0) - (a.d?.porcentajeCumplimiento ?? 0),
    );

  return (
    <Tarjeta className="flex flex-col">
      <h2 className="text-base font-semibold">Cumplimiento por curso</h2>
      <p className="text-xs text-tinta/70">
        Promedio del avance de las inscripciones activas de cada curso
      </p>
      {inscripciones.isLoading ||
      (consultas.some((c) => c.isLoading) && filas.length === 0) ? (
        <Esqueleto filas={3} />
      ) : filas.length === 0 ? (
        <p className="mt-4 rounded-lg bg-fondo p-4 text-sm">
          No hay cursos con inscripciones activas.
        </p>
      ) : (
        <ul className="mt-5 space-y-4" aria-label="Cumplimiento por curso">
          {filas.map((f) => {
            const valor = Math.round(f.d!.porcentajeCumplimiento);
            return (
              <li
                key={f.id}
                title={`${f.nombre}: ${valor} % · ${f.d!.totalPostulantes} ${f.d!.totalPostulantes === 1 ? "postulante" : "postulantes"}`}
              >
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate">{f.nombre}</span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {valor} %
                  </span>
                </div>
                <div
                  role="meter"
                  aria-label={`Cumplimiento de ${f.nombre}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={valor}
                  className="h-2 rounded-full bg-suave"
                >
                  <div
                    className="h-full rounded-full bg-dato transition-[width] duration-700 ease-(--ease-salida)"
                    style={{ width: `${Math.min(100, valor)}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-tinta/70">
                  {f.d!.totalPostulantes} {f.d!.totalPostulantes === 1 ? "postulante" : "postulantes"} ·{" "}
                  {f.d!.postulantesEnRiesgo.alto} en riesgo alto
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Tarjeta>
  );
}
