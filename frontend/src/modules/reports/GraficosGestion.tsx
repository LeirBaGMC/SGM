import { useState } from "react";
import {
  AlarmClock,
  CalendarCheck,
  CalendarClock,
  CalendarX,
  Hourglass,
  type LucideIcon,
} from "lucide-react";
import { Tarjeta } from "@/shared/ui/Tarjeta";
import { cn } from "@/shared/ui/cn";
import type { GraficosDashboard } from "./tipos";

/**
 * Gráficos de gestión del dashboard (Parte 5 del enunciado): postulantes por programa, seguimientos por
 * tutor, actividades completadas frente a pendientes y cumplimiento de fechas. Los datos vienen ya
 * calculados en GET /dashboard → graficos, con el mismo alcance y filtros que los indicadores.
 * Cada valor se muestra también como texto: ningún dato depende solo del color.
 */

const pct = (parte: number, total: number) =>
  total > 0 ? Math.round((parte / total) * 100) : 0;

function Vacio({ texto }: { texto: string }) {
  return <p className="mt-4 rounded-lg bg-fondo p-4 text-sm">{texto}</p>;
}

function Encabezado({ titulo, detalle }: { titulo: string; detalle: string }) {
  return (
    <>
      <h2 className="text-base font-semibold">{titulo}</h2>
      <p className="text-xs text-tinta/70">{detalle}</p>
    </>
  );
}

/** Barra horizontal con su etiqueta y valor encima. */
function Barra({
  etiqueta,
  valor,
  maximo,
  texto,
  detalle,
  children,
}: {
  etiqueta: string;
  valor: number;
  maximo: number;
  texto: string;
  detalle?: string;
  children?: React.ReactNode;
}) {
  return (
    <li title={`${etiqueta}: ${texto}${detalle ? ` · ${detalle}` : ""}`}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="truncate">{etiqueta}</span>
        <span className="shrink-0 font-semibold tabular-nums">{texto}</span>
      </div>
      <div
        role="meter"
        aria-label={etiqueta}
        aria-valuemin={0}
        aria-valuemax={maximo}
        aria-valuenow={valor}
        aria-valuetext={texto}
        className="flex h-2 overflow-hidden rounded-full bg-suave"
      >
        {children ?? (
          <div
            className="h-full rounded-full bg-dato transition-[width] duration-700 ease-(--ease-salida)"
            style={{ width: `${pct(valor, maximo)}%` }}
          />
        )}
      </div>
      {detalle && <p className="mt-1 text-xs text-tinta/70">{detalle}</p>}
    </li>
  );
}

export function PostulantesPorPrograma({
  datos,
}: {
  datos: GraficosDashboard["porPrograma"];
}) {
  const maximo = Math.max(0, ...datos.map((p) => p.postulantes));
  return (
    <Tarjeta className="flex h-full flex-col">
      <Encabezado
        titulo="Postulantes por programa"
        detalle="Postulantes con inscripción activa y su avance promedio"
      />
      {datos.length === 0 ? (
        <Vacio texto="No hay inscripciones activas con estos filtros." />
      ) : (
        <ul className="mt-5 space-y-4" aria-label="Postulantes por programa">
          {datos.map((p) => (
            <Barra
              key={p.programaId}
              etiqueta={p.nombre}
              valor={p.postulantes}
              maximo={maximo}
              texto={`${p.postulantes} ${p.postulantes === 1 ? "postulante" : "postulantes"}`}
              detalle={`Avance promedio ${Math.round(p.avancePromedio)} %`}
            />
          ))}
        </ul>
      )}
    </Tarjeta>
  );
}

export function SeguimientosPorTutor({
  datos,
}: {
  datos: GraficosDashboard["porTutor"];
}) {
  const maximo = Math.max(0, ...datos.map((t) => t.seguimientos));
  return (
    <Tarjeta className="flex h-full flex-col">
      <Encabezado
        titulo="Seguimientos por tutor"
        detalle="Seguimientos registrados en el periodo; en ocre, los que siguen sin respuesta"
      />
      {datos.length === 0 ? (
        <Vacio texto="Todavía no hay seguimientos en este periodo." />
      ) : (
        <ul className="mt-5 space-y-4" aria-label="Seguimientos por tutor">
          {datos.map((t) => {
            const respondidos = t.seguimientos - t.sinRespuesta;
            return (
              <Barra
                key={t.tutorId}
                etiqueta={t.nombre}
                valor={t.seguimientos}
                maximo={maximo}
                texto={`${t.seguimientos}`}
                detalle={
                  t.sinRespuesta > 0
                    ? `${t.sinRespuesta} sin respuesta`
                    : "Ninguno pendiente de respuesta"
                }
              >
                <div
                  className="h-full bg-dato transition-[width] duration-700 ease-(--ease-salida)"
                  style={{ width: `${pct(respondidos, maximo)}%` }}
                />
                {t.sinRespuesta > 0 && (
                  <div
                    className="h-full border-l-2 border-white bg-riesgo-medio transition-[width] duration-700 ease-(--ease-salida)"
                    style={{ width: `${pct(t.sinRespuesta, maximo)}%` }}
                  />
                )}
              </Barra>
            );
          })}
        </ul>
      )}
    </Tarjeta>
  );
}

export function ActividadesCompletadas({
  datos,
}: {
  datos: GraficosDashboard["actividades"];
}) {
  const total = datos.completadas + datos.pendientes;
  const porcentaje = pct(datos.completadas, total);
  return (
    <Tarjeta className="flex h-full flex-col">
      <Encabezado
        titulo="Actividades completadas y pendientes"
        detalle="Completada = con evidencia aprobada"
      />
      {total === 0 ? (
        <Vacio texto="No hay actividades en las inscripciones activas." />
      ) : (
        <div className="mt-5 flex flex-1 flex-col justify-center gap-4">
          <p>
            <span className="text-4xl font-semibold tabular-nums">
              {porcentaje} %
            </span>
            <span className="ml-2 text-sm text-tinta/70">completadas</span>
          </p>
          <div
            role="meter"
            aria-label="Actividades completadas"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={datos.completadas}
            aria-valuetext={`${datos.completadas} de ${total} completadas`}
            className="flex h-3 overflow-hidden rounded-full bg-suave"
          >
            <div
              className="h-full bg-dato transition-[width] duration-700 ease-(--ease-salida)"
              style={{ width: `${porcentaje}%` }}
            />
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-fondo p-3">
              <dt className="flex items-center gap-2 text-tinta/75">
                <span aria-hidden className="size-2.5 rounded-full bg-dato" />
                Completadas
              </dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">
                {datos.completadas}
              </dd>
            </div>
            <div className="rounded-lg bg-fondo p-3">
              <dt className="flex items-center gap-2 text-tinta/75">
                <span
                  aria-hidden
                  className="size-2.5 rounded-full bg-suave ring-1 ring-tinta/20"
                />
                Pendientes
              </dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">
                {datos.pendientes}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </Tarjeta>
  );
}

type ClaveFecha = keyof GraficosDashboard["fechas"];

const FECHAS: {
  clave: ClaveFecha;
  texto: string;
  color: string;
  Icono: LucideIcon;
}[] = [
  {
    clave: "aTiempo",
    texto: "Entregadas a tiempo",
    color: "var(--color-riesgo-bajo)",
    Icono: CalendarCheck,
  },
  {
    clave: "tarde",
    texto: "Entregadas tarde",
    color: "var(--color-oro)",
    Icono: Hourglass,
  },
  {
    clave: "vencidas",
    texto: "Vencidas sin entregar",
    color: "var(--color-riesgo-alto)",
    Icono: CalendarX,
  },
  {
    clave: "porVencer",
    texto: "Vencen en 7 días",
    color: "var(--color-riesgo-medio)",
    Icono: AlarmClock,
  },
  {
    clave: "enPlazo",
    texto: "Pendientes en plazo",
    color: "#9ea3b0",
    Icono: CalendarClock,
  },
];

export function CumplimientoFechas({
  datos,
}: {
  datos: GraficosDashboard["fechas"];
}) {
  const [activa, setActiva] = useState<ClaveFecha | null>(null);
  const total = FECHAS.reduce((s, f) => s + datos[f.clave], 0);
  const entregadas = datos.aTiempo + datos.tarde;
  return (
    <Tarjeta className="flex h-full flex-col">
      <Encabezado
        titulo="Cumplimiento de fechas"
        detalle="Cada actividad de las inscripciones activas frente a su fecha límite"
      />
      {total === 0 ? (
        <Vacio texto="No hay actividades en las inscripciones activas." />
      ) : (
        <div className="mt-5 flex flex-1 flex-col gap-4">
          <p className="text-sm text-tinta/75">
            <span className="text-2xl font-semibold text-tinta tabular-nums">
              {pct(datos.aTiempo, entregadas)} %
            </span>{" "}
            de lo entregado llegó a tiempo
          </p>
          <div
            role="img"
            aria-label={FECHAS.map((f) => `${f.texto}: ${datos[f.clave]}`).join(
              ", ",
            )}
            className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-suave"
          >
            {FECHAS.filter((f) => datos[f.clave] > 0).map((f) => (
              <div
                key={f.clave}
                title={`${f.texto}: ${datos[f.clave]}`}
                onMouseEnter={() => setActiva(f.clave)}
                onMouseLeave={() => setActiva(null)}
                className={cn(
                  "h-full transition-[width,opacity] duration-700 ease-(--ease-salida)",
                  activa && activa !== f.clave && "opacity-35",
                )}
                style={{
                  width: `${(datos[f.clave] / total) * 100}%`,
                  background: f.color,
                }}
              />
            ))}
          </div>
          <ul
            className="space-y-1.5 text-sm"
            aria-label="Detalle de cumplimiento de fechas"
          >
            {FECHAS.map((f) => (
              <li
                key={f.clave}
                onMouseEnter={() => datos[f.clave] > 0 && setActiva(f.clave)}
                onMouseLeave={() => setActiva(null)}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2 py-1 transition-colors duration-150",
                  activa === f.clave && "bg-fondo",
                )}
              >
                <f.Icono
                  aria-hidden
                  className="size-4 shrink-0"
                  style={{ color: f.color }}
                />
                <span className="flex-1">{f.texto}</span>
                <span className="font-semibold tabular-nums">
                  {datos[f.clave]}
                </span>
                <span className="w-10 text-right text-xs text-tinta/70 tabular-nums">
                  {pct(datos[f.clave], total)} %
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Tarjeta>
  );
}
