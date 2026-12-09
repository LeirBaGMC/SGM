import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ClipboardCheck, Eye } from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import type { Pagina } from "@/shared/api/cliente";
import { formatearFechaHora } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { cn } from "@/shared/ui/cn";
import { Dialogo } from "@/shared/ui/Dialogo";
import { ErrorEstado, Esqueleto, Vacio } from "@/shared/ui/Estados";
import { Tabla, type Columna } from "@/shared/ui/Tabla";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { useMisPostulantes } from "@/modules/followup/consultas";
import { useSesion } from "@/shared/auth/useSesion";
import { useNombresCoordinador } from "./nombresCoordinador";
import { useAbrirEvidencia } from "./descarga";
import { tamano } from "./archivo";
import { CLAVE_EVIDENCIAS, type Evidencia, type EvidenciaPorRevisar } from "./tipos";

export const CLAVE_BANDEJA = ["evidence", "tutor", "por-revisar"] as const;
/** Días de espera desde los que la evidencia se resalta. */
const DIAS_ALERTA = 3;

export const textoEspera = (dias?: number) =>
  dias === undefined ? "" : dias <= 0 ? "Hoy" : dias === 1 ? "Hace 1 día" : `Hace ${dias} días`;

/** Evidencias por revisar (tutor y coordinador, RF-16 y RF-17): bandeja con aprobar y rechazar con observación. */
export function EvidenciasPorRevisar() {
  const api = useApi();
  const abrir = useAbrirEvidencia();
  const [curso, setCurso] = useState("");
  const [revisando, setRevisando] = useState<EvidenciaPorRevisar | null>(null);

  const bandeja = useQuery({
    queryKey: [...CLAVE_BANDEJA],
    queryFn: ({ signal }) =>
      api.get<Pagina<EvidenciaPorRevisar>>("evidence", "/tutor/evidencias-por-revisar", { query: { size: 100 }, signal }),
  });

  // evidence no siempre trae los nombres: el tutor los toma de sus asignados (followup) y el coordinador de academic.
  const { tieneRol } = useSesion();
  const postulantes = useMisPostulantes(tieneRol("tutor"));
  const deCoordinador = useNombresCoordinador(tieneRol("coordinador"));
  const items = useMemo(() => {
    const porInscripcion = new Map((postulantes.data?.items ?? []).map((p) => [p.inscripcionId, p]));
    return (bandeja.data?.items ?? []).map((e) => {
      const p = porInscripcion.get(e.inscripcionId);
      const c = deCoordinador.get(e.inscripcionId);
      return {
        ...e,
        postulanteNombre: e.postulanteNombre || p?.postulanteNombre || c?.postulanteNombre || undefined,
        cursoNombre: e.cursoNombre || p?.cursoNombre || c?.cursoNombre || undefined,
      };
    });
  }, [bandeja.data, postulantes.data, deCoordinador]);
  const cursos = useMemo(() => {
    const m = new Map<string, string>();
    items.forEach((e) => e.cursoId && m.set(e.cursoId, e.cursoNombre ?? "Curso"));
    return [...m].map(([id, nombre]) => ({ id, nombre }));
  }, [items]);
  const filas = useMemo(
    () =>
      items
        .filter((e) => !curso || e.cursoId === curso)
        .sort((a, b) => a.cargadaEn.localeCompare(b.cargadaEn)),
    [items, curso],
  );

  const columnas: Columna<EvidenciaPorRevisar>[] = [
    {
      clave: "postulante",
      titulo: "Postulante",
      celda: (e) => <span className="font-medium">{e.postulanteNombre ?? "Postulante"}</span>,
    },
    {
      clave: "actividad",
      titulo: "Actividad",
      celda: (e) => (
        <span>
          <span className="block">{e.actividadNombre ?? "Actividad"}</span>
          {e.cursoNombre && <span className="block text-xs text-tinta/70">{e.cursoNombre}</span>}
        </span>
      ),
    },
    { clave: "version", titulo: "Versión", prioridad: "secundaria", celda: (e) => e.version },
    {
      clave: "cargada",
      titulo: "Enviada",
      celda: (e) => (
        <span>
          <span className="block">{formatearFechaHora(e.cargadaEn)}</span>
          <span
            className={cn(
              "block text-xs",
              (e.diasEsperando ?? 0) >= DIAS_ALERTA ? "font-medium text-riesgo-alto" : "text-tinta/70",
            )}
          >
            {textoEspera(e.diasEsperando)}
          </span>
        </span>
      ),
    },
  ];

  return (
    <>
      <EncabezadoPagina titulo="Evidencias por revisar" />
      {cursos.length > 1 && (
        <label className="mb-4 flex items-center gap-2 text-sm">
          Curso
          <select
            className="rounded-lg border border-tinta/30 bg-white px-3 py-2"
            value={curso}
            onChange={(e) => setCurso(e.target.value)}
          >
            <option value="">Todos</option>
            {cursos.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>
      )}
      <Tarjeta>
        {bandeja.isLoading ? (
          <Esqueleto />
        ) : bandeja.isError ? (
          <ErrorEstado mensaje={bandeja.error.message} reintentar={() => void bandeja.refetch()} />
        ) : filas.length === 0 ? (
          <Vacio mensaje="No tienes evidencias pendientes de revisión." />
        ) : (
          <Tabla
            etiqueta="Evidencias por revisar"
            columnas={columnas}
            items={filas}
            claveFila={(e) => e.evidenciaId}
            acciones={(e) => {
              const nombre = `${e.actividadNombre ?? "la actividad"} de ${e.postulanteNombre ?? "el postulante"}`;
              return (
                <>
                  <Boton variante="secundario" tam="chico" onClick={() => void abrir(e.evidenciaId)} aria-label={`Ver archivo de ${nombre}`}>
                    <Eye aria-hidden className="size-3.5" />
                    <span className="hidden laptop:inline">Ver</span>
                  </Boton>
                  <Boton tam="chico" onClick={() => setRevisando(e)} aria-label={`Revisar ${nombre}`}>
                    <ClipboardCheck aria-hidden className="size-3.5" />
                    <span className="hidden laptop:inline">Revisar</span>
                  </Boton>
                </>
              );
            }}
          />
        )}
      </Tarjeta>
      {revisando && <DialogoRevisar item={revisando} alCerrar={() => setRevisando(null)} />}
    </>
  );
}

/** Diálogo de revisión (aprobar o rechazar). También se usa desde la ficha del postulante. */
export function DialogoRevisar({ item, alCerrar }: { item: EvidenciaPorRevisar; alCerrar: () => void }) {
  const api = useApi();
  const abrir = useAbrirEvidencia();
  const [observacion, setObservacion] = useState("");
  const [faltaObservacion, setFaltaObservacion] = useState(false);

  const detalle = useQuery({
    queryKey: ["evidence", "evidencia", item.evidenciaId],
    queryFn: ({ signal }) => api.get<Evidencia>("evidence", `/evidencias/${item.evidenciaId}`, { signal }),
  });

  const opciones = { invalidar: [CLAVE_BANDEJA, CLAVE_EVIDENCIAS, ["followup"]], alTerminar: alCerrar };
  const aprobar = useMutacion(
    () => api.post<Evidencia>("evidence", `/evidencias/${item.evidenciaId}/aprobacion`, observacion.trim() ? { observacion: observacion.trim() } : {}),
    { ...opciones, exito: "Evidencia aprobada. El avance del postulante se actualiza en unos segundos." },
  );
  const rechazar = useMutacion(
    () => api.post<Evidencia>("evidence", `/evidencias/${item.evidenciaId}/rechazo`, { observacion: observacion.trim() }),
    { ...opciones, exito: "Evidencia rechazada. El postulante verá tu observación." },
  );
  const ocupado = aprobar.isPending || rechazar.isPending;
  const archivo = detalle.data?.archivo;

  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Revisar evidencia">
      <div className="space-y-4 text-sm">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-tinta/70">Postulante</dt>
          <dd className="font-medium">{item.postulanteNombre ?? "Postulante"}</dd>
          <dt className="text-tinta/70">Actividad</dt>
          <dd>{item.actividadNombre ?? "Actividad"}</dd>
          {item.cursoNombre && (
            <>
              <dt className="text-tinta/70">Curso</dt>
              <dd>{item.cursoNombre}</dd>
            </>
          )}
          <dt className="text-tinta/70">Versión</dt>
          <dd>
            {item.version} · enviada {formatearFechaHora(item.cargadaEn)}
          </dd>
        </dl>

        {detalle.isLoading ? (
          <Esqueleto />
        ) : (
          detalle.data && (
            <>
              {detalle.data.comentarioPostulante && (
                <div className="rounded-lg bg-fondo/60 p-3">
                  <p className="text-xs font-medium text-tinta/70">Comentario del postulante</p>
                  <p className="mt-1 whitespace-pre-line">{detalle.data.comentarioPostulante}</p>
                </div>
              )}
              {archivo && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-tinta/20 p-3">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{archivo.nombreOriginal}</span>
                    <span className="block text-xs text-tinta/70">{tamano(archivo.tamanioBytes)}</span>
                  </span>
                  <Boton variante="secundario" tam="chico" onClick={() => void abrir(item.evidenciaId)}>
                    <Eye aria-hidden className="size-3.5" />
                    Abrir archivo
                  </Boton>
                </div>
              )}
            </>
          )
        )}

        <div className="flex flex-col gap-1">
          <label htmlFor="observacion-revision" className="font-medium">
            Observación
          </label>
          <textarea
            id="observacion-revision"
            rows={3}
            maxLength={1000}
            className={cn(
              "rounded-lg border bg-white px-3 py-2",
              faltaObservacion ? "border-riesgo-alto" : "border-tinta/30",
            )}
            aria-invalid={faltaObservacion}
            aria-describedby={faltaObservacion ? "observacion-error" : "observacion-ayuda"}
            value={observacion}
            onChange={(e) => {
              setObservacion(e.target.value);
              if (e.target.value.trim()) setFaltaObservacion(false);
            }}
          />
          {faltaObservacion ? (
            <p id="observacion-error" role="alert" className="text-xs text-riesgo-alto">
              Escribe qué debe corregir el postulante para poder rechazar.
            </p>
          ) : (
            <p id="observacion-ayuda" className="text-xs text-tinta/70">
              Opcional al aprobar; obligatoria al rechazar.
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar} disabled={ocupado}>
            Cancelar
          </Boton>
          <Boton
            variante="secundario"
            disabled={ocupado}
            onClick={() => {
              if (!observacion.trim()) setFaltaObservacion(true);
              else rechazar.mutate();
            }}
          >
            {rechazar.isPending ? "Rechazando…" : "Rechazar"}
          </Boton>
          <Boton disabled={ocupado} onClick={() => aprobar.mutate()}>
            {aprobar.isPending ? "Aprobando…" : "Aprobar"}
          </Boton>
        </div>
      </div>
    </Dialogo>
  );
}
