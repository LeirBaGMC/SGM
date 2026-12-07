import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Archive, ListChecks, Pencil, Plus } from "lucide-react";
import { z } from "zod";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import type { Pagina } from "@/shared/api/cliente";
import { aCampoFecha, deCampoFecha, formatearFecha } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { ConfirmarAccion, Dialogo } from "@/shared/ui/Dialogo";
import { CampoArea, CampoTexto, Formulario } from "@/shared/ui/Formulario";
import { Migas } from "@/shared/ui/Migas";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { TablaPaginada, type Columna } from "@/shared/ui/TablaPaginada";
import { CLAVES, useConvocatoria, usePrograma } from "./consultas";
import { claseEnlaceBoton } from "./MisProgramas";
import type { Curso, EstadoCurso } from "../tipos";

export const ESTADO_CURSO: Record<EstadoCurso, { texto: string; clase: string }> = {
  BORRADOR: { texto: "Borrador", clase: "text-tinta/70" },
  PUBLICADO: { texto: "Publicado", clase: "text-riesgo-bajo" },
  ARCHIVADO: { texto: "Archivado", clase: "text-tinta/60" },
};

const esquemaCurso = z
  .object({
    nombre: z.string().trim().min(3, "Mínimo 3 caracteres.").max(150, "Máximo 150 caracteres."),
    descripcion: z.string().trim().max(2000, "Máximo 2000 caracteres."),
    fechaInicio: z.string().min(1, "Elige la fecha de inicio."),
    fechaLimite: z.string().min(1, "Elige la fecha límite."),
  })
  .refine((v) => !v.fechaInicio || !v.fechaLimite || v.fechaLimite >= v.fechaInicio, {
    message: "La fecha límite no puede ser antes del inicio.",
    path: ["fechaLimite"],
  });
type ValoresCurso = z.infer<typeof esquemaCurso>;

const columnas: Columna<Curso>[] = [
  { clave: "nombre", titulo: "Curso", celda: (c) => c.nombre },
  {
    clave: "fechas",
    titulo: "Inicio y fecha límite",
    celda: (c) => `${formatearFecha(c.fechaInicio)} – ${formatearFecha(c.fechaLimite)}`,
  },
  {
    clave: "ponderaciones",
    titulo: "Ponderaciones",
    prioridad: "secundaria",
    celda: (c) => <span className={c.sumaPonderaciones === 100 ? "text-riesgo-bajo" : "text-riesgo-alto"}>{c.sumaPonderaciones} / 100</span>,
  },
  { clave: "estado", titulo: "Estado", celda: (c) => <span className={ESTADO_CURSO[c.estado].clase}>{ESTADO_CURSO[c.estado].texto}</span> },
];

type Modal = { tipo: "crear" } | { tipo: "editar" | "archivar"; curso: Curso } | null;

/** Cursos de una convocatoria (coordinador, RF-04 y RF-07). Se publican desde sus actividades. */
export function Cursos() {
  const { convocatoriaId = "" } = useParams();
  const api = useApi();
  const convocatoria = useConvocatoria(convocatoriaId);
  const programa = usePrograma(convocatoria.data?.programaId ?? "");
  const [filtros, setFiltros] = useState({ page: 1, size: 20, estado: "" });
  const [modal, setModal] = useState<Modal>(null);
  const cerrar = () => setModal(null);

  const consulta = useQuery({
    queryKey: [...CLAVES.cursos, convocatoriaId, filtros],
    queryFn: ({ signal }) => api.get<Pagina<Curso>>("academic", `/convocatorias/${convocatoriaId}/cursos`, { query: filtros, signal }),
    placeholderData: keepPreviousData,
  });

  const editando = modal?.tipo === "editar" ? modal.curso : undefined;
  const bloqueada = convocatoria.data?.bloqueada ?? false;
  const guardar = useMutacion(
    (v: ValoresCurso) => {
      const body = {
        nombre: v.nombre,
        descripcion: v.descripcion,
        fechaInicio: deCampoFecha(v.fechaInicio, "inicio"),
        // Con inscritos la fecha límite se cambia con prórrogas por postulante (409 CONVOCATORIA_BLOQUEADA).
        ...(editando && bloqueada ? {} : { fechaLimite: deCampoFecha(v.fechaLimite, "fin") }),
      };
      return editando
        ? api.patch<Curso>("academic", `/cursos/${editando.id}`, body)
        : api.post<Curso>("academic", `/convocatorias/${convocatoriaId}/cursos`, body);
    },
    { exito: (c) => `Curso "${c.nombre}" guardado.`, invalidar: [CLAVES.cursos], alTerminar: cerrar },
  );
  const archivar = useMutacion((c: Curso) => api.patch<Curso>("academic", `/cursos/${c.id}`, { estado: "ARCHIVADO" }), {
    exito: (c) => `Curso "${c.nombre}" archivado.`,
    invalidar: [CLAVES.cursos],
    alTerminar: cerrar,
  });

  const conv = convocatoria.data;
  const nombrePrograma = programa.data?.nombre ?? "Programa";

  return (
    <>
      <Migas
        items={[
          { texto: "Mis programas", a: "/coordinador/programas" },
          { texto: nombrePrograma, a: conv ? `/coordinador/programas/${conv.programaId}/convocatorias` : undefined },
          { texto: conv?.nombre ?? "Convocatoria" },
        ]}
      />
      <EncabezadoPagina
        titulo={`Cursos de ${conv?.nombre ?? "la convocatoria"}`}
        acciones={
          <Boton onClick={() => setModal({ tipo: "crear" })}>
            <Plus aria-hidden className="size-4" />
            Nuevo curso
          </Boton>
        }
      />
      {bloqueada && (
        <p role="status" className="mb-4 rounded-lg border border-riesgo-medio/50 bg-white p-3 text-sm">
          Esta convocatoria ya tiene inscritos: no se pueden cambiar fechas límite, actividades ni ponderaciones.
        </p>
      )}
      <Tarjeta>
        <label className="mb-4 flex items-center gap-2 text-sm sm:justify-end">
          Estado
          <select
            className="rounded-lg border border-tinta/30 bg-white px-3 py-2"
            value={filtros.estado}
            onChange={(e) => setFiltros((f) => ({ ...f, estado: e.target.value, page: 1 }))}
          >
            <option value="">Todos</option>
            {Object.entries(ESTADO_CURSO).map(([valor, { texto }]) => (
              <option key={valor} value={valor}>
                {texto}
              </option>
            ))}
          </select>
        </label>
        <TablaPaginada
          etiqueta="Cursos"
          columnas={columnas}
          datos={consulta.data}
          cargando={consulta.isFetching}
          error={consulta.error}
          reintentar={() => void consulta.refetch()}
          claveFila={(c) => c.id}
          alCambiarPagina={(page) => setFiltros((f) => ({ ...f, page }))}
          alCambiarTamano={(size) => setFiltros((f) => ({ ...f, size, page: 1 }))}
          vacio="Esta convocatoria todavía no tiene cursos. Crea el primero con «Nuevo curso»."
          acciones={(c) => (
            <>
              <Link to={`/coordinador/cursos/${c.id}/actividades`} className={claseEnlaceBoton} aria-label={`Actividades de ${c.nombre}`}>
                <ListChecks aria-hidden className="size-3.5" />
                <span className="hidden laptop:inline">Actividades</span>
              </Link>
              {c.estado !== "ARCHIVADO" && (
                <>
                  <Boton variante="secundario" tam="chico" onClick={() => setModal({ tipo: "editar", curso: c })} aria-label={`Editar ${c.nombre}`}>
                    <Pencil aria-hidden className="size-3.5" />
                    <span className="hidden laptop:inline">Editar</span>
                  </Boton>
                  <Boton variante="secundario" tam="chico" onClick={() => setModal({ tipo: "archivar", curso: c })} aria-label={`Archivar ${c.nombre}`}>
                    <Archive aria-hidden className="size-3.5" />
                    <span className="hidden laptop:inline">Archivar</span>
                  </Boton>
                </>
              )}
            </>
          )}
        />
      </Tarjeta>

      <Dialogo abierto={modal?.tipo === "crear" || modal?.tipo === "editar"} alCerrar={cerrar} titulo={editando ? "Editar curso" : "Nuevo curso"}>
        {(modal?.tipo === "crear" || modal?.tipo === "editar") && (
          <Formulario
            esquema={esquemaCurso}
            valoresIniciales={
              editando
                ? {
                    nombre: editando.nombre,
                    descripcion: editando.descripcion ?? "",
                    fechaInicio: aCampoFecha(editando.fechaInicio),
                    fechaLimite: aCampoFecha(editando.fechaLimite),
                  }
                : { nombre: "", descripcion: "", fechaInicio: aCampoFecha(conv?.fechaInicio), fechaLimite: "" }
            }
            alEnviar={(v) => guardar.mutateAsync(v).catch(() => {})}
            alCancelar={cerrar}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <CampoTexto<ValoresCurso> nombre="nombre" etiqueta="Nombre" requerido />
              </div>
              <div className="sm:col-span-2">
                <CampoArea<ValoresCurso> nombre="descripcion" etiqueta="Descripción" filas={3} />
              </div>
              <CampoTexto<ValoresCurso> nombre="fechaInicio" etiqueta="Fecha de inicio" tipo="date" requerido />
              <CampoTexto<ValoresCurso>
                nombre="fechaLimite"
                etiqueta="Fecha límite"
                tipo="date"
                requerido
                soloLectura={!!editando && bloqueada}
                ayuda={editando && bloqueada ? "Con inscritos se usa prórroga por postulante." : "Último día para entregar todas las actividades."}
              />
            </div>
          </Formulario>
        )}
      </Dialogo>

      <ConfirmarAccion
        abierto={modal?.tipo === "archivar"}
        titulo="Archivar curso"
        mensaje={modal?.tipo === "archivar" && `«${modal.curso.nombre}» dejará de ofrecerse a nuevos postulantes. Los datos se conservan.`}
        textoConfirmar="Archivar"
        ocupado={archivar.isPending}
        alConfirmar={() => modal?.tipo === "archivar" && archivar.mutate(modal.curso)}
        alCerrar={cerrar}
      />
    </>
  );
}
