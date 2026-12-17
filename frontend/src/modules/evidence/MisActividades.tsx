import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Eye, Upload } from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import type { Pagina } from "@/shared/api/cliente";
import { formatearFecha } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { cn } from "@/shared/ui/cn";
import { Dialogo } from "@/shared/ui/Dialogo";
import { ErrorEstado, Esqueleto, Vacio } from "@/shared/ui/Estados";
import { Tabla, type Columna } from "@/shared/ui/Tabla";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import type { Actividad, ListaActividades } from "@/modules/academic/tipos";
import { CLAVE_AVANCES, useMisAvances } from "@/modules/followup/consultas";
import { errorArchivo, REGLAS_ARCHIVO, tamano } from "./archivo";
import { useAbrirEvidencia } from "./descarga";
import { CLAVE_EVIDENCIAS, ESTADO_EVIDENCIA, type Evidencia } from "./tipos";

type Fila = Actividad & { evidencia?: Evidencia };

function requiereEntrega({ evidencia }: Fila) {
  return !evidencia || evidencia.estado === "RECHAZADA" || evidencia.estado === "PENDIENTE";
}


function Estado({ e }: { e?: Evidencia }) {
  const { texto, clase } = ESTADO_EVIDENCIA[e?.estado ?? "SIN_ENTREGA"];
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", clase)}>{texto}</span>;
}

/** Mis actividades (postulante, RF-13 a RF-15): actividades del curso con la última evidencia y la acción de subir. */
export function MisActividades() {
  const api = useApi();
  const avances = useMisAvances();
  const [elegida, setElegida] = useState<string>();
  const [soloPorAtender, setSoloPorAtender] = useState(false);
  const [subiendo, setSubiendo] = useState<Fila | null>(null);

  const inscripciones = avances.data?.items ?? [];
  const actual = inscripciones.find((i) => i.inscripcionId === elegida) ?? inscripciones[0];

  const actividades = useQuery({
    queryKey: ["academic", "actividades", actual?.cursoId],
    queryFn: ({ signal }) => api.get<ListaActividades>("academic", `/cursos/${actual!.cursoId}/actividades`, { signal }),
    enabled: !!actual,
  });
  const evidencias = useQuery({
    queryKey: [...CLAVE_EVIDENCIAS, actual?.inscripcionId],
    queryFn: ({ signal }) =>
      api.get<Pagina<Evidencia>>("evidence", `/inscripciones/${actual!.inscripcionId}/evidencias`, {
        query: { soloUltima: true, size: 100 },
        signal,
      }),
    enabled: !!actual,
  });

  const filas: Fila[] = useMemo(() => {
    const porActividad = new Map((evidencias.data?.items ?? []).map((e) => [e.actividadId, e]));
    return [...(actividades.data?.items ?? [])]
      .sort((a, b) => a.orden - b.orden)
      .map((a) => ({ ...a, evidencia: porActividad.get(a.id) }));
  }, [actividades.data, evidencias.data]);

  const porAtender = filas.filter(requiereEntrega).sort((a, b) =>
    Number(b.evidencia?.estado === "RECHAZADA") - Number(a.evidencia?.estado === "RECHAZADA")
    || Date.parse(a.fechaLimite) - Date.parse(b.fechaLimite),
  );
  const visibles = soloPorAtender ? porAtender : filas;

  const abrir = useAbrirEvidencia();
  const ver = (e: Evidencia) => abrir(e.id);

  const columnas: Columna<Fila>[] = [
    {
      clave: "actividad",
      titulo: "Actividad",
      celda: (f) => (
        <span>
          <span className="block font-medium">{f.nombre}</span>
          <span className="block text-xs text-tinta/70">
            {f.tipo === "PROYECTO" ? "Proyecto" : "Certificado"} · {f.obligatoria ? "Obligatoria" : "Opcional"}
          </span>
        </span>
      ),
    },
    { clave: "ponderacion", titulo: "Ponderación", prioridad: "secundaria", celda: (f) => `${f.ponderacion} %` },
    { clave: "fecha", titulo: "Fecha límite", celda: (f) => formatearFecha(f.fechaLimite) },
    {
      clave: "estado",
      titulo: "Estado",
      className: "max-w-xs",
      celda: (f) => (
        <span>
          <Estado e={f.evidencia} />
          {f.evidencia?.observacion && (
            <span className="mt-1 block text-xs text-tinta/80">
              <span className="font-medium">Observación:</span> {f.evidencia.observacion}
            </span>
          )}
        </span>
      ),
    },
  ];

  if (avances.isLoading) return <Esqueleto />;
  if (avances.isError) return <ErrorEstado mensaje={avances.error.message} reintentar={() => void avances.refetch()} />;
  if (!actual)
    return (
      <>
        <EncabezadoPagina titulo="Mis actividades" />
        <Vacio
          mensaje="Todavía no estás inscrito en ningún curso."
          accion={
            <Link to="/postulante/inscripcion" className="font-medium underline underline-offset-2">
              Ir a Inscripción
            </Link>
          }
        />
      </>
    );

  return (
    <>
      <EncabezadoPagina titulo="Mis actividades" />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        {inscripciones.length > 1 ? (
          <label className="flex items-center gap-2">
            Curso
            <select
              className="rounded-lg border border-tinta/30 bg-white px-3 py-2"
              value={actual.inscripcionId}
              onChange={(e) => setElegida(e.target.value)}
            >
              {inscripciones.map((i) => (
                <option key={i.inscripcionId} value={i.inscripcionId}>
                  {i.cursoNombre ?? "Curso"}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>
            <span className="font-medium">{actual.cursoNombre ?? "Curso"}</span>
            {actual.programaNombre && <span className="text-tinta/70"> · {actual.programaNombre}</span>}
          </p>
        )}
        <p className="text-tinta/80">Avance: {Math.round(actual.avance)}%</p>
      </div>
      <Tarjeta>
        {actividades.isLoading || evidencias.isLoading ? (
          <Esqueleto />
        ) : actividades.isError || evidencias.isError ? (
          <ErrorEstado
            mensaje={(actividades.error ?? evidencias.error)!.message}
            reintentar={() => {
              void actividades.refetch();
              void evidencias.refetch();
            }}
          />
        ) : filas.length === 0 ? (
          <Vacio mensaje="Tu curso todavía no tiene actividades." />
        ) : (
          <>
            <div aria-label="Filtrar actividades" role="group" className="mb-4 flex flex-wrap gap-2 border-b border-tinta/10 pb-3">
              <Boton variante={soloPorAtender ? "fantasma" : "secundario"} aria-pressed={!soloPorAtender}
                onClick={() => setSoloPorAtender(false)}>Todas ({filas.length})</Boton>
              <Boton variante={soloPorAtender ? "secundario" : "fantasma"} aria-pressed={soloPorAtender}
                onClick={() => setSoloPorAtender(true)}>Por atender ({porAtender.length})</Boton>
            </div>
            {visibles.length === 0 ? <Vacio mensaje="No tienes entregas por atender." /> : (
              <Tabla
                etiqueta="Mis actividades"
                columnas={columnas}
                items={visibles}
                claveFila={(f) => f.id}
                acciones={(f) => {
                  const e = f.evidencia;
                  const puedeSubir = requiereEntrega(f);
                  return (
                    <>
                      {e && (
                        <Boton variante="secundario" tam="chico" onClick={() => void ver(e)} aria-label={`Ver archivo de ${f.nombre}`}>
                          <Eye aria-hidden className="size-3.5" />
                          <span className="inline sm:hidden laptop:inline">Ver</span>
                        </Boton>
                      )}
                      {puedeSubir && (
                        <Boton tam="chico" onClick={() => setSubiendo(f)} aria-label={`${e?.estado === "RECHAZADA" ? "Volver a subir" : "Subir"} evidencia de ${f.nombre}`}>
                          <Upload aria-hidden className="size-3.5" />
                          <span className="inline sm:hidden laptop:inline">{e?.estado === "RECHAZADA" ? "Volver a subir" : "Subir"}</span>
                        </Boton>
                      )}
                    </>
                  );
                }}
              />
            )}
          </>
        )}
      </Tarjeta>
      {subiendo && <DialogoSubir inscripcionId={actual.inscripcionId} fila={subiendo} alCerrar={() => setSubiendo(null)} />}
    </>
  );
}

function DialogoSubir({ inscripcionId, fila, alCerrar }: { inscripcionId: string; fila: Fila; alCerrar: () => void }) {
  const api = useApi();
  const [archivo, setArchivo] = useState<File | null>(null);
  const [comentario, setComentario] = useState("");
  const [intentado, setIntentado] = useState(false);
  const regla = REGLAS_ARCHIVO[fila.tipo];
  const error = errorArchivo(archivo, fila.tipo);
  const previa = fila.evidencia?.estado === "RECHAZADA" ? fila.evidencia : undefined;

  const subir = useMutacion(
    () => {
      const datos = new FormData();
      datos.append("archivo", archivo!);
      if (comentario.trim()) datos.append("comentario", comentario.trim());
      return api.post<Evidencia>("evidence", `/inscripciones/${inscripcionId}/actividades/${fila.id}/evidencias`, datos);
    },
    {
      exito: "Evidencia enviada. Tu tutor la revisará.",
      invalidar: [CLAVE_EVIDENCIAS, CLAVE_AVANCES],
      alTerminar: alCerrar,
    },
  );

  return (
    <Dialogo abierto alCerrar={alCerrar} titulo={`Subir evidencia: ${fila.nombre}`}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setIntentado(true);
          if (!error) subir.mutate();
        }}
      >
        {previa && (
          <div className="rounded-lg border border-riesgo-alto/40 bg-riesgo-alto/5 p-3 text-sm">
            <p className="font-medium">Versión {previa.version} rechazada</p>
            {previa.observacion && <p className="mt-1">Observación del tutor: {previa.observacion}</p>}
          </div>
        )}
        <div className="flex flex-col gap-1">
          <label htmlFor="archivo-evidencia" className="text-sm font-medium">
            Archivo<span aria-hidden className="text-laca"> *</span>
          </label>
          <label
            className={cn(
              "flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center text-sm hover:bg-coco/50",
              intentado && error ? "border-riesgo-alto" : "border-tinta/30",
            )}
          >
            <Upload aria-hidden className="size-6 text-tinta/60" />
            {archivo ? (
              <span>
                <span className="block font-medium">{archivo.name}</span>
                <span className="block text-xs text-tinta/70">{tamano(archivo.size)}</span>
              </span>
            ) : (
              <span>Haz clic para elegir el archivo</span>
            )}
            <span className="text-xs text-tinta/70">{regla.texto}</span>
            <input
              id="archivo-evidencia"
              type="file"
              className="sr-only"
              accept={regla.extensiones.join(",")}
              aria-invalid={intentado && !!error}
              aria-describedby={intentado && error ? "archivo-error" : undefined}
              onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
            />
          </label>
          {intentado && error && (
            <p id="archivo-error" role="alert" className="text-xs text-riesgo-alto">
              {error}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="comentario-evidencia" className="text-sm font-medium">
            Comentario para tu tutor
          </label>
          <textarea
            id="comentario-evidencia"
            rows={3}
            maxLength={1000}
            className="rounded-lg border border-tinta/30 bg-white px-3 py-2 text-sm"
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar} disabled={subir.isPending}>
            Cancelar
          </Boton>
          <Boton type="submit" disabled={subir.isPending}>
            {subir.isPending ? "Subiendo…" : "Enviar"}
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}
