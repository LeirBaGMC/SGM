import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Send, Trash2 } from "lucide-react";
import { z } from "zod";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import { aCampoFecha, deCampoFecha, formatearFecha } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { cn } from "@/shared/ui/cn";
import { ConfirmarAccion, Dialogo } from "@/shared/ui/Dialogo";
import { ErrorEstado, Esqueleto, Vacio } from "@/shared/ui/Estados";
import { CampoArea, CampoSelect, CampoTexto, Formulario } from "@/shared/ui/Formulario";
import { Migas } from "@/shared/ui/Migas";
import { Tabla, type Columna } from "@/shared/ui/Tabla";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { CLAVES, useConvocatoria, useCurso, usePrograma } from "./consultas";
import { ESTADO_CURSO } from "./Cursos";
import { esPonderacionValida, estadoSuma, sumar } from "./ponderaciones";
import type { Actividad, ListaActividades, TipoActividad } from "../tipos";

const TIPOS: Record<TipoActividad, string> = { CERTIFICADO: "Certificado", PROYECTO: "Proyecto" };

const esquemaActividad = (fechaLimiteCurso: string) =>
  z
    .object({
      tipo: z.enum(["CERTIFICADO", "PROYECTO"], { errorMap: () => ({ message: "Elige el tipo." }) }),
      nombre: z.string().trim().min(3, "Mínimo 3 caracteres.").max(150, "Máximo 150 caracteres."),
      descripcion: z.string().trim().max(2000, "Máximo 2000 caracteres."),
      obligatoria: z.enum(["si", "no"]),
      ponderacion: z.coerce
        .number({ invalid_type_error: "Escribe un número." })
        .gt(0, "Debe ser mayor que 0.")
        .max(100, "Máximo 100."),
      fechaLimite: z.string().min(1, "Elige la fecha límite."),
      orden: z.coerce.number({ invalid_type_error: "Escribe un número." }).int("Debe ser entero.").min(1, "Mínimo 1."),
    })
    .refine((v) => !fechaLimiteCurso || !v.fechaLimite || v.fechaLimite <= fechaLimiteCurso, {
      message: "No puede pasar la fecha límite del curso.",
      path: ["fechaLimite"],
    });
type ValoresActividad = z.infer<ReturnType<typeof esquemaActividad>>;

type Modal = { tipo: "crear" } | { tipo: "editar" | "eliminar"; actividad: Actividad } | { tipo: "publicar" } | null;

/** Actividades y ponderaciones de un curso (coordinador, RF-05 a RF-07). */
export function Actividades() {
  const { cursoId = "" } = useParams();
  const api = useApi();
  const curso = useCurso(cursoId);
  const convocatoria = useConvocatoria(curso.data?.convocatoriaId);
  const programa = usePrograma(convocatoria.data?.programaId ?? "");
  const [modal, setModal] = useState<Modal>(null);
  const cerrar = () => setModal(null);
  // Ponderaciones editadas en la tabla y aún no guardadas (texto tal como se escribió).
  const [borrador, setBorrador] = useState<Record<string, string>>({});

  const lista = useQuery({
    queryKey: [...CLAVES.actividades, cursoId],
    queryFn: ({ signal }) => api.get<ListaActividades>("academic", `/cursos/${cursoId}/actividades`, { signal }),
  });
  const actividades = useMemo(() => [...(lista.data?.items ?? [])].sort((a, b) => a.orden - b.orden), [lista.data]);

  const valor = (a: Actividad) => (a.id in borrador ? Number(borrador[a.id]) : a.ponderacion);
  const hayCambios = actividades.some((a) => a.id in borrador && Number(borrador[a.id]) !== a.ponderacion);
  const todasValidas = actividades.every((a) => esPonderacionValida(valor(a)));
  const suma = sumar(actividades.map(valor));
  const estado = estadoSuma(suma);

  const c = curso.data;
  const conv = convocatoria.data;
  const bloqueada = conv?.bloqueada ?? false;
  const soloLectura = bloqueada || c?.estado === "ARCHIVADO";
  const invalidar = [CLAVES.actividades, CLAVES.cursos];

  const guardarActividad = useMutacion(
    (v: ValoresActividad) => {
      const body = {
        tipo: v.tipo,
        nombre: v.nombre,
        descripcion: v.descripcion,
        obligatoria: v.obligatoria === "si",
        ponderacion: v.ponderacion,
        fechaLimite: deCampoFecha(v.fechaLimite, "fin"),
        orden: v.orden,
      };
      return modal?.tipo === "editar"
        ? api.patch<Actividad>("academic", `/actividades/${modal.actividad.id}`, body)
        : api.post<Actividad>("academic", `/cursos/${cursoId}/actividades`, body);
    },
    { exito: (a) => `Actividad "${a.nombre}" guardada.`, invalidar, alTerminar: cerrar },
  );
  const eliminar = useMutacion((a: Actividad) => api.delete("academic", `/actividades/${a.id}`), {
    exito: "Actividad eliminada.",
    invalidar,
    alTerminar: cerrar,
  });
  const guardarPonderaciones = useMutacion(
    () =>
      api.put<ListaActividades>("academic", `/cursos/${cursoId}/ponderaciones`, {
        items: actividades.map((a) => ({ actividadId: a.id, ponderacion: valor(a) })),
      }),
    { exito: "Ponderaciones guardadas.", invalidar, alTerminar: () => setBorrador({}) },
  );
  const publicar = useMutacion(() => api.patch("academic", `/cursos/${cursoId}`, { estado: "PUBLICADO" }), {
    exito: "Curso publicado.",
    invalidar,
    alTerminar: cerrar,
  });

  const columnas: Columna<Actividad>[] = [
    { clave: "orden", titulo: "N.º", prioridad: "secundaria", celda: (a) => a.orden },
    {
      clave: "nombre",
      titulo: "Actividad",
      celda: (a) => (
        <span>
          <span className="block font-medium">{a.nombre}</span>
          {a.descripcion && <span className="block max-w-sm truncate text-xs text-tinta/70">{a.descripcion}</span>}
        </span>
      ),
    },
    { clave: "tipo", titulo: "Tipo", prioridad: "secundaria", celda: (a) => TIPOS[a.tipo] },
    { clave: "obligatoria", titulo: "Obligatoria", prioridad: "secundaria", celda: (a) => (a.obligatoria ? "Sí" : "No") },
    { clave: "fecha", titulo: "Fecha límite", celda: (a) => formatearFecha(a.fechaLimite) },
    {
      clave: "ponderacion",
      titulo: "Ponderación (%)",
      celda: (a) => (
        <input
          type="number"
          min={0}
          max={100}
          step="any"
          aria-label={`Ponderación de ${a.nombre}`}
          disabled={soloLectura}
          className={cn(
            "w-24 rounded-lg border bg-white px-2 py-1 text-sm disabled:bg-tinta/5",
            esPonderacionValida(valor(a)) ? "border-tinta/30" : "border-riesgo-alto",
          )}
          value={borrador[a.id] ?? String(a.ponderacion)}
          onChange={(e) => setBorrador((b) => ({ ...b, [a.id]: e.target.value }))}
        />
      ),
    },
  ];

  const puedePublicar = c?.estado === "BORRADOR" && !hayCambios && actividades.length > 0 && lista.data?.sumaPonderaciones === 100;
  const motivoNoPublicar = hayCambios
    ? "Guarda las ponderaciones antes de publicar."
    : !actividades.length
      ? "Agrega al menos una actividad."
      : lista.data?.sumaPonderaciones !== 100
        ? "Las ponderaciones deben sumar 100."
        : undefined;

  return (
    <>
      <Migas
        items={[
          { texto: "Mis programas", a: "/coordinador/programas" },
          { texto: programa.data?.nombre ?? "Programa", a: conv ? `/coordinador/programas/${conv.programaId}/convocatorias` : undefined },
          { texto: conv?.nombre ?? "Convocatoria", a: conv ? `/coordinador/convocatorias/${conv.id}/cursos` : undefined },
          { texto: c?.nombre ?? "Curso" },
        ]}
      />
      <EncabezadoPagina
        titulo={c ? `Actividades de ${c.nombre}` : "Actividades"}
        acciones={
          !soloLectura && (
            <Boton onClick={() => setModal({ tipo: "crear" })}>
              <Plus aria-hidden className="size-4" />
              Nueva actividad
            </Boton>
          )
        }
      />
      {c && (
        <p className="mb-4 text-sm text-tinta/80">
          Estado del curso: <span className={ESTADO_CURSO[c.estado].clase}>{ESTADO_CURSO[c.estado].texto}</span> · Fecha límite{" "}
          {formatearFecha(c.fechaLimite)}
        </p>
      )}
      {bloqueada && (
        <p role="status" className="mb-4 rounded-lg border border-riesgo-medio/50 bg-white p-3 text-sm">
          La convocatoria ya tiene inscritos: las actividades y ponderaciones quedaron fijas.
        </p>
      )}

      <Tarjeta className="pb-0 sm:pb-0">
        {lista.isLoading ? (
          <Esqueleto />
        ) : lista.isError ? (
          <ErrorEstado mensaje={lista.error.message} reintentar={() => void lista.refetch()} />
        ) : actividades.length === 0 ? (
          <Vacio mensaje="Este curso todavía no tiene actividades. Agrega la primera con «Nueva actividad»." />
        ) : (
          <Tabla
            etiqueta="Actividades"
            columnas={columnas}
            items={actividades}
            claveFila={(a) => a.id}
            acciones={
              soloLectura
                ? undefined
                : (a) => (
                    <>
                      <Boton variante="secundario" tam="chico" onClick={() => setModal({ tipo: "editar", actividad: a })} aria-label={`Editar ${a.nombre}`}>
                        <Pencil aria-hidden className="size-3.5" />
                        <span className="hidden laptop:inline">Editar</span>
                      </Boton>
                      <Boton variante="secundario" tam="chico" onClick={() => setModal({ tipo: "eliminar", actividad: a })} aria-label={`Eliminar ${a.nombre}`}>
                        <Trash2 aria-hidden className="size-3.5" />
                        <span className="hidden laptop:inline">Eliminar</span>
                      </Boton>
                    </>
                  )
            }
          />
        )}

        {/* Validador de ponderaciones: fijo abajo mientras se recorre la lista (mapa-pantallas §4). */}
        <div className="sticky bottom-0 -mx-4 mt-4 flex flex-col gap-3 rounded-b-tarjeta border-t border-tinta/10 bg-white p-4 sm:-mx-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex-1">
            <p aria-live="polite" className={cn("text-sm font-medium", estado.completo ? "text-riesgo-bajo" : "text-riesgo-alto")}>
              {estado.texto}
            </p>
            <div
              className="mt-2 h-2 overflow-hidden rounded-full bg-tinta/10"
              role="progressbar"
              aria-label="Suma de ponderaciones"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(suma, 100)}
            >
              <div className={cn("h-full", estado.completo ? "bg-riesgo-bajo" : "bg-riesgo-alto")} style={{ width: `${Math.min(suma, 100)}%` }} />
            </div>
          </div>
          {!soloLectura && (
            <div className="flex flex-wrap gap-2">
              {hayCambios && (
                <Boton variante="fantasma" onClick={() => setBorrador({})} disabled={guardarPonderaciones.isPending}>
                  Descartar
                </Boton>
              )}
              <Boton
                variante="secundario"
                onClick={() => guardarPonderaciones.mutate()}
                disabled={!hayCambios || !todasValidas || !estado.completo || guardarPonderaciones.isPending}
              >
                {guardarPonderaciones.isPending ? "Guardando…" : "Guardar ponderaciones"}
              </Boton>
              {c?.estado === "BORRADOR" && (
                <Boton onClick={() => setModal({ tipo: "publicar" })} disabled={!puedePublicar} title={motivoNoPublicar}>
                  <Send aria-hidden className="size-4" />
                  Publicar curso
                </Boton>
              )}
            </div>
          )}
        </div>
      </Tarjeta>

      <Dialogo
        abierto={modal?.tipo === "crear" || modal?.tipo === "editar"}
        alCerrar={cerrar}
        titulo={modal?.tipo === "editar" ? "Editar actividad" : "Nueva actividad"}
        ancho="amplio"
      >
        {(modal?.tipo === "crear" || modal?.tipo === "editar") && (
          <Formulario<ValoresActividad>
            esquema={esquemaActividad(aCampoFecha(c?.fechaLimite))}
            valoresIniciales={
              modal.tipo === "editar"
                ? {
                    tipo: modal.actividad.tipo,
                    nombre: modal.actividad.nombre,
                    descripcion: modal.actividad.descripcion ?? "",
                    obligatoria: modal.actividad.obligatoria ? "si" : "no",
                    ponderacion: modal.actividad.ponderacion,
                    fechaLimite: aCampoFecha(modal.actividad.fechaLimite),
                    orden: modal.actividad.orden,
                  }
                : {
                    nombre: "",
                    descripcion: "",
                    obligatoria: "si",
                    ponderacion: Math.max(0, sumar([100, -suma])) || undefined,
                    fechaLimite: aCampoFecha(c?.fechaLimite),
                    orden: (actividades.at(-1)?.orden ?? 0) + 1,
                  }
            }
            alEnviar={(v) => guardarActividad.mutateAsync(v).catch(() => {})}
            alCancelar={cerrar}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <CampoTexto<ValoresActividad> nombre="nombre" etiqueta="Nombre" requerido />
              </div>
              <div className="sm:col-span-2">
                <CampoArea<ValoresActividad> nombre="descripcion" etiqueta="Descripción" filas={3} />
              </div>
              <CampoSelect<ValoresActividad>
                nombre="tipo"
                etiqueta="Tipo"
                requerido
                opciones={Object.entries(TIPOS).map(([valor, texto]) => ({ valor, texto }))}
              />
              <CampoSelect<ValoresActividad>
                nombre="obligatoria"
                etiqueta="¿Es obligatoria?"
                requerido
                opciones={[
                  { valor: "si", texto: "Sí" },
                  { valor: "no", texto: "No" },
                ]}
              />
              <CampoTexto<ValoresActividad> nombre="ponderacion" etiqueta="Ponderación (%)" tipo="number" min={0} max={100} paso="any" requerido />
              <CampoTexto<ValoresActividad>
                nombre="fechaLimite"
                etiqueta="Fecha límite"
                tipo="date"
                requerido
                ayuda={c ? `Hasta el ${formatearFecha(c.fechaLimite)} (fecha límite del curso).` : undefined}
              />
              <CampoTexto<ValoresActividad> nombre="orden" etiqueta="Orden" tipo="number" min={1} requerido />
            </div>
          </Formulario>
        )}
      </Dialogo>

      <ConfirmarAccion
        abierto={modal?.tipo === "eliminar"}
        titulo="Eliminar actividad"
        mensaje={modal?.tipo === "eliminar" && `Se eliminará «${modal.actividad.nombre}». Después ajusta las ponderaciones para que sumen 100.`}
        textoConfirmar="Eliminar"
        ocupado={eliminar.isPending}
        alConfirmar={() => modal?.tipo === "eliminar" && eliminar.mutate(modal.actividad)}
        alCerrar={cerrar}
      />
      <ConfirmarAccion
        abierto={modal?.tipo === "publicar"}
        titulo="Publicar curso"
        mensaje="El curso quedará disponible para asignar a postulantes. Cuando alguien se inscriba, las actividades y ponderaciones ya no se podrán cambiar."
        textoConfirmar="Publicar"
        ocupado={publicar.isPending}
        alConfirmar={() => publicar.mutate()}
        alCerrar={cerrar}
      />
    </>
  );
}
