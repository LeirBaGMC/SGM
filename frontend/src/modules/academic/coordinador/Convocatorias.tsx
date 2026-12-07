import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BookOpen, Lock, Pencil, Plus, Send } from "lucide-react";
import { z } from "zod";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import type { Pagina } from "@/shared/api/cliente";
import { aCampoFecha, deCampoFecha, formatearFecha } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { ConfirmarAccion, Dialogo } from "@/shared/ui/Dialogo";
import { CampoTexto, Formulario } from "@/shared/ui/Formulario";
import { Migas } from "@/shared/ui/Migas";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { TablaPaginada, type Columna } from "@/shared/ui/TablaPaginada";
import { CLAVES, usePrograma } from "./consultas";
import { claseEnlaceBoton } from "./MisProgramas";
import type { Convocatoria, EstadoConvocatoria } from "../tipos";

const ESTADO: Record<EstadoConvocatoria, { texto: string; clase: string }> = {
  BORRADOR: { texto: "Borrador", clase: "text-tinta/70" },
  PUBLICADA: { texto: "Publicada", clase: "text-riesgo-bajo" },
  CERRADA: { texto: "Cerrada", clase: "text-tinta/60" },
};

export const esquemaConvocatoria = z
  .object({
    nombre: z.string().trim().min(3, "Mínimo 3 caracteres.").max(150, "Máximo 150 caracteres."),
    fechaInicio: z.string().min(1, "Elige la fecha de inicio."),
    fechaCierre: z.string().min(1, "Elige la fecha de cierre."),
    cupos: z.coerce.number({ invalid_type_error: "Escribe un número." }).int("Debe ser un número entero.").min(1, "Mínimo 1 cupo."),
    avanceMinimo: z.coerce
      .number({ invalid_type_error: "Escribe un número." })
      .min(0, "Entre 0 y 100.")
      .max(100, "Entre 0 y 100."),
  })
  .refine((v) => !v.fechaInicio || !v.fechaCierre || v.fechaCierre > v.fechaInicio, {
    message: "El cierre debe ser después del inicio.",
    path: ["fechaCierre"],
  });
type ValoresConvocatoria = z.infer<typeof esquemaConvocatoria>;

const columnas: Columna<Convocatoria>[] = [
  { clave: "nombre", titulo: "Convocatoria", celda: (c) => c.nombre },
  {
    clave: "fechas",
    titulo: "Inicio y cierre",
    celda: (c) => `${formatearFecha(c.fechaInicio)} – ${formatearFecha(c.fechaCierre)}`,
  },
  { clave: "cupos", titulo: "Inscritos / cupos", prioridad: "secundaria", celda: (c) => `${c.inscritos ?? 0} / ${c.cupos}` },
  { clave: "avance", titulo: "Avance mínimo", prioridad: "secundaria", celda: (c) => `${c.avanceMinimo} %` },
  {
    clave: "estado",
    titulo: "Estado",
    celda: (c) => (
      <span className="inline-flex items-center gap-1">
        <span className={ESTADO[c.estado].clase}>{ESTADO[c.estado].texto}</span>
        {c.bloqueada && <Lock aria-label="Bloqueada: ya tiene inscritos" className="size-3.5 text-tinta/60" />}
      </span>
    ),
  },
];

type Modal = { tipo: "crear" } | { tipo: "editar" | "publicar"; convocatoria: Convocatoria } | null;

/** Convocatorias de un programa (coordinador, RF-02 y RF-03). */
export function Convocatorias() {
  const { programaId = "" } = useParams();
  const api = useApi();
  const programa = usePrograma(programaId);
  const [filtros, setFiltros] = useState({ page: 1, size: 20, estado: "" });
  const [modal, setModal] = useState<Modal>(null);
  const cerrar = () => setModal(null);

  const consulta = useQuery({
    queryKey: [...CLAVES.convocatorias, programaId, filtros],
    queryFn: ({ signal }) =>
      api.get<Pagina<Convocatoria>>("academic", `/programas/${programaId}/convocatorias`, { query: filtros, signal }),
    placeholderData: keepPreviousData,
  });

  const editando = modal?.tipo === "editar" ? modal.convocatoria : undefined;
  const guardar = useMutacion(
    (v: ValoresConvocatoria) => {
      const body = {
        nombre: v.nombre,
        fechaInicio: deCampoFecha(v.fechaInicio, "inicio"),
        fechaCierre: deCampoFecha(v.fechaCierre, "fin"),
        cupos: v.cupos,
        // Con inscritos el requisito de aprobación no se puede cambiar (409 CONVOCATORIA_BLOQUEADA).
        ...(editando?.bloqueada ? {} : { avanceMinimo: v.avanceMinimo }),
      };
      return editando
        ? api.patch<Convocatoria>("academic", `/convocatorias/${editando.id}`, body)
        : api.post<Convocatoria>("academic", `/programas/${programaId}/convocatorias`, body);
    },
    { exito: (c) => `Convocatoria "${c.nombre}" guardada.`, invalidar: [CLAVES.convocatorias], alTerminar: cerrar },
  );
  const publicar = useMutacion(
    (c: Convocatoria) => api.post<Convocatoria>("academic", `/convocatorias/${c.id}/publicacion`),
    { exito: (c) => `Convocatoria "${c.nombre}" publicada.`, invalidar: [CLAVES.convocatorias], alTerminar: cerrar },
  );

  const nombrePrograma = programa.data?.nombre ?? "Programa";

  return (
    <>
      <Migas items={[{ texto: "Mis programas", a: "/coordinador/programas" }, { texto: nombrePrograma }]} />
      <EncabezadoPagina
        titulo={`Convocatorias de ${nombrePrograma}`}
        acciones={
          <Boton onClick={() => setModal({ tipo: "crear" })}>
            <Plus aria-hidden className="size-4" />
            Nueva convocatoria
          </Boton>
        }
      />
      <Tarjeta>
        <label className="mb-4 flex items-center gap-2 text-sm sm:justify-end">
          Estado
          <select
            className="rounded-lg border border-tinta/30 bg-white px-3 py-2"
            value={filtros.estado}
            onChange={(e) => setFiltros((f) => ({ ...f, estado: e.target.value, page: 1 }))}
          >
            <option value="">Todos</option>
            {Object.entries(ESTADO).map(([valor, { texto }]) => (
              <option key={valor} value={valor}>
                {texto}
              </option>
            ))}
          </select>
        </label>
        <TablaPaginada
          etiqueta="Convocatorias"
          columnas={columnas}
          datos={consulta.data}
          cargando={consulta.isFetching}
          error={consulta.error}
          reintentar={() => void consulta.refetch()}
          claveFila={(c) => c.id}
          alCambiarPagina={(page) => setFiltros((f) => ({ ...f, page }))}
          alCambiarTamano={(size) => setFiltros((f) => ({ ...f, size, page: 1 }))}
          vacio="Este programa todavía no tiene convocatorias. Crea la primera con «Nueva convocatoria»."
          acciones={(c) => (
            <>
              <Link to={`/coordinador/convocatorias/${c.id}/cursos`} className={claseEnlaceBoton} aria-label={`Cursos de ${c.nombre}`}>
                <BookOpen aria-hidden className="size-3.5" />
                <span className="hidden laptop:inline">Cursos</span>
              </Link>
              <Boton variante="secundario" tam="chico" onClick={() => setModal({ tipo: "editar", convocatoria: c })} aria-label={`Editar ${c.nombre}`}>
                <Pencil aria-hidden className="size-3.5" />
                <span className="hidden laptop:inline">Editar</span>
              </Boton>
              {c.estado === "BORRADOR" && (
                <Boton variante="secundario" tam="chico" onClick={() => setModal({ tipo: "publicar", convocatoria: c })} aria-label={`Publicar ${c.nombre}`}>
                  <Send aria-hidden className="size-3.5" />
                  <span className="hidden laptop:inline">Publicar</span>
                </Boton>
              )}
            </>
          )}
        />
      </Tarjeta>

      <Dialogo
        abierto={modal?.tipo === "crear" || modal?.tipo === "editar"}
        alCerrar={cerrar}
        titulo={editando ? "Editar convocatoria" : "Nueva convocatoria"}
      >
        {(modal?.tipo === "crear" || modal?.tipo === "editar") && (
        <Formulario
          esquema={esquemaConvocatoria}
          valoresIniciales={
            editando
              ? {
                  nombre: editando.nombre,
                  fechaInicio: aCampoFecha(editando.fechaInicio),
                  fechaCierre: aCampoFecha(editando.fechaCierre),
                  cupos: editando.cupos,
                  avanceMinimo: editando.avanceMinimo,
                }
              : { nombre: "", fechaInicio: "", fechaCierre: "", cupos: 30, avanceMinimo: 70 }
          }
          alEnviar={(v) => guardar.mutateAsync(v).catch(() => {})}
          alCancelar={cerrar}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <CampoTexto<ValoresConvocatoria> nombre="nombre" etiqueta="Nombre" requerido />
            </div>
            <CampoTexto<ValoresConvocatoria> nombre="fechaInicio" etiqueta="Fecha de inicio" tipo="date" requerido />
            <CampoTexto<ValoresConvocatoria> nombre="fechaCierre" etiqueta="Fecha de cierre" tipo="date" requerido />
            <CampoTexto<ValoresConvocatoria> nombre="cupos" etiqueta="Cupos" tipo="number" min={1} requerido />
            <CampoTexto<ValoresConvocatoria>
              nombre="avanceMinimo"
              etiqueta="Avance mínimo para aprobar (%)"
              tipo="number"
              min={0}
              max={100}
              paso="any"
              requerido
              soloLectura={editando?.bloqueada}
              ayuda={editando?.bloqueada ? "No se puede cambiar: la convocatoria ya tiene inscritos." : "Por defecto 70 %."}
            />
          </div>
        </Formulario>
        )}
      </Dialogo>

      <ConfirmarAccion
        abierto={modal?.tipo === "publicar"}
        titulo="Publicar convocatoria"
        mensaje={
          modal?.tipo === "publicar" && (
            <>
              <p>«{modal.convocatoria.nombre}» quedará visible para los postulantes entre el {formatearFecha(modal.convocatoria.fechaInicio)} y el {formatearFecha(modal.convocatoria.fechaCierre)}.</p>
              <p className="mt-2 text-tinta/80">Necesita al menos un curso publicado.</p>
            </>
          )
        }
        textoConfirmar="Publicar"
        ocupado={publicar.isPending}
        alConfirmar={() => modal?.tipo === "publicar" && publicar.mutate(modal.convocatoria)}
        alCerrar={cerrar}
      />
    </>
  );
}
