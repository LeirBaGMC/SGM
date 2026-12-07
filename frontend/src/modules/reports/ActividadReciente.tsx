import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BookOpen,
  ClipboardCheck,
  FileText,
  Mail,
  MessageSquare,
  ShieldAlert,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import type { Pagina } from "@/shared/api/cliente";
import { formatearFechaHora } from "@/shared/fechas";
import { ErrorEstado, Esqueleto } from "@/shared/ui/Estados";
import { Tarjeta } from "@/shared/ui/Tarjeta";
import { nombreEvento, ROLES, type RegistroAuditoria } from "@/modules/audit/tipos";

const ICONOS: Record<string, LucideIcon> = {
  evidencia: ClipboardCheck,
  documento: FileText,
  correo: Mail,
  seguimiento: MessageSquare,
  caso: MessageSquare,
  riesgo: ShieldAlert,
  inscripcion: UserPlus,
  tutor: UserPlus,
  curso: BookOpen,
  actividad: BookOpen,
};

/** "hace 5 min", "hace 3 h", "hace 2 días"; más de una semana muestra la fecha. */
export function hace(iso: string, ahora = Date.now()): string {
  const min = Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 60_000));
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d <= 7 ? `hace ${d} día${d === 1 ? "" : "s"}` : formatearFechaHora(iso);
}

/** Últimos movimientos de la bitácora (admin y coordinador), con nombres legibles. */
export function ActividadReciente() {
  const api = useApi();
  const consulta = useQuery({
    queryKey: ["audit", "bitacora", "reciente"],
    queryFn: ({ signal }) => api.get<Pagina<RegistroAuditoria>>("audit", "/bitacora", { query: { page: 1, size: 6 }, signal }),
    refetchInterval: 30_000,
  });

  return (
    <Tarjeta className="flex flex-col">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">Actividad reciente</h2>
        <Link to="/admin/auditoria" className="text-xs font-medium text-accion underline-offset-2 hover:underline">
          Ver bitácora
        </Link>
      </div>
      {consulta.isLoading ? (
        <Esqueleto filas={4} />
      ) : consulta.isError ? (
        <ErrorEstado mensaje={consulta.error.message} reintentar={() => void consulta.refetch()} />
      ) : (consulta.data?.items.length ?? 0) === 0 ? (
        <p className="mt-4 rounded-lg bg-fondo p-4 text-sm">Todavía no hay movimientos.</p>
      ) : (
        <ol className="mt-3 space-y-0.5" aria-label="Actividad reciente">
          {consulta.data!.items.map((r) => {
            const Icono = ICONOS[r.recurso] ?? Activity;
            const quien = r.actorId === "system" ? "Sistema" : r.actorRol ? (ROLES[r.actorRol] ?? r.actorRol) : "Usuario";
            return (
              <li key={r.id} className="flex items-start gap-3 rounded-lg px-1 py-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-realce text-marca">
                  <Icono aria-hidden className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {nombreEvento(r.tipoEvento)}
                    {r.resultado === "FALLO" && <span className="ml-1 text-texto-alto">(falló)</span>}
                  </p>
                  <p className="text-xs text-tinta/70">
                    {quien} · <time dateTime={r.ocurridoEn}>{hace(r.ocurridoEn)}</time>
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Tarjeta>
  );
}
