import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  type LucideIcon,
  Mail,
  MessageSquare,
  RefreshCw,
  Upload,
  UserPlus,
} from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import type { Pagina } from "@/shared/api/cliente";
import { formatearFechaHora } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { ErrorEstado, Esqueleto, Vacio } from "@/shared/ui/Estados";
import { Tarjeta } from "@/shared/ui/Tarjeta";
import { TIPOS_CONTACTO, TIPOS_HISTORIAL, type EventoHistorial, type TipoEventoHistorial } from "./tipos";

const ICONOS: Record<TipoEventoHistorial, LucideIcon> = {
  CORREO: Mail,
  SEGUIMIENTO: MessageSquare,
  ENTREGA: Upload,
  REVISION: CheckCircle2,
  CAMBIO_ESTADO: RefreshCw,
  ASIGNACION: UserPlus,
  PRORROGA: CalendarPlus,
  CAMBIO_RIESGO: AlertTriangle,
};
const TAMANO = 50;

/** Historial cronológico del postulante (audit-service): correos, seguimientos, entregas, revisiones y cambios. Lo más reciente primero. */
export function Historial({ postulanteId, inscripcionId }: { postulanteId?: string; inscripcionId?: string }) {
  const api = useApi();
  const [tipo, setTipo] = useState<TipoEventoHistorial | "">("");
  const consulta = useInfiniteQuery({
    queryKey: ["audit", "historial", postulanteId, inscripcionId, tipo],
    queryFn: ({ pageParam, signal }) =>
      api.get<Pagina<EventoHistorial>>("audit", `/postulantes/${postulanteId}/historial`, {
        query: { inscripcionId, tipo, orden: "desc", page: pageParam, size: TAMANO },
        signal,
      }),
    initialPageParam: 1,
    getNextPageParam: (ultima) => (ultima.page * ultima.size < ultima.total ? ultima.page + 1 : undefined),
    enabled: !!postulanteId,
  });
  const eventos = consulta.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Tarjeta>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <h2 className="font-semibold">Historial</h2>
        <label className="flex items-center gap-2">
          Tipo
          <select
            className="rounded-lg border border-tinta/30 bg-white px-3 py-2"
            value={tipo}
            onChange={(e) => setTipo(e.target.value as TipoEventoHistorial | "")}
          >
            <option value="">Todos</option>
            {Object.entries(TIPOS_HISTORIAL).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!postulanteId || consulta.isLoading ? (
        <Esqueleto />
      ) : consulta.isError ? (
        <ErrorEstado mensaje={consulta.error.message} reintentar={() => void consulta.refetch()} />
      ) : eventos.length === 0 ? (
        <Vacio mensaje={tipo ? "No hay eventos de ese tipo." : "Todavía no hay eventos en el historial."} />
      ) : (
        <>
          <ol aria-label="Historial del postulante" className="relative ml-3 border-l border-tinta/20">
            {eventos.map((e) => {
              const Icono = ICONOS[e.tipo] ?? RefreshCw;
              return (
                <li key={e.id} className="mb-5 ml-6 last:mb-0">
                  <span className="absolute -left-3 flex size-6 items-center justify-center rounded-full bg-bosque ring-4 ring-white">
                    <Icono aria-hidden className="size-3.5" />
                  </span>
                  <p className="text-xs text-tinta/70">
                    <time dateTime={e.fecha}>{formatearFechaHora(e.fecha)}</time> · {TIPOS_HISTORIAL[e.tipo] ?? e.tipo}
                    {e.tipoContacto && ` (${TIPOS_CONTACTO[e.tipoContacto] ?? e.tipoContacto})`}
                  </p>
                  <p className="text-sm">{e.descripcion}</p>
                  {e.actorNombre && <p className="text-xs text-tinta/70">Por {e.actorNombre}</p>}
                </li>
              );
            })}
          </ol>
          {consulta.hasNextPage && (
            <div className="mt-4 flex justify-center">
              <Boton variante="secundario" disabled={consulta.isFetchingNextPage} onClick={() => void consulta.fetchNextPage()}>
                {consulta.isFetchingNextPage ? "Cargando…" : "Ver más"}
              </Boton>
            </div>
          )}
        </>
      )}
    </Tarjeta>
  );
}
