import { TONO } from "@/shared/ui/tonos";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useFieldArray, useFormContext } from "react-hook-form";
import { z } from "zod";
import { MessageSquarePlus, Plus, Trash2 } from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import type { Pagina } from "@/shared/api/cliente";
import { ahoraCampoFechaHora, deCampoFecha, deCampoFechaHora, formatearFecha, formatearFechaHora } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { cn } from "@/shared/ui/cn";
import { Dialogo } from "@/shared/ui/Dialogo";
import { ErrorEstado, Esqueleto, Vacio } from "@/shared/ui/Estados";
import { CampoArea, CampoSelect, CampoTexto, Formulario, Seccion } from "@/shared/ui/Formulario";
import { Tarjeta } from "@/shared/ui/Tarjeta";
import { CLAVE_EVIDENCIAS, type Evidencia } from "@/modules/evidence/tipos";
import {
  casoCerrado,
  ESTADO_CASO,
  SIGUIENTES_ESTADOS,
  TIPO_CONTACTO,
  type Caso,
  type EstadoCaso,
  type Seguimiento,
  type TipoContacto,
} from "../tipos";

const claveCasos = (id: string) => ["followup", "casos", id] as const;
const claveSeguimientos = (id: string) => ["followup", "seguimientos", id] as const;

type Modal =
  | { tipo: "abrir" }
  | { tipo: "seguimiento"; caso: Caso }
  | { tipo: "estado"; caso: Caso }
  | { tipo: "respuesta"; seguimiento: Seguimiento };

/** Casos y seguimientos de una inscripción (RF-20 a RF-23). Un seguimiento siempre pertenece a un caso. */
export function Seguimientos({ inscripcionId }: { inscripcionId: string }) {
  const api = useApi();
  const [modal, setModal] = useState<Modal | null>(null);
  const cerrar = () => setModal(null);

  const casos = useQuery({
    queryKey: claveCasos(inscripcionId),
    queryFn: ({ signal }) => api.get<Pagina<Caso>>("followup", `/inscripciones/${inscripcionId}/casos`, { query: { size: 100 }, signal }),
  });
  const seguimientos = useQuery({
    queryKey: claveSeguimientos(inscripcionId),
    queryFn: ({ signal }) =>
      api.get<Pagina<Seguimiento>>("followup", `/inscripciones/${inscripcionId}/seguimientos`, { query: { size: 100 }, signal }),
  });

  if (casos.isLoading || seguimientos.isLoading) return <Esqueleto />;
  if (casos.isError || seguimientos.isError)
    return (
      <ErrorEstado
        mensaje={(casos.error ?? seguimientos.error)!.message}
        reintentar={() => {
          void casos.refetch();
          void seguimientos.refetch();
        }}
      />
    );

  const listaCasos = casos.data?.items ?? [];
  const listaSeguimientos = [...(seguimientos.data?.items ?? [])].sort((a, b) => b.fechaHora.localeCompare(a.fechaHora));

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Tarjeta>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Casos</h2>
          <Boton tam="chico" onClick={() => setModal({ tipo: "abrir" })}>
            <Plus aria-hidden className="size-3.5" />
            Abrir caso
          </Boton>
        </div>
        {listaCasos.length === 0 ? (
          <Vacio mensaje="Sin casos. Abre uno para registrar el primer seguimiento." />
        ) : (
          <ul className="space-y-3">
            {listaCasos.map((c) => (
              <li key={c.id} className="rounded-lg border border-tinta/15 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold">{c.numero}</span>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-medium",
                      casoCerrado(c.estado) ? "bg-tinta/10" : "bg-marca/15",
                    )}
                  >
                    {ESTADO_CASO[c.estado]}
                  </span>
                </div>
                <p className="mt-1">{c.motivo}</p>
                <p className="mt-1 text-xs text-tinta/70">
                  Abierto {formatearFecha(c.abiertoEn)} · {c.totalSeguimientos ?? 0} seguimiento
                  {(c.totalSeguimientos ?? 0) === 1 ? "" : "s"}
                  {c.cerradoEn && ` · cerrado ${formatearFecha(c.cerradoEn)}`}
                </p>
                {!casoCerrado(c.estado) && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Boton tam="chico" onClick={() => setModal({ tipo: "seguimiento", caso: c })}>
                      <MessageSquarePlus aria-hidden className="size-3.5" />
                      Registrar seguimiento
                    </Boton>
                    <Boton variante="secundario" tam="chico" onClick={() => setModal({ tipo: "estado", caso: c })}>
                      Cambiar estado
                    </Boton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      <Tarjeta>
        <h2 className="mb-3 text-base font-semibold">Historial de seguimientos</h2>
        {listaSeguimientos.length === 0 ? (
          <Vacio mensaje="Todavía no hay seguimientos." />
        ) : (
          <ol className="space-y-4">
            {listaSeguimientos.map((s) => (
              <li key={s.id} className="border-l-4 border-marca/40 pl-3 text-sm">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-tinta/70">
                  <span className="font-medium text-tinta">{formatearFechaHora(s.fechaHora)}</span>
                  <span>· {TIPO_CONTACTO[s.tipoContacto] ?? s.tipoContacto}</span>
                  <span className="font-mono">· {s.numeroSeguimiento ?? s.numeroCaso}</span>
                </div>
                <p className="mt-1 font-medium">{s.accionRealizada}</p>
                {s.resultado && <p className="mt-0.5">Resultado: {s.resultado}</p>}
                {s.observaciones && <p className="mt-0.5 text-tinta/80">Observaciones: {s.observaciones}</p>}
                {s.recomendaciones && <p className="mt-0.5 text-tinta/80">Recomendaciones: {s.recomendaciones}</p>}
                {!!s.compromisos?.length && (
                  <ul className="mt-1 list-disc pl-5">
                    {s.compromisos.map((c) => (
                      <li key={c.id}>
                        {c.descripcion}
                        {c.fechaLimite && <span className="text-tinta/70"> (hasta {formatearFecha(c.fechaLimite)})</span>}
                      </li>
                    ))}
                  </ul>
                )}
                {s.proximaAccion && (
                  <p className="mt-1 text-tinta/80">
                    Próxima acción: {s.proximaAccion}
                    {s.fechaProximaAccion && ` (${formatearFecha(s.fechaProximaAccion)})`}
                  </p>
                )}
                {s.requiereRespuesta &&
                  (s.respuestaPostulante ? (
                    <p className="mt-1 rounded-lg bg-fondo/60 p-2">
                      <span className="font-medium">Respuesta ({formatearFechaHora(s.fechaRespuesta)}):</span> {s.respuestaPostulante}
                    </p>
                  ) : (
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-xs font-medium",
                          s.sinRespuesta ? TONO.error : TONO.aviso,
                        )}
                      >
                        {s.sinRespuesta ? "Sin respuesta" : "Esperando respuesta"}
                      </span>
                      <Boton variante="fantasma" tam="chico" onClick={() => setModal({ tipo: "respuesta", seguimiento: s })}>
                        Registrar respuesta
                      </Boton>
                    </div>
                  ))}
              </li>
            ))}
          </ol>
        )}
      </Tarjeta>

      {modal?.tipo === "abrir" && <DialogoAbrirCaso inscripcionId={inscripcionId} alCerrar={cerrar} />}
      {modal?.tipo === "seguimiento" && <DialogoSeguimiento inscripcionId={inscripcionId} caso={modal.caso} alCerrar={cerrar} />}
      {modal?.tipo === "estado" && <DialogoEstado inscripcionId={inscripcionId} caso={modal.caso} alCerrar={cerrar} />}
      {modal?.tipo === "respuesta" && <DialogoRespuesta inscripcionId={inscripcionId} seguimiento={modal.seguimiento} alCerrar={cerrar} />}
    </div>
  );
}

const invalidarTodo = (id: string) => [claveCasos(id), claveSeguimientos(id), ["followup", "tutor", "postulantes"]];

function DialogoAbrirCaso({ inscripcionId, alCerrar }: { inscripcionId: string; alCerrar: () => void }) {
  const api = useApi();
  const crear = useMutacion((v: { motivo: string }) => api.post<Caso>("followup", `/inscripciones/${inscripcionId}/casos`, v), {
    exito: (c) => `Caso ${c.numero} abierto.`,
    invalidar: invalidarTodo(inscripcionId),
    alTerminar: alCerrar,
  });
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Abrir caso">
      <Formulario<{ motivo: string }>
        esquema={z.object({ motivo: z.string().trim().min(1, "Escribe el motivo del caso.").max(500) })}
        valoresIniciales={{ motivo: "" }}
        alEnviar={(v) => crear.mutateAsync(v).catch(() => undefined)}
        alCancelar={alCerrar}
        textoEnviar="Abrir caso"
      >
        <CampoArea<{ motivo: string }> nombre="motivo" etiqueta="Motivo" requerido filas={3} ayuda="Por ejemplo: no entrega actividades desde hace 2 semanas." />
      </Formulario>
    </Dialogo>
  );
}

const esquemaSeguimiento = z.object({
  fechaHora: z
    .string()
    .min(1, "Indica la fecha y hora del contacto.")
    .refine((v) => new Date(deCampoFechaHora(v)).getTime() <= Date.now() + 60_000, "No puede ser futura. Lo pendiente va en «Próxima acción»."),
  tipoContacto: z.string().min(1, "Elige el tipo de contacto."),
  accionRealizada: z.string().trim().min(1, "Describe qué hiciste.").max(1000),
  resultado: z.string().max(1000),
  observaciones: z.string().max(1000),
  recomendaciones: z.string().max(1000),
  proximaAccion: z.string().max(500),
  fechaProximaAccion: z.string(),
  requiereRespuesta: z.boolean(),
  evidenciaId: z.string().optional(),
  compromisos: z.array(z.object({ descripcion: z.string().trim().min(1, "Describe el compromiso."), fechaLimite: z.string() })),
});
type ValoresSeguimiento = z.infer<typeof esquemaSeguimiento>;

/** Arma el cuerpo de POST /casos/{id}/seguimientos sin campos vacíos. */
export function cuerpoSeguimiento(v: ValoresSeguimiento) {
  const texto = (s: string) => (s.trim() ? s.trim() : undefined);
  return {
    fechaHora: deCampoFechaHora(v.fechaHora),
    tipoContacto: v.tipoContacto as TipoContacto,
    accionRealizada: v.accionRealizada.trim(),
    resultado: texto(v.resultado),
    observaciones: texto(v.observaciones),
    recomendaciones: texto(v.recomendaciones),
    proximaAccion: texto(v.proximaAccion),
    fechaProximaAccion: v.fechaProximaAccion ? deCampoFecha(v.fechaProximaAccion, "fin") : undefined,
    requiereRespuesta: v.requiereRespuesta,
    evidenciaId: v.evidenciaId || undefined,
    compromisos: v.compromisos.length
      ? v.compromisos.map((c) => ({
          descripcion: c.descripcion.trim(),
          fechaLimite: c.fechaLimite ? deCampoFecha(c.fechaLimite, "fin") : undefined,
        }))
      : undefined,
  };
}

function DialogoSeguimiento({ inscripcionId, caso, alCerrar }: { inscripcionId: string; caso: Caso; alCerrar: () => void }) {
  const api = useApi();
  const evidencias = useQuery({
    queryKey: [...CLAVE_EVIDENCIAS, inscripcionId],
    queryFn: ({ signal }) =>
      api.get<Pagina<Evidencia>>("evidence", `/inscripciones/${inscripcionId}/evidencias`, {
        query: { soloUltima: true, size: 100 },
        signal,
      }),
  });
  const registrar = useMutacion(
    (v: ValoresSeguimiento) => api.post<Seguimiento>("followup", `/casos/${caso.id}/seguimientos`, cuerpoSeguimiento(v)),
    { exito: `Seguimiento registrado en ${caso.numero}.`, invalidar: invalidarTodo(inscripcionId), alTerminar: alCerrar },
  );
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo={`Registrar seguimiento · ${caso.numero}`} ancho="amplio">
      <Formulario<ValoresSeguimiento>
        esquema={esquemaSeguimiento}
        valoresIniciales={{
          fechaHora: ahoraCampoFechaHora(),
          tipoContacto: "",
          accionRealizada: "",
          resultado: "",
          observaciones: "",
          recomendaciones: "",
          proximaAccion: "",
          fechaProximaAccion: "",
          requiereRespuesta: false,
          evidenciaId: "",
          compromisos: [],
        }}
        alEnviar={(v) => registrar.mutateAsync(v).catch(() => undefined)}
        alCancelar={alCerrar}
        textoEnviar="Registrar"
      >
        <Seccion titulo="Contacto">
          <CampoTexto<ValoresSeguimiento> nombre="fechaHora" etiqueta="Fecha y hora" tipo="datetime-local" requerido />
          <CampoSelect<ValoresSeguimiento>
            nombre="tipoContacto"
            etiqueta="Tipo de contacto"
            requerido
            opciones={Object.entries(TIPO_CONTACTO).map(([valor, texto]) => ({ valor, texto }))}
          />
        </Seccion>
        <Seccion titulo="Resultado">
          <CampoArea<ValoresSeguimiento> nombre="accionRealizada" etiqueta="Acción realizada" requerido filas={2} />
          <CampoArea<ValoresSeguimiento> nombre="resultado" etiqueta="Resultado" filas={2} />
          <CampoArea<ValoresSeguimiento> nombre="observaciones" etiqueta="Observaciones" filas={2} />
          <CampoArea<ValoresSeguimiento> nombre="recomendaciones" etiqueta="Recomendaciones" filas={2} />
          {evidencias.isPending && <p role="status">Cargando evidencias…</p>}
          {evidencias.isError && (
            <Boton type="button" variante="fantasma" onClick={() => void evidencias.refetch()}>
              Reintentar cargar evidencias
            </Boton>
          )}
          {!!evidencias.data?.items.length && (
            <CampoSelect<ValoresSeguimiento>
              nombre="evidenciaId"
              etiqueta="Evidencia vinculada"
              opciones={evidencias.data.items.map((e) => ({
                valor: e.id,
                texto: `${e.archivo.nombreOriginal} · Versión ${e.version}`,
              }))}
            />
          )}
        </Seccion>
        <Compromisos />
        <Seccion titulo="Próxima acción">
          <CampoTexto<ValoresSeguimiento> nombre="proximaAccion" etiqueta="Próxima acción" />
          <CampoTexto<ValoresSeguimiento> nombre="fechaProximaAccion" etiqueta="Fecha de la próxima acción" tipo="date" />
          <CasillaRespuesta />
        </Seccion>
      </Formulario>
    </Dialogo>
  );
}

function Compromisos() {
  const { control, register, formState } = useFormContext<ValoresSeguimiento>();
  const { fields, append, remove } = useFieldArray({ control, name: "compromisos" });
  return (
    <fieldset className="rounded-tarjeta bg-white p-4 shadow-sm sm:p-6">
      <legend className="float-left mb-4 w-full text-base font-semibold">Compromisos</legend>
      <div className="clear-both space-y-3">
        {fields.length === 0 && <p className="text-sm text-tinta/70">Sin compromisos.</p>}
        {fields.map((f, i) => {
          const error = formState.errors.compromisos?.[i]?.descripcion?.message;
          return (
            <div key={f.id} className="grid items-start gap-2 sm:grid-cols-[1fr_auto_auto]">
              <div className="flex flex-col gap-1">
                <label htmlFor={`compromiso-${i}`} className="sr-only">
                  Compromiso {i + 1}
                </label>
                <input
                  id={`compromiso-${i}`}
                  placeholder={`Compromiso ${i + 1}`}
                  aria-invalid={!!error}
                  className={cn("rounded-lg border bg-white px-3 py-2 text-sm", error ? "border-riesgo-alto" : "border-tinta/30")}
                  {...register(`compromisos.${i}.descripcion`)}
                />
                {error && (
                  <p role="alert" className="text-xs text-riesgo-alto">
                    {error}
                  </p>
                )}
              </div>
              <label className="flex items-center gap-2 text-sm">
                <span className="sr-only">Fecha límite del compromiso {i + 1}</span>
                <input type="date" className="rounded-lg border border-tinta/30 bg-white px-3 py-2" {...register(`compromisos.${i}.fechaLimite`)} />
              </label>
              <Boton variante="fantasma" tam="icono" onClick={() => remove(i)} aria-label={`Quitar compromiso ${i + 1}`}>
                <Trash2 aria-hidden className="size-4" />
              </Boton>
            </div>
          );
        })}
        <Boton variante="secundario" tam="chico" onClick={() => append({ descripcion: "", fechaLimite: "" })}>
          <Plus aria-hidden className="size-3.5" />
          Agregar compromiso
        </Boton>
      </div>
    </fieldset>
  );
}

function CasillaRespuesta() {
  const { register } = useFormContext<ValoresSeguimiento>();
  return (
    <label className="flex items-center gap-2 self-end text-sm">
      <input type="checkbox" className="size-4 accent-accion" {...register("requiereRespuesta")} />
      El postulante debe responder
    </label>
  );
}

function DialogoEstado({ inscripcionId, caso, alCerrar }: { inscripcionId: string; caso: Caso; alCerrar: () => void }) {
  const api = useApi();
  const opciones = SIGUIENTES_ESTADOS[caso.estado];
  const [estado, setEstado] = useState<EstadoCaso | "">(opciones.length === 1 ? opciones[0] : "");
  const [motivo, setMotivo] = useState("");
  const cambiar = useMutacion(
    () => api.put<Caso>("followup", `/casos/${caso.id}/estado`, { estado, motivo: motivo.trim() || undefined }),
    { exito: (c) => `${c.numero}: ${ESTADO_CASO[c.estado]}.`, invalidar: invalidarTodo(inscripcionId), alTerminar: alCerrar },
  );
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo={`Cambiar estado · ${caso.numero}`}>
      <form
        className="space-y-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (estado) cambiar.mutate();
        }}
      >
        <p>
          Estado actual: <span className="font-medium">{ESTADO_CASO[caso.estado]}</span>
        </p>
        <div className="flex flex-col gap-1">
          <label htmlFor="nuevo-estado" className="font-medium">
            Nuevo estado
          </label>
          <select
            id="nuevo-estado"
            className="rounded-lg border border-tinta/30 bg-white px-3 py-2"
            value={estado}
            onChange={(e) => setEstado(e.target.value as EstadoCaso)}
          >
            {opciones.length > 1 && <option value="">Selecciona…</option>}
            {opciones.map((o) => (
              <option key={o} value={o}>
                {ESTADO_CASO[o]}
              </option>
            ))}
          </select>
          <p className="text-xs text-tinta/70">El caso avanza en orden: Abierto → En seguimiento → Con compromiso → Cerrado.</p>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="motivo-estado" className="font-medium">
            Motivo
          </label>
          <textarea
            id="motivo-estado"
            rows={2}
            className="rounded-lg border border-tinta/30 bg-white px-3 py-2"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar} disabled={cambiar.isPending}>
            Cancelar
          </Boton>
          <Boton type="submit" disabled={!estado || cambiar.isPending}>
            {cambiar.isPending ? "Guardando…" : "Guardar"}
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}

function DialogoRespuesta({ inscripcionId, seguimiento, alCerrar }: { inscripcionId: string; seguimiento: Seguimiento; alCerrar: () => void }) {
  const api = useApi();
  type Valores = { respuesta: string; fechaRespuesta: string };
  const responder = useMutacion(
    (v: Valores) =>
      api.post<Seguimiento>("followup", `/seguimientos/${seguimiento.id}/respuesta`, {
        respuesta: v.respuesta.trim(),
        fechaRespuesta: deCampoFechaHora(v.fechaRespuesta),
      }),
    { exito: "Respuesta registrada.", invalidar: invalidarTodo(inscripcionId), alTerminar: alCerrar },
  );
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Registrar respuesta del postulante">
      <p className="mb-4 text-sm text-tinta/80">Úsalo si el postulante te respondió por otro medio (llamada, WhatsApp…).</p>
      <Formulario<Valores>
        esquema={z.object({
          respuesta: z.string().trim().min(1, "Escribe la respuesta."),
          fechaRespuesta: z
            .string()
            .min(1, "Indica cuándo respondió.")
            .refine((v) => new Date(deCampoFechaHora(v)).getTime() <= Date.now() + 60_000, "No puede ser futura."),
        })}
        valoresIniciales={{ respuesta: "", fechaRespuesta: ahoraCampoFechaHora() }}
        alEnviar={(v) => responder.mutateAsync(v).catch(() => undefined)}
        alCancelar={alCerrar}
        textoEnviar="Registrar"
      >
        <CampoArea<Valores> nombre="respuesta" etiqueta="Respuesta" requerido filas={3} />
        <CampoTexto<Valores> nombre="fechaRespuesta" etiqueta="Fecha y hora de la respuesta" tipo="datetime-local" requerido />
      </Formulario>
    </Dialogo>
  );
}
