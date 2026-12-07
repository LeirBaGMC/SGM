import { TONO } from "@/shared/ui/tonos";
import { Link } from "react-router-dom";
import { CalendarClock, CheckCircle2, FileText } from "lucide-react";
import { useSesion } from "@/shared/auth/useSesion";
import { Boton } from "@/shared/ui/Boton";
import { useDescarga } from "@/modules/reports/Reportes";
import { formatearFecha } from "@/shared/fechas";
import { ErrorEstado, Esqueleto, Vacio } from "@/shared/ui/Estados";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { useMisAvances } from "./consultas";
import { MensajesTutor } from "./MensajesTutor";
import { ESTADO_PROCESO, type AvanceInscripcion } from "./tipos";

/** "Faltan 12 días", "Vence hoy", "Venció hace 3 días". */
export function textoDias(dias: number) {
  if (dias > 1) return `Faltan ${dias} días`;
  if (dias === 1) return "Falta 1 día";
  if (dias === 0) return "Vence hoy";
  return `Venció hace ${-dias} ${dias === -1 ? "día" : "días"}`;
}

/** "Vas al día" o cuántos puntos por debajo de lo esperado. */
export function textoRitmo(atraso: number) {
  if (atraso <= 0) return "Vas al día";
  return atraso === 1 ? "1 punto bajo lo esperado" : `${atraso} puntos bajo lo esperado`;
}

/**
 * Mi avance (postulante, RF-16): avance real frente al esperado por inscripción.
 * El semáforo de riesgo no se muestra: el contrato de followup lo reserva a tutor, coordinador y admin.
 */
export function MiAvance() {
  const avances = useMisAvances();

  return (
    <>
      <EncabezadoPagina titulo="Mi avance" />
      <MensajesTutor />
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
  const atraso = Math.round(a.avanceEsperado - a.avance);
  const { sub } = useSesion();
  const { ocupado, descargar } = useDescarga();

  return (
    <Tarjeta>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">{a.cursoNombre ?? "Curso"}</h2>
          {a.programaNombre && <p className="text-sm text-tinta/70">{a.programaNombre}</p>}
        </div>
        {!a.aprobado && (
          <span
            className={
              atraso > 0
                ? `rounded-full px-2.5 py-0.5 text-xs font-medium ${TONO.aviso}`
                : `rounded-full px-2.5 py-0.5 text-xs font-medium ${TONO.ok}`
            }
          >
            {textoRitmo(atraso)}
          </span>
        )}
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
          <div className="h-full rounded-full bg-accion transition-[width] duration-700 ease-(--ease-salida)" style={{ width: `${Math.min(100, a.avance)}%` }} />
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
        <p className="mt-4 flex items-center gap-2 rounded-lg bg-riesgo-bajo/10 p-3 text-sm font-medium text-texto-bajo">
          <CheckCircle2 aria-hidden className="size-4" />
          ¡Cumpliste los requisitos de aprobación!
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Link to="/postulante/actividades" className="text-sm font-medium underline underline-offset-2">
          Ver mis actividades
        </Link>
        {sub && (
          <Boton
            variante="secundario"
            tam="chico"
            disabled={ocupado !== null}
            onClick={() =>
              void descargar("individual", `/reportes/individual/${sub}`, "mi-reporte.pdf", { inscripcionId: a.inscripcionId })
            }
          >
            <FileText aria-hidden className="size-3.5" />
            {ocupado ? "Generando…" : "Descargar mi reporte"}
          </Boton>
        )}
      </div>
    </Tarjeta>
  );
}
