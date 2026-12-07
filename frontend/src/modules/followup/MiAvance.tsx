import { Link } from "react-router-dom";
import { CalendarClock, CheckCircle2 } from "lucide-react";
import { formatearFecha } from "@/shared/fechas";
import { ErrorEstado, Esqueleto, Vacio } from "@/shared/ui/Estados";
import { Semaforo } from "@/shared/ui/Semaforo";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { useMisAvances, useRiesgo } from "./consultas";
import { ESTADO_PROCESO, type AvanceInscripcion } from "./tipos";

/** "Faltan 12 días", "Vence hoy", "Venció hace 3 días". */
export function textoDias(dias: number) {
  if (dias > 1) return `Faltan ${dias} días`;
  if (dias === 1) return "Falta 1 día";
  if (dias === 0) return "Vence hoy";
  return `Venció hace ${-dias} ${dias === -1 ? "día" : "días"}`;
}

/** Mi avance (postulante, RF-16 y RF-28): avance, esperado, semáforo y motivos por inscripción. */
export function MiAvance() {
  const avances = useMisAvances();

  return (
    <>
      <EncabezadoPagina titulo="Mi avance" />
      {avances.isLoading ? (
        <Esqueleto filas={3} />
      ) : avances.isError ? (
        <ErrorEstado mensaje={avances.error.message} reintentar={() => void avances.refetch()} />
      ) : !avances.data?.items.length ? (
        <Vacio
          mensaje="Todavía no estás inscrito en ningún curso."
          accion={
            <Link to="/postulante/inscripcion" className="font-medium underline underline-offset-2">
              Ir a Inscripción
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {avances.data.items.map((a) => (
            <TarjetaAvance key={a.inscripcionId} avance={a} />
          ))}
        </div>
      )}
    </>
  );
}

function TarjetaAvance({ avance: a }: { avance: AvanceInscripcion }) {
  const riesgo = useRiesgo(a.inscripcionId);
  const motivos = (riesgo.data?.motivos ?? []).filter((m) => m.codigo !== "SIN_MOTIVOS");

  return (
    <Tarjeta>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">{a.cursoNombre ?? "Curso"}</h2>
          {a.programaNombre && <p className="text-sm text-tinta/70">{a.programaNombre}</p>}
        </div>
        <Semaforo nivel={riesgo.data?.nivel} />
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between text-sm">
          <span>
            <span className="text-3xl font-semibold">{Math.round(a.avance)}%</span> de avance
          </span>
          <span className="text-tinta/70">Esperado hoy: {Math.round(a.avanceEsperado)}%</span>
        </div>
        <div
          className="relative mt-2 h-3 rounded-full bg-tinta/10"
          role="progressbar"
          aria-label={`Avance de ${a.cursoNombre ?? "curso"}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(a.avance)}
        >
          <div className="h-full rounded-full bg-denim" style={{ width: `${Math.min(100, a.avance)}%` }} />
          <div
            aria-hidden
            title="Avance esperado"
            className="absolute -top-1 h-5 w-0.5 bg-tinta"
            style={{ left: `${Math.min(100, a.avanceEsperado)}%` }}
          />
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-tinta/70">Estado</dt>
          <dd className="font-medium">{ESTADO_PROCESO[a.estadoProceso] ?? a.estadoProceso}</dd>
        </div>
        <div>
          <dt className="text-tinta/70">Plazo</dt>
          <dd className="flex items-center gap-1 font-medium">
            <CalendarClock aria-hidden className="size-4" />
            {textoDias(a.diasRestantes)} ({formatearFecha(a.fechaLimiteEfectiva)})
          </dd>
        </div>
        {a.actividadesTotal !== undefined && (
          <div>
            <dt className="text-tinta/70">Actividades aprobadas</dt>
            <dd className="font-medium">
              {a.actividadesAprobadas ?? 0} de {a.actividadesTotal}
            </dd>
          </div>
        )}
        {!!a.obligatoriasPendientes && (
          <div>
            <dt className="text-tinta/70">Obligatorias pendientes</dt>
            <dd className="font-medium">{a.obligatoriasPendientes}</dd>
          </div>
        )}
      </dl>

      {a.aprobado && (
        <p className="mt-4 flex items-center gap-2 rounded-lg bg-riesgo-bajo/10 p-3 text-sm font-medium text-riesgo-bajo">
          <CheckCircle2 aria-hidden className="size-4" />
          ¡Cumpliste los requisitos de aprobación!
        </p>
      )}

      {motivos.length > 0 && (
        <div className="mt-4 text-sm">
          <p className="font-medium">Por qué estás en este nivel:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {motivos.map((m) => (
              <li key={m.codigo}>{m.descripcion}</li>
            ))}
          </ul>
        </div>
      )}

      <Link to="/postulante/actividades" className="mt-4 inline-block text-sm font-medium underline underline-offset-2">
        Ver mis actividades
      </Link>
    </Tarjeta>
  );
}
