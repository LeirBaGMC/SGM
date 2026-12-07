import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useQueries, useQuery } from "@tanstack/react-query";
import { BookOpen, UserCheck, UserMinus, UserPlus } from "lucide-react";
import { z } from "zod";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import type { Pagina } from "@/shared/api/cliente";
import { formatearFecha } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { ConfirmarAccion, Dialogo } from "@/shared/ui/Dialogo";
import { Vacio } from "@/shared/ui/Estados";
import { CampoArea, CampoSelect, Formulario } from "@/shared/ui/Formulario";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { TablaPaginada, type Columna } from "@/shared/ui/TablaPaginada";
import { CLAVES, useTutores } from "./consultas";
import { nombreCompleto, type Convocatoria, type Curso, type Inscripcion, type Postulacion, type Programa } from "../tipos";

const MAX = 100;

const esquemaAsignar = z.object({
  cursoId: z.string().min(1, "Elige el curso."),
  tutorId: z.string().min(1, "Elige el tutor."),
});
type ValoresAsignar = z.infer<typeof esquemaAsignar>;

const esquemaTutor = z.object({
  tutorId: z.string().min(1, "Elige el tutor."),
  motivo: z.string().trim().min(5, "Explica el motivo (mínimo 5 caracteres).").max(500, "Máximo 500 caracteres."),
});
type ValoresTutor = z.infer<typeof esquemaTutor>;

const esquemaInscribir = z.object({
  motivo: z.string().trim().min(5, "Explica el motivo (mínimo 5 caracteres).").max(500, "Máximo 500 caracteres."),
});
type ValoresInscribir = z.infer<typeof esquemaInscribir>;

type Modal = { tipo: "asignar" | "tutor" | "inscribir" | "quitar"; postulacion: Postulacion } | null;

/** Estado de la fila según D-20: asignación → inscripción del postulante → tutor. */
function estadoFila(p: Postulacion, ins: Inscripcion | undefined) {
  if (ins) return ins.estado === "ACTIVA" ? { texto: "Inscrito", clase: "text-riesgo-bajo" } : { texto: "Inscripción cancelada", clase: "text-tinta/70" };
  if (p.asignacion) return { texto: "Asignado, falta inscribirse", clase: "text-riesgo-medio" };
  return { texto: "Sin asignar", clase: "text-riesgo-alto" };
}

/** Postulantes de un programa: asignar curso y tutor, inscribir en su nombre y cambiar tutor (RF-08, RF-12, RF-17, D-20). */
export function AsignacionTutores() {
  const api = useApi();
  const [params, setParams] = useSearchParams();
  const [filtros, setFiltros] = useState({ page: 1, size: 20, sinAsignar: false });
  const [modal, setModal] = useState<Modal>(null);
  const cerrar = () => setModal(null);

  const programas = useQuery({
    queryKey: [...CLAVES.programas, { size: MAX }],
    queryFn: ({ signal }) => api.get<Pagina<Programa>>("academic", "/programas", { query: { size: MAX }, signal }),
  });
  const programaId = params.get("programa") ?? programas.data?.items[0]?.id ?? "";

  const postulaciones = useQuery({
    queryKey: [...CLAVES.postulaciones, programaId, filtros],
    queryFn: ({ signal }) =>
      api.get<Pagina<Postulacion>>("academic", `/programas/${programaId}/postulaciones`, {
        query: { page: filtros.page, size: filtros.size, sinAsignar: filtros.sinAsignar || undefined },
        signal,
      }),
    enabled: !!programaId,
    placeholderData: keepPreviousData,
  });

  // Catálogos para mostrar nombres: cursos del programa, tutores e inscripciones (tutor vigente y estado).
  const convocatorias = useQuery({
    queryKey: [...CLAVES.convocatorias, programaId, { size: MAX }],
    queryFn: ({ signal }) =>
      api.get<Pagina<Convocatoria>>("academic", `/programas/${programaId}/convocatorias`, { query: { size: MAX }, signal }),
    enabled: !!programaId,
  });
  const cursosPorConvocatoria = useQueries({
    queries: (convocatorias.data?.items ?? []).map((c) => ({
      queryKey: [...CLAVES.cursos, c.id, { size: MAX }],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.get<Pagina<Curso>>("academic", `/convocatorias/${c.id}/cursos`, { query: { size: MAX }, signal }),
    })),
  });
  const tutores = useTutores();
  const inscripciones = useQuery({
    queryKey: [...CLAVES.inscripciones, { programaId, size: MAX }],
    queryFn: ({ signal }) => api.get<Pagina<Inscripcion>>("academic", "/inscripciones", { query: { programaId, size: MAX }, signal }),
    enabled: !!programaId,
  });

  const cursos = useMemo(() => {
    const m = new Map<string, Curso & { convocatoria: string }>();
    cursosPorConvocatoria.forEach((q, i) =>
      q.data?.items.forEach((c) => m.set(c.id, { ...c, convocatoria: convocatorias.data?.items[i]?.nombre ?? "" })),
    );
    return m;
  }, [cursosPorConvocatoria, convocatorias.data]);
  const nombreTutor = useMemo(() => new Map((tutores.data?.items ?? []).map((t) => [t.id, nombreCompleto(t)])), [tutores.data]);
  const inscripcion = useMemo(() => new Map((inscripciones.data?.items ?? []).map((i) => [i.id, i])), [inscripciones.data]);

  const insDe = (p: Postulacion) => (p.asignacion?.inscripcionId ? inscripcion.get(p.asignacion.inscripcionId) : undefined);
  const tutorDe = (p: Postulacion) => insDe(p)?.tutorId ?? p.asignacion?.tutorId;
  const cursoDe = (p: Postulacion) => insDe(p)?.cursoId ?? p.asignacion?.cursoId;

  const opcionesCurso = [...cursos.values()]
    .filter((c) => c.estado === "PUBLICADO")
    .map((c) => ({ valor: c.id, texto: `${c.nombre} (${c.convocatoria})` }));
  const opcionesTutor = (tutores.data?.items ?? []).map((t) => ({ valor: t.id, texto: `${nombreCompleto(t)} · ${t.email}` }));

  const invalidar = [CLAVES.postulaciones, CLAVES.inscripciones];
  const asignar = useMutacion(
    ({ id, ...body }: ValoresAsignar & { id: string }) => api.put("academic", `/postulaciones/${id}/asignacion`, body),
    { exito: "Curso y tutor asignados. El postulante ya puede inscribirse.", invalidar, alTerminar: cerrar },
  );
  const quitar = useMutacion((p: Postulacion) => api.delete("academic", `/postulaciones/${p.id}/asignacion`), {
    exito: "Asignación quitada.",
    invalidar,
    alTerminar: cerrar,
  });
  const inscribir = useMutacion(
    ({ asignacionId, motivo }: { asignacionId: string; motivo: string }) => api.post("academic", "/inscripciones", { asignacionId, motivo }),
    { exito: "Postulante inscrito. El motivo quedó en la bitácora.", invalidar, alTerminar: cerrar },
  );
  const cambiarTutor = useMutacion(
    ({ inscripcionId, ...body }: ValoresTutor & { inscripcionId: string }) => api.put("academic", `/inscripciones/${inscripcionId}/tutor`, body),
    { exito: "Tutor cambiado. El tutor anterior ya no ve a este postulante.", invalidar, alTerminar: cerrar },
  );

  const columnas: Columna<Postulacion>[] = [
    {
      clave: "postulante",
      titulo: "Postulante",
      celda: (p) =>
        p.postulante ? (
          <span>
            <span className="block font-medium">{nombreCompleto(p.postulante)}</span>
            {`${p.postulante.nombres} ${p.postulante.apellidos}`.trim() && (
              <span className="block text-xs text-tinta/70">{p.postulante.email}</span>
            )}
          </span>
        ) : (
          "—"
        ),
    },
    { clave: "fecha", titulo: "Postulación", prioridad: "secundaria", celda: (p) => formatearFecha(p.creadaEn) },
    {
      clave: "curso",
      titulo: "Curso",
      celda: (p) => {
        const id = cursoDe(p);
        return id ? (cursos.get(id)?.nombre ?? "Curso no disponible") : <span className="text-tinta/70">—</span>;
      },
    },
    {
      clave: "tutor",
      titulo: "Tutor",
      celda: (p) => {
        const id = tutorDe(p);
        return id ? (nombreTutor.get(id) ?? "Tutor inactivo") : <span className="text-tinta/70">—</span>;
      },
    },
    {
      clave: "estado",
      titulo: "Estado",
      celda: (p) => {
        const e = estadoFila(p, insDe(p));
        return <span className={e.clase}>{e.texto}</span>;
      },
    },
  ];

  const programaActual = programas.data?.items.find((p) => p.id === programaId);

  if (programas.isSuccess && programas.data.items.length === 0)
    return (
      <>
        <EncabezadoPagina titulo="Asignación de tutores" />
        <Vacio mensaje="Todavía no coordinas ningún programa. Pide al administrador que te asigne uno." />
      </>
    );

  return (
    <>
      <EncabezadoPagina titulo="Asignación de tutores" />
      <Tarjeta>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2 text-sm">
            Programa
            <select
              className="rounded-lg border border-tinta/30 bg-white px-3 py-2"
              value={programaId}
              onChange={(e) => {
                setParams({ programa: e.target.value });
                setFiltros((f) => ({ ...f, page: 1 }));
              }}
            >
              {programas.data?.items.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-accion"
              checked={filtros.sinAsignar}
              onChange={(e) => setFiltros((f) => ({ ...f, sinAsignar: e.target.checked, page: 1 }))}
            />
            Solo sin asignar
          </label>
        </div>
        <TablaPaginada
          etiqueta={`Postulantes de ${programaActual?.nombre ?? "el programa"}`}
          columnas={columnas}
          datos={postulaciones.data}
          cargando={postulaciones.isFetching || programas.isLoading}
          error={postulaciones.error ?? programas.error}
          reintentar={() => void postulaciones.refetch()}
          claveFila={(p) => p.id}
          alCambiarPagina={(page) => setFiltros((f) => ({ ...f, page }))}
          alCambiarTamano={(size) => setFiltros((f) => ({ ...f, size, page: 1 }))}
          vacio={filtros.sinAsignar ? "No hay postulantes pendientes de asignar." : "Todavía nadie postuló a este programa."}
          acciones={(p) => {
            const ins = insDe(p);
            const nombre = p.postulante ? nombreCompleto(p.postulante) : "postulante";
            if (ins)
              return ins.estado === "ACTIVA" ? (
                <Boton variante="secundario" tam="chico" onClick={() => setModal({ tipo: "tutor", postulacion: p })} aria-label={`Cambiar tutor de ${nombre}`}>
                  <UserCheck aria-hidden className="size-3.5" />
                  <span className="hidden laptop:inline">Cambiar tutor</span>
                </Boton>
              ) : null;
            return (
              <>
                <Boton variante="secundario" tam="chico" onClick={() => setModal({ tipo: "asignar", postulacion: p })} aria-label={`Asignar curso y tutor a ${nombre}`}>
                  <BookOpen aria-hidden className="size-3.5" />
                  <span className="hidden laptop:inline">{p.asignacion ? "Cambiar asignación" : "Asignar"}</span>
                </Boton>
                {p.asignacion && (
                  <>
                    <Boton variante="secundario" tam="chico" onClick={() => setModal({ tipo: "inscribir", postulacion: p })} aria-label={`Inscribir a ${nombre} en su nombre`}>
                      <UserPlus aria-hidden className="size-3.5" />
                      <span className="hidden laptop:inline">Inscribir</span>
                    </Boton>
                    <Boton variante="secundario" tam="chico" onClick={() => setModal({ tipo: "quitar", postulacion: p })} aria-label={`Quitar asignación de ${nombre}`}>
                      <UserMinus aria-hidden className="size-3.5" />
                      <span className="hidden laptop:inline">Quitar</span>
                    </Boton>
                  </>
                )}
              </>
            );
          }}
        />
        {inscripciones.data && inscripciones.data.total > MAX && (
          <p className="mt-3 text-xs text-tinta/70">Hay más de {MAX} inscripciones: algunos tutores pueden mostrarse según la asignación inicial.</p>
        )}
      </Tarjeta>

      <Dialogo abierto={modal?.tipo === "asignar"} alCerrar={cerrar} titulo="Asignar curso y tutor">
        {modal?.tipo === "asignar" && (
          <Formulario<ValoresAsignar>
            esquema={esquemaAsignar}
            valoresIniciales={{ cursoId: modal.postulacion.asignacion?.cursoId ?? "", tutorId: modal.postulacion.asignacion?.tutorId ?? "" }}
            alEnviar={(v) => asignar.mutateAsync({ ...v, id: modal.postulacion.id }).catch(() => {})}
            alCancelar={cerrar}
            textoEnviar="Asignar"
          >
            <div className="grid gap-4">
              <CampoSelect<ValoresAsignar>
                nombre="cursoId"
                etiqueta="Curso"
                requerido
                opciones={opcionesCurso}
                ayuda={opcionesCurso.length ? "Solo cursos publicados de este programa." : "No hay cursos publicados en este programa."}
              />
              <CampoSelect<ValoresAsignar> nombre="tutorId" etiqueta="Tutor" requerido opciones={opcionesTutor} />
            </div>
          </Formulario>
        )}
      </Dialogo>

      <Dialogo abierto={modal?.tipo === "tutor"} alCerrar={cerrar} titulo="Cambiar tutor">
        {modal?.tipo === "tutor" && (
          <Formulario<ValoresTutor>
            esquema={esquemaTutor}
            valoresIniciales={{ tutorId: "", motivo: "" }}
            alEnviar={(v) => cambiarTutor.mutateAsync({ ...v, inscripcionId: modal.postulacion.asignacion!.inscripcionId! }).catch(() => {})}
            alCancelar={cerrar}
          >
            <div className="grid gap-4">
              <CampoSelect<ValoresTutor>
                nombre="tutorId"
                etiqueta="Nuevo tutor"
                requerido
                opciones={opcionesTutor.filter((o) => o.valor !== tutorDe(modal.postulacion))}
              />
              <CampoArea<ValoresTutor> nombre="motivo" etiqueta="Motivo" requerido filas={3} ayuda="Queda en la bitácora. El tutor anterior pierde el acceso." />
            </div>
          </Formulario>
        )}
      </Dialogo>

      <Dialogo abierto={modal?.tipo === "inscribir"} alCerrar={cerrar} titulo="Inscribir en su nombre">
        {modal?.tipo === "inscribir" && (
          <Formulario<ValoresInscribir>
            esquema={esquemaInscribir}
            valoresIniciales={{ motivo: "" }}
            alEnviar={(v) => inscribir.mutateAsync({ asignacionId: modal.postulacion.asignacion!.id, motivo: v.motivo }).catch(() => {})}
            alCancelar={cerrar}
            textoEnviar="Inscribir"
          >
            <p className="text-sm">
              Úsalo solo en casos especiales; lo normal es que el postulante se inscriba. El motivo queda registrado en la bitácora de auditoría.
            </p>
            <CampoArea<ValoresInscribir> nombre="motivo" etiqueta="Motivo" requerido filas={3} />
          </Formulario>
        )}
      </Dialogo>

      <ConfirmarAccion
        abierto={modal?.tipo === "quitar"}
        titulo="Quitar asignación"
        mensaje="El postulante ya no verá el curso para inscribirse. Puedes asignarle otro después."
        textoConfirmar="Quitar"
        ocupado={quitar.isPending}
        alConfirmar={() => modal?.tipo === "quitar" && quitar.mutate(modal.postulacion)}
        alCerrar={cerrar}
      />
    </>
  );
}
