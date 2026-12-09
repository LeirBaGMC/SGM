import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AlertOctagon,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  MessageSquare,
  MessageSquareWarning,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import { formatearFechaHora } from "@/shared/fechas";
import { cn } from "@/shared/ui/cn";
import { ErrorEstado, Esqueleto } from "@/shared/ui/Estados";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import {
  consultaFiltros,
  Filtros,
  FILTROS_VACIOS,
  type ValorFiltros,
} from "./Filtros";
import { ActividadReciente } from "./ActividadReciente";
import { CumplimientoPorCurso, DistribucionRiesgo } from "./Graficos";
import {
  ActividadesCompletadas,
  CumplimientoFechas,
  PostulantesPorPrograma,
  SeguimientosPorTutor,
} from "./GraficosGestion";
import { NecesitanAtencion, type NivelAtencion } from "./NecesitanAtencion";
import { Conteo, Relieve } from "@/shared/ui/Relieve";
import type { Dashboard as DatosDashboard } from "./tipos";

/** El contrato pide refrescar cada 30 s. */
const REFRESCO_MS = 30_000;

/** Porcentaje de `parte` sobre `total`, sin dividir entre cero. */
export const porcentaje = (parte: number, total: number) =>
  total > 0 ? Math.round((parte / total) * 100) : 0;

/** Dashboard ejecutivo (RF-28, RF-31, RF-32): los 8 indicadores de business-rules §8, con filtros. */
export function Dashboard() {
  const api = useApi();
  const [filtros, setFiltros] = useState<ValorFiltros>(FILTROS_VACIOS);
  const [nivel, setNivel] = useState<NivelAtencion | null>(null);
  /** Las tarjetas de riesgo filtran la lista "Necesitan atención"; un segundo clic quita el filtro. */
  const verNivel = (n: NivelAtencion) => {
    setNivel((actual) => (actual === n ? null : n));
    document
      .getElementById("necesitan-atencion")
      ?.focus({ preventScroll: true });
    document
      .getElementById("necesitan-atencion")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const consulta = consultaFiltros(filtros);

  const datos = useQuery({
    queryKey: ["reports", "dashboard", consulta],
    queryFn: ({ signal }) =>
      api.get<DatosDashboard>("reports", "/dashboard", {
        query: consulta,
        signal,
      }),
    refetchInterval: REFRESCO_MS,
    placeholderData: keepPreviousData,
  });

  const d = datos.data;

  return (
    <>
      <EncabezadoPagina
        titulo="Dashboard"
        acciones={
          <Link
            to="/reportes"
            className="rounded-lg border border-tinta/25 bg-white px-4 py-2 text-sm font-medium hover:bg-fondo"
          >
            Descargar reportes
          </Link>
        }
      />
      <Filtros valor={filtros} cambiar={setFiltros} />

      {datos.isLoading ? (
        <Esqueleto filas={4} />
      ) : datos.isError || !d ? (
        <ErrorEstado
          mensaje={datos.error?.message ?? "No se pudo cargar el dashboard."}
          reintentar={() => void datos.refetch()}
        />
      ) : (
        <div
          className={cn(
            "space-y-4 transition-opacity",
            datos.isFetching && datos.isPlaceholderData && "opacity-60",
          )}
        >
          <section
            aria-label="Resumen"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Indicador
              orden={0}
              icono={Users}
              titulo="Postulantes activos"
              valor={d.totalPostulantes}
              detalle="Con al menos una inscripción activa"
            />
            <Indicador
              orden={1}
              icono={BookOpen}
              titulo="Cursos activos"
              valor={d.cursosActivos}
              detalle="Iniciados y dentro de su plazo"
            />
            <Indicador
              orden={2}
              icono={CheckCircle2}
              titulo="Aprobados"
              valor={d.postulantesAprobados}
              detalle={`${porcentaje(d.postulantesAprobados, d.totalPostulantes)} % de los postulantes activos`}
            />
            <div className="animate-entrar" style={{ animationDelay: "180ms" }}>
              <Relieve>
                <Tarjeta className="h-full">
                  <p className="text-sm text-tinta/70">Cumplimiento promedio</p>
                  <p className="mt-1 text-3xl font-semibold tabular-nums">
                    <Conteo
                      valor={Math.round(d.porcentajeCumplimiento)}
                      sufijo=" %"
                    />
                  </p>
                  <div
                    role="meter"
                    aria-label="Cumplimiento promedio"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(d.porcentajeCumplimiento)}
                    className="mt-3 h-2 rounded-full bg-tinta/10"
                  >
                    <div
                      className="h-full rounded-full bg-dato transition-[width] duration-700 ease-(--ease-salida)"
                      style={{
                        width: `${Math.min(100, d.porcentajeCumplimiento)}%`,
                      }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-tinta/70">
                    Promedio del avance de las inscripciones activas
                  </p>
                </Tarjeta>
              </Relieve>
            </div>
          </section>

          <section
            aria-label="Atención"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Indicador
              orden={4}
              icono={AlertOctagon}
              titulo="Riesgo alto"
              valor={d.postulantesEnRiesgo.alto}
              detalle="Inscripciones que necesitan contacto"
              tono="alto"
              alPulsar={() => verNivel("ALTO")}
              activo={nivel === "ALTO"}
            />
            <Indicador
              orden={5}
              icono={AlertTriangle}
              titulo="Riesgo medio"
              valor={d.postulantesEnRiesgo.medio}
              detalle="Inscripciones por vigilar"
              tono="medio"
              alPulsar={() => verNivel("MEDIO")}
              activo={nivel === "MEDIO"}
            />
            <Indicador
              orden={6}
              icono={ClipboardList}
              titulo="Actividades pendientes"
              valor={d.actividadesPendientes}
              detalle="Sin evidencia aprobada"
            />
            <Indicador
              orden={7}
              icono={
                d.seguimientosSinRespuesta > 0
                  ? MessageSquareWarning
                  : MessageSquare
              }
              titulo="Seguimientos"
              valor={d.seguimientosRealizados}
              detalle={
                d.seguimientosSinRespuesta > 0
                  ? `${d.seguimientosSinRespuesta} sin respuesta después de 72 h`
                  : "Todos respondidos a tiempo"
              }
              tono={d.seguimientosSinRespuesta > 0 ? "medio" : undefined}
            />
          </section>

          <section aria-label="Gráficos" className="grid gap-4 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <DistribucionRiesgo filtros={filtros} />
            </div>
            <div className="lg:col-span-3">
              <CumplimientoPorCurso filtros={filtros} />
            </div>
          </section>

          {d.graficos && (
            <>
              <section
                aria-label="Actividades y plazos"
                className="grid gap-4 lg:grid-cols-5"
              >
                <div className="lg:col-span-2">
                  <ActividadesCompletadas datos={d.graficos.actividades} />
                </div>
                <div className="lg:col-span-3">
                  <CumplimientoFechas datos={d.graficos.fechas} />
                </div>
              </section>
              <section
                aria-label="Programas y tutores"
                className="grid gap-4 lg:grid-cols-2"
              >
                <PostulantesPorPrograma datos={d.graficos.porPrograma} />
                <SeguimientosPorTutor datos={d.graficos.porTutor} />
              </section>
            </>
          )}

          <div className="grid gap-4 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <NecesitanAtencion filtros={filtros} nivel={nivel} />
            </div>
            <ActividadReciente />
          </div>

          <p className="text-xs text-tinta/70" aria-live="polite">
            Actualizado {formatearFechaHora(d.generadoEn)} · se actualiza solo
            cada 30 segundos.
          </p>
        </div>
      )}
    </>
  );
}

function Indicador({
  icono: Icono,
  titulo,
  valor,
  detalle,
  tono,
  alPulsar,
  activo = false,
  orden = 0,
}: {
  icono: LucideIcon;
  titulo: string;
  valor: number;
  detalle: ReactNode;
  tono?: "alto" | "medio";
  /** Si existe, la tarjeta es un botón que filtra la lista de abajo. */
  alPulsar?: () => void;
  activo?: boolean;
  /** Posición en la cuadrícula, para escalonar la entrada. */
  orden?: number;
}) {
  const contenido = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-tinta/70">{titulo}</p>
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-full",
            tono === "alto" && valor > 0
              ? "bg-riesgo-alto/10 text-riesgo-alto"
              : tono === "medio" && valor > 0
                ? "bg-riesgo-medio/12 text-riesgo-medio"
                : "bg-realce text-marca",
          )}
        >
          <Icono aria-hidden className="size-[1.125rem]" />
        </span>
      </div>
      <p className="mt-1 text-3xl font-semibold tabular-nums">
        <Conteo valor={valor} />
      </p>
      <p className="mt-2 text-xs text-tinta/70">{detalle}</p>
      {alPulsar && valor > 0 && (
        <p className="mt-2 text-xs font-medium underline underline-offset-2">
          {activo ? "Ver todos" : "Ver quiénes"}
        </p>
      )}
    </>
  );
  // Sin barra de color a un lado (tokens.md): el tono va en el círculo del ícono y, si hay casos, en un borde completo.
  const borde = cn(
    tono === "alto" && valor > 0 && "border-riesgo-alto/35",
    tono === "medio" && valor > 0 && "border-riesgo-medio/40",
  );
  const entrada = {
    className: "animate-entrar",
    style: { animationDelay: `${orden * 60}ms` },
  };
  if (!alPulsar || valor === 0)
    return (
      <div {...entrada}>
        <Relieve>
          <Tarjeta className={cn("h-full", borde)}>{contenido}</Tarjeta>
        </Relieve>
      </div>
    );
  return (
    <div {...entrada}>
      <Relieve>
        <button
          type="button"
          onClick={alPulsar}
          aria-pressed={activo}
          aria-controls="necesitan-atencion"
          className={cn(
            "h-full w-full rounded-tarjeta text-left transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accion",
            activo && "ring-2 ring-tinta/40",
          )}
        >
          <Tarjeta className={cn("h-full", borde)}>{contenido}</Tarjeta>
        </button>
      </Relieve>
    </div>
  );
}
