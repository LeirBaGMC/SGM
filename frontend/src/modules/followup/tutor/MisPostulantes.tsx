import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { formatearFechaHora } from "@/shared/fechas";
import { ErrorEstado, Esqueleto, Vacio } from "@/shared/ui/Estados";
import { Semaforo, type NivelRiesgo } from "@/shared/ui/Semaforo";
import { Tabla, type Columna } from "@/shared/ui/Tabla";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { textoDias } from "../MiAvance";
import { useMisPostulantes } from "../consultas";
import type { PostulanteDelTutor } from "../tipos";

/** Orden de gravedad para que primero aparezcan los que más necesitan atención. */
const GRAVEDAD: Record<NivelRiesgo, number> = { ALTO: 0, MEDIO: 1, BAJO: 2, SIN_RIESGO: 3 };

export const nombrePostulante = (p: Pick<PostulanteDelTutor, "postulanteNombre">) => p.postulanteNombre || "Postulante";

/** Mis postulantes (tutor, RF-17 y RF-28): avance, semáforo y último seguimiento de cada asignado. */
export function MisPostulantes() {
  const lista = useMisPostulantes();
  const [riesgo, setRiesgo] = useState<NivelRiesgo | "">("");
  const [texto, setTexto] = useState("");

  const filas = useMemo(() => {
    const q = texto.trim().toLowerCase();
    return (lista.data?.items ?? [])
      .filter((p) => !riesgo || p.riesgo === riesgo)
      .filter((p) => !q || `${nombrePostulante(p)} ${p.cursoNombre ?? ""}`.toLowerCase().includes(q))
      .sort(
        (a, b) =>
          (a.riesgo ? GRAVEDAD[a.riesgo] : 9) - (b.riesgo ? GRAVEDAD[b.riesgo] : 9) || (a.diasRestantes ?? 0) - (b.diasRestantes ?? 0),
      );
  }, [lista.data, riesgo, texto]);

  const columnas: Columna<PostulanteDelTutor>[] = [
    {
      clave: "postulante",
      titulo: "Postulante",
      celda: (p) => (
        <span>
          <Link to={`/tutor/postulantes/${p.inscripcionId}`} className="block font-medium hover:underline">
            {nombrePostulante(p)}
          </Link>
          <span className="block text-xs text-tinta/70">
            {[p.cursoNombre, p.programaNombre].filter(Boolean).join(" · ")}
          </span>
        </span>
      ),
    },
    {
      clave: "avance",
      titulo: "Avance",
      celda: (p) => (
        <span className="flex min-w-24 items-center gap-2">
          <span className="h-2 flex-1 rounded-full bg-tinta/10" aria-hidden>
            <span className="block h-full rounded-full bg-bosque transition-[width] duration-700 ease-(--ease-salida)" style={{ width: `${Math.min(100, p.avance ?? 0)}%` }} />
          </span>
          <span className="w-10 text-right tabular-nums">{Math.round(p.avance ?? 0)}%</span>
        </span>
      ),
    },
    {
      clave: "plazo",
      titulo: "Plazo",
      prioridad: "secundaria",
      celda: (p) => (p.diasRestantes === undefined ? "—" : textoDias(p.diasRestantes)),
    },
    { clave: "riesgo", titulo: "Riesgo", celda: (p) => <Semaforo nivel={p.riesgo} /> },
    {
      clave: "seguimiento",
      titulo: "Último seguimiento",
      prioridad: "secundaria",
      celda: (p) => (
        <span>
          <span className="block">{p.ultimoSeguimiento ? formatearFechaHora(p.ultimoSeguimiento) : "Ninguno"}</span>
          {!!p.seguimientosSinRespuesta && (
            <span className="block text-xs font-medium text-riesgo-alto">
              {p.seguimientosSinRespuesta === 1 ? "1 sin respuesta" : `${p.seguimientosSinRespuesta} sin respuesta`}
            </span>
          )}
        </span>
      ),
    },
  ];

  return (
    <>
      <EncabezadoPagina titulo="Mis postulantes" />
      <div className="mb-4 flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">
          Buscar
          <input
            type="search"
            className="rounded-lg border border-tinta/30 bg-white px-3 py-2"
            placeholder="Nombre o curso"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          Riesgo
          <select
            className="rounded-lg border border-tinta/30 bg-white px-3 py-2"
            value={riesgo}
            onChange={(e) => setRiesgo(e.target.value as NivelRiesgo | "")}
          >
            <option value="">Todos</option>
            <option value="ALTO">Alto</option>
            <option value="MEDIO">Medio</option>
            <option value="BAJO">Bajo</option>
            <option value="SIN_RIESGO">Sin riesgo</option>
          </select>
        </label>
      </div>
      <Tarjeta>
        {lista.isLoading ? (
          <Esqueleto />
        ) : lista.isError ? (
          <ErrorEstado mensaje={lista.error.message} reintentar={() => void lista.refetch()} />
        ) : !lista.data?.items.length ? (
          <Vacio mensaje="Todavía no tienes postulantes asignados. El coordinador te los asigna desde Asignación de tutores." />
        ) : filas.length === 0 ? (
          <Vacio mensaje="Ningún postulante coincide con los filtros." />
        ) : (
          <Tabla
            etiqueta="Mis postulantes"
            columnas={columnas}
            items={filas}
            claveFila={(p) => p.inscripcionId}
            acciones={(p) => (
              <Link
                to={`/tutor/postulantes/${p.inscripcionId}`}
                aria-label={`Ver ficha de ${nombrePostulante(p)}`}
                title={`Ver ficha de ${nombrePostulante(p)}`}
                className="inline-flex items-center gap-1 rounded-lg border border-bosque/40 bg-white px-3 py-1.5 text-xs font-medium hover:bg-papel"
              >
                <span className="hidden laptop:inline">Ver ficha</span>
                <ChevronRight aria-hidden className="size-3.5" />
              </Link>
            )}
          />
        )}
      </Tarjeta>
    </>
  );
}
