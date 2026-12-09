import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ClipboardCheck, Eye, FileText, GraduationCap, Mail, MapPin, Phone } from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import type { Pagina } from "@/shared/api/cliente";
import { formatearFecha, formatearFechaHora } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { cn } from "@/shared/ui/cn";
import { ErrorEstado, Esqueleto, Vacio } from "@/shared/ui/Estados";
import { Migas } from "@/shared/ui/Migas";
import { Semaforo } from "@/shared/ui/Semaforo";
import { Tabla, type Columna } from "@/shared/ui/Tabla";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import type { Actividad, ContactoPostulante, Inscripcion, ListaActividades } from "@/modules/academic/tipos";
import { useDescarga } from "@/modules/reports/Reportes";
import { DialogoRevisar } from "@/modules/evidence/EvidenciasPorRevisar";
import { useAbrirEvidencia } from "@/modules/evidence/descarga";
import { CLAVE_EVIDENCIAS, ESTADO_EVIDENCIA, type Evidencia, type EvidenciaPorRevisar } from "@/modules/evidence/tipos";
import { textoDias } from "../MiAvance";
import { useMisPostulantes, useRiesgo } from "../consultas";
import { ESTADO_PROCESO, textoMotivo, type Avance } from "../tipos";
import { nombrePostulante } from "./MisPostulantes";
import { Seguimientos } from "./Seguimientos";
import { Historial } from "@/modules/audit/Historial";

type Pestana = "actividades" | "seguimientos" | "historial";
type Fila = Actividad & { evidencia?: Evidencia };

/** Ficha del postulante (tutor, RF-18, RF-19 y RF-29): avance, riesgo, actividades con evidencias y seguimientos. */
export function FichaPostulante() {
  const { inscripcionId = "" } = useParams();
  const api = useApi();
  const [pestana, setPestana] = useState<Pestana>("actividades");
  const { ocupado, descargar } = useDescarga();

  const postulantes = useMisPostulantes();
  const resumen = postulantes.data?.items.find((p) => p.inscripcionId === inscripcionId);
  const inscripcion = useQuery({
    queryKey: ["academic", "inscripcion", inscripcionId],
    queryFn: ({ signal }) => api.get<Inscripcion>("academic", `/inscripciones/${inscripcionId}`, { signal }),
  });
  const avance = useQuery({
    queryKey: ["followup", "avance", inscripcionId],
    queryFn: ({ signal }) => api.get<Avance>("followup", `/inscripciones/${inscripcionId}/avance`, { signal }),
  });
  const riesgo = useRiesgo(inscripcionId);

  const contacto = inscripcion.data?.postulante;
  const nombre = resumen
    ? nombrePostulante(resumen)
    : contacto
      ? `${contacto.nombres} ${contacto.apellidos}`.trim()
      : "Postulante";
  const cursoId = inscripcion.data?.cursoId ?? resumen?.cursoId;

  if (inscripcion.isError && avance.isError)
    return <ErrorEstado mensaje={inscripcion.error.message} reintentar={() => void inscripcion.refetch()} />;

  const a = avance.data;
  const motivos = (riesgo.data?.motivos ?? []).filter((m) => m.codigo !== "SIN_MOTIVOS");

  return (
    <>
      <Migas items={[{ texto: "Mis postulantes", a: "/tutor/postulantes" }, { texto: nombre }]} />
      <EncabezadoPagina
        titulo={nombre}
        acciones={
          resumen && (
            <Boton
              variante="secundario"
              disabled={ocupado !== null}
              onClick={() =>
                void descargar("individual", `/reportes/individual/${resumen.postulanteId}`, "reporte-individual.pdf", { inscripcionId })
              }
            >
              <FileText aria-hidden className="size-4" />
              {ocupado ? "Generando…" : "Reporte PDF"}
            </Boton>
          )
        }
      />
      {resumen && (
        <p className="-mt-3 mb-4 text-sm text-tinta/70">{[resumen.cursoNombre, resumen.programaNombre].filter(Boolean).join(" · ")}</p>
      )}

      {contacto && <DatosPostulante c={contacto} />}

      <div className="mb-4 grid gap-4 md:grid-cols-3">
        <Tarjeta>
          <p className="text-sm text-tinta/70">Avance</p>
          {a ? (
            <>
              <p className="mt-1 text-3xl font-semibold">{Math.round(a.avance)}%</p>
              <p className="text-sm text-tinta/70">
                Esperado hoy: {Math.round(a.avanceEsperado)}% · {a.actividadesAprobadas ?? 0} de {a.actividadesTotal ?? 0} aprobadas
              </p>
            </>
          ) : (
            <Esqueleto filas={1} />
          )}
        </Tarjeta>
        <Tarjeta>
          <p className="text-sm text-tinta/70">Riesgo</p>
          <div className="mt-2">
            <Semaforo nivel={riesgo.data?.nivel} />
          </div>
          {motivos.length > 0 && (
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm">
              {motivos.map((m) => (
                <li key={m.codigo}>{textoMotivo(m)}</li>
              ))}
            </ul>
          )}
        </Tarjeta>
        <Tarjeta>
          <p className="text-sm text-tinta/70">Plazo</p>
          {a ? (
            <>
              <p className="mt-1 text-lg font-semibold">{textoDias(a.diasRestantes)}</p>
              <p className="text-sm text-tinta/70">
                {formatearFecha(a.fechaLimiteEfectiva)} · {ESTADO_PROCESO[a.estadoProceso] ?? a.estadoProceso}
              </p>
            </>
          ) : (
            <Esqueleto filas={1} />
          )}
        </Tarjeta>
      </div>

      <div role="tablist" aria-label="Secciones de la ficha" className="mb-4 flex gap-1 border-b border-tinta/15">
        {(
          [
            ["actividades", "Actividades y evidencias"],
            ["seguimientos", "Seguimientos"],
            ["historial", "Historial"],
          ] as const
        ).map(([id, texto]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`pestana-${id}`}
            aria-selected={pestana === id}
            aria-controls={`panel-${id}`}
            onClick={() => setPestana(id)}
            className={cn(
              "-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors duration-150",
              pestana === id ? "border-accion text-tinta" : "border-transparent text-tinta/70 hover:text-tinta",
            )}
          >
            {texto}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${pestana}`} aria-labelledby={`pestana-${pestana}`}>
        {pestana === "actividades" ? (
          <ActividadesDelPostulante inscripcionId={inscripcionId} cursoId={cursoId} nombre={nombre} cursoNombre={resumen?.cursoNombre} />
        ) : pestana === "seguimientos" ? (
          <Seguimientos inscripcionId={inscripcionId} />
        ) : (
          <Historial postulanteId={resumen?.postulanteId} inscripcionId={inscripcionId} />
        )}
      </div>
    </>
  );
}

function ActividadesDelPostulante(p: { inscripcionId: string; cursoId?: string; nombre: string; cursoNombre?: string | null }) {
  const api = useApi();
  const abrir = useAbrirEvidencia();
  const [revisando, setRevisando] = useState<EvidenciaPorRevisar | null>(null);

  const actividades = useQuery({
    queryKey: ["academic", "actividades", p.cursoId],
    queryFn: ({ signal }) => api.get<ListaActividades>("academic", `/cursos/${p.cursoId}/actividades`, { signal }),
    enabled: !!p.cursoId,
  });
  const evidencias = useQuery({
    queryKey: [...CLAVE_EVIDENCIAS, p.inscripcionId],
    queryFn: ({ signal }) =>
      api.get<Pagina<Evidencia>>("evidence", `/inscripciones/${p.inscripcionId}/evidencias`, {
        query: { soloUltima: true, size: 100 },
        signal,
      }),
  });

  const filas: Fila[] = useMemo(() => {
    const porActividad = new Map((evidencias.data?.items ?? []).map((e) => [e.actividadId, e]));
    return [...(actividades.data?.items ?? [])].sort((a, b) => a.orden - b.orden).map((a) => ({ ...a, evidencia: porActividad.get(a.id) }));
  }, [actividades.data, evidencias.data]);

  const columnas: Columna<Fila>[] = [
    {
      clave: "actividad",
      titulo: "Actividad",
      celda: (f) => (
        <span>
          <span className="block font-medium">{f.nombre}</span>
          <span className="block text-xs text-tinta/70">
            {f.tipo === "PROYECTO" ? "Proyecto" : "Certificado"} · {f.ponderacion} % · vence {formatearFecha(f.fechaLimite)}
          </span>
        </span>
      ),
    },
    {
      clave: "estado",
      titulo: "Evidencia",
      className: "max-w-xs",
      celda: (f) => {
        const e = f.evidencia;
        const { texto, clase } = ESTADO_EVIDENCIA[e?.estado ?? "SIN_ENTREGA"];
        return (
          <span>
            <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", clase)}>{texto}</span>
            {e && (
              <span className="mt-1 block text-xs text-tinta/70">
                Versión {e.version} · {formatearFechaHora(e.cargadaEn)}
              </span>
            )}
            {e?.observacion && <span className="mt-1 block text-xs">Observación: {e.observacion}</span>}
          </span>
        );
      },
    },
  ];

  if (actividades.isLoading || evidencias.isLoading || !p.cursoId) return <Esqueleto />;
  if (actividades.isError || evidencias.isError)
    return (
      <ErrorEstado
        mensaje={(actividades.error ?? evidencias.error)!.message}
        reintentar={() => {
          void actividades.refetch();
          void evidencias.refetch();
        }}
      />
    );
  if (filas.length === 0) return <Vacio mensaje="El curso todavía no tiene actividades." />;

  return (
    <Tarjeta>
      <Tabla
        etiqueta="Actividades del postulante"
        columnas={columnas}
        items={filas}
        claveFila={(f) => f.id}
        acciones={(f) => {
          const e = f.evidencia;
          if (!e) return null;
          return (
            <>
              <Boton variante="secundario" tam="chico" onClick={() => void abrir(e.id)} aria-label={`Ver archivo de ${f.nombre}`}>
                <Eye aria-hidden className="size-3.5" />
                <span className="hidden laptop:inline">Ver</span>
              </Boton>
              {e.estado === "EN_REVISION" && (
                <Boton
                  tam="chico"
                  aria-label={`Revisar ${f.nombre}`}
                  onClick={() =>
                    setRevisando({
                      evidenciaId: e.id,
                      inscripcionId: p.inscripcionId,
                      actividadId: f.id,
                      actividadNombre: f.nombre,
                      postulanteId: "",
                      postulanteNombre: p.nombre,
                      cursoId: p.cursoId,
                      cursoNombre: p.cursoNombre ?? undefined,
                      version: e.version,
                      cargadaEn: e.cargadaEn,
                    })
                  }
                >
                  <ClipboardCheck aria-hidden className="size-3.5" />
                  <span className="hidden laptop:inline">Revisar</span>
                </Boton>
              )}
            </>
          );
        }}
      />
      {revisando && <DialogoRevisar item={revisando} alCerrar={() => setRevisando(null)} />}
    </Tarjeta>
  );
}

/** Información del postulante: cómo contactarlo y su formación. Sin identificación ni fecha de nacimiento. */
function DatosPostulante({ c }: { c: ContactoPostulante }) {
  const formacion = [c.tituloTercerNivel, c.institucionTitulo].filter(Boolean).join(" · ");
  const experiencia =
    c.aniosExperiencia == null ? null : `${c.aniosExperiencia} ${c.aniosExperiencia === 1 ? "año" : "años"} de experiencia`;
  const enlace = "underline-offset-2 hover:underline";
  const datos: { Icono: typeof Mail; texto: string; valor: React.ReactNode }[] = [
    { Icono: Mail, texto: "Correo", valor: <a className={enlace} href={`mailto:${c.email}`}>{c.email}</a> },
  ];
  if (c.telefono)
    datos.push({ Icono: Phone, texto: "Teléfono", valor: <a className={enlace} href={`tel:${c.telefono}`}>{c.telefono}</a> });
  if (c.ciudad) datos.push({ Icono: MapPin, texto: "Ciudad", valor: c.ciudad });
  if (formacion || experiencia)
    datos.push({ Icono: GraduationCap, texto: "Formación", valor: [formacion, experiencia].filter(Boolean).join(" · ") });
  return (
    <Tarjeta className="mb-4">
      <h2 className="sr-only">Información del postulante</h2>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
        {datos.map((d) => (
          <div key={d.texto} className="flex min-w-0 items-start gap-2">
            <d.Icono aria-hidden className="mt-0.5 size-4 shrink-0 text-dato" />
            <div className="min-w-0">
              <dt className="text-xs text-tinta/70">{d.texto}</dt>
              <dd className="break-words">{d.valor}</dd>
            </div>
          </div>
        ))}
      </dl>
    </Tarjeta>
  );
}
