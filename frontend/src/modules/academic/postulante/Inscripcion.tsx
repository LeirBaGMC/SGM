import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Circle, Clock } from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import type { Pagina } from "@/shared/api/cliente";
import { useMe } from "@/shared/auth/useMe";
import { useSesion } from "@/shared/auth/useSesion";
import { formatearFecha } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { ConfirmarAccion } from "@/shared/ui/Dialogo";
import { ErrorEstado, Esqueleto, Vacio } from "@/shared/ui/Estados";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { CLAVE_AVANCES } from "@/modules/followup/consultas";
import type { Curso, Postulacion } from "../tipos";

export interface ProgramaAbierto {
  programaId: string;
  nombre: string;
  descripcion?: string | null;
  convocatoriaId: string;
  convocatoriaNombre?: string;
  fechaInicio?: string;
  fechaCierre: string;
  cuposDisponibles: number;
}

const CLAVE_POSTULACIONES = ["academic", "mis-postulaciones"] as const;
const CLAVE_ABIERTOS = ["academic", "programas-abiertos"] as const;

type Modal = { tipo: "postular"; programa: ProgramaAbierto } | { tipo: "inscribir"; postulacion: Postulacion; curso?: Curso } | null;

/** Inscripción en dos pasos (D-20): elegir programa y luego inscribirse en el curso que asignó el coordinador. */
export function Inscripcion() {
  const api = useApi();
  const sesion = useSesion();
  const me = useMe(sesion.sub);
  const [modal, setModal] = useState<Modal>(null);
  const cerrar = () => setModal(null);

  const postulaciones = useQuery({
    queryKey: [...CLAVE_POSTULACIONES],
    queryFn: ({ signal }) => api.get<Pagina<Postulacion>>("academic", "/me/postulaciones", { query: { size: 100 }, signal }),
  });
  const abiertos = useQuery({
    queryKey: [...CLAVE_ABIERTOS],
    queryFn: ({ signal }) => api.get<Pagina<ProgramaAbierto>>("academic", "/programas/con-convocatoria-abierta", { query: { size: 100 }, signal }),
  });

  const postular = useMutacion((p: ProgramaAbierto) => api.post<Postulacion>("academic", "/me/postulaciones", { programaId: p.programaId }), {
    exito: "Listo: elegiste el programa. Tu coordinador te asignará un curso y un tutor.",
    invalidar: [CLAVE_POSTULACIONES, CLAVE_ABIERTOS],
    alTerminar: cerrar,
  });
  const inscribir = useMutacion((asignacionId: string) => api.post("academic", "/me/inscripciones", { asignacionId }), {
    exito: "¡Te inscribiste! Ya puedes ver tus actividades.",
    invalidar: [CLAVE_POSTULACIONES, CLAVE_AVANCES],
    alTerminar: cerrar,
  });

  const mias = postulaciones.data?.items ?? [];
  const yaPostulados = new Set(mias.map((p) => p.programaId));
  const disponibles = (abiertos.data?.items ?? []).filter((p) => !yaPostulados.has(p.programaId));
  const perfilCompleto = Boolean(me.data?.usuario.perfilCompleto && me.data.perfil);
  const consentimiento = Boolean(me.data?.consentimiento.vigente);

  return (
    <>
      <EncabezadoPagina titulo="Inscripción" />

      {postulaciones.isLoading ? (
        <Esqueleto filas={2} />
      ) : postulaciones.isError ? (
        <ErrorEstado mensaje={postulaciones.error.message} reintentar={() => void postulaciones.refetch()} />
      ) : (
        mias.length > 0 && (
          <section aria-labelledby="mis-programas" className="mb-8">
            <h2 id="mis-programas" className="mb-3 text-lg font-semibold">
              Mis programas
            </h2>
            <div className="grid gap-4 lg:grid-cols-2">
              {mias.map((p) => (
                <TarjetaPostulacion
                  key={p.id}
                  postulacion={p}
                  perfilCompleto={perfilCompleto}
                  consentimiento={consentimiento}
                  alInscribirse={(curso) => setModal({ tipo: "inscribir", postulacion: p, curso })}
                />
              ))}
            </div>
          </section>
        )
      )}

      <section aria-labelledby="abiertos">
        <h2 id="abiertos" className="mb-3 text-lg font-semibold">
          {mias.length ? "Otros programas con convocatoria abierta" : "Elige el programa al que aspiras"}
        </h2>
        {abiertos.isLoading ? (
          <Esqueleto filas={2} />
        ) : abiertos.isError ? (
          <ErrorEstado mensaje={abiertos.error.message} reintentar={() => void abiertos.refetch()} />
        ) : disponibles.length === 0 ? (
          <Vacio mensaje={mias.length ? "No hay otros programas con convocatoria abierta." : "Por ahora no hay convocatorias abiertas. Vuelve pronto."} />
        ) : (
          <ul className="grid gap-4 lg:grid-cols-2">
            {disponibles.map((p) => (
              <li key={p.programaId}>
                <Tarjeta className="flex h-full flex-col">
                  <h3 className="text-base font-semibold">{p.nombre}</h3>
                  {p.descripcion && <p className="mt-1 text-sm text-tinta/80">{p.descripcion}</p>}
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <dt className="text-tinta/70">Convocatoria</dt>
                    <dd>{p.convocatoriaNombre ?? "—"}</dd>
                    <dt className="text-tinta/70">Cierra el</dt>
                    <dd>{formatearFecha(p.fechaCierre)}</dd>
                    <dt className="text-tinta/70">Cupos disponibles</dt>
                    <dd>{p.cuposDisponibles}</dd>
                  </dl>
                  <div className="mt-4 flex flex-1 items-end">
                    <Boton onClick={() => setModal({ tipo: "postular", programa: p })}>Elegir este programa</Boton>
                  </div>
                </Tarjeta>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmarAccion
        abierto={modal?.tipo === "postular"}
        titulo="Elegir programa"
        mensaje={
          modal?.tipo === "postular" &&
          `Vas a postular a «${modal.programa.nombre}». Después, el coordinador te asignará un curso preparatorio y un tutor.`
        }
        textoConfirmar="Elegir"
        ocupado={postular.isPending}
        alConfirmar={() => modal?.tipo === "postular" && postular.mutate(modal.programa)}
        alCerrar={cerrar}
      />
      <ConfirmarAccion
        abierto={modal?.tipo === "inscribir"}
        titulo="Inscribirme"
        mensaje={
          modal?.tipo === "inscribir" &&
          `Te vas a inscribir en «${modal.curso?.nombre ?? "el curso asignado"}». Desde ese momento corre el plazo hasta el ${formatearFecha(modal.curso?.fechaLimite)}.`
        }
        textoConfirmar="Inscribirme"
        ocupado={inscribir.isPending}
        alConfirmar={() => modal?.tipo === "inscribir" && modal.postulacion.asignacion && inscribir.mutate(modal.postulacion.asignacion.id)}
        alCerrar={cerrar}
      />
    </>
  );
}

function Requisito({ cumplido, children }: { cumplido: boolean; children: React.ReactNode }) {
  const Icono = cumplido ? CheckCircle2 : Circle;
  return (
    <li className="flex items-center gap-2">
      <Icono aria-hidden className={cumplido ? "size-4 text-riesgo-bajo" : "size-4 text-tinta/50"} />
      <span>
        {children}
        <span className="sr-only">{cumplido ? " (listo)" : " (pendiente)"}</span>
      </span>
    </li>
  );
}

function TarjetaPostulacion(p: {
  postulacion: Postulacion;
  perfilCompleto: boolean;
  consentimiento: boolean;
  alInscribirse: (curso?: Curso) => void;
}) {
  const api = useApi();
  const a = p.postulacion.asignacion;
  const curso = useQuery({
    queryKey: ["academic", "cursos", "uno", a?.cursoId],
    queryFn: ({ signal }) => api.get<Curso>("academic", `/cursos/${a!.cursoId}`, { signal }),
    enabled: !!a,
  });
  const listo = p.perfilCompleto && p.consentimiento;

  return (
    <Tarjeta>
      <h3 className="text-base font-semibold">{p.postulacion.programaNombre ?? "Programa"}</h3>
      <p className="text-xs text-tinta/70">Elegido el {formatearFecha(p.postulacion.creadaEn)}</p>

      {!a ? (
        <p className="mt-4 flex items-center gap-2 text-sm">
          <Clock aria-hidden className="size-4 text-riesgo-medio" />
          Tu coordinador te asignará un curso y un tutor.
        </p>
      ) : a.inscripcionId ? (
        <div className="mt-4 text-sm">
          <p className="flex items-center gap-2 font-medium text-riesgo-bajo">
            <CheckCircle2 aria-hidden className="size-4" />
            Inscrito en {curso.data?.nombre ?? "tu curso"}
          </p>
          <Link to={`/postulante/actividades?inscripcion=${encodeURIComponent(a.inscripcionId)}`} className="mt-3 inline-block text-sm font-medium underline underline-offset-2">
            Ver mis actividades
          </Link>
        </div>
      ) : (
        <div className="mt-4 text-sm">
          <p>
            Curso asignado: <span className="font-medium">{curso.data?.nombre ?? "…"}</span>
          </p>
          {curso.data && (
            <p className="text-tinta/70">
              Del {formatearFecha(curso.data.fechaInicio)} al {formatearFecha(curso.data.fechaLimite)}
            </p>
          )}
          <ul className="mt-3 space-y-1">
            <Requisito cumplido={p.consentimiento}>Consentimiento de datos aceptado</Requisito>
            <Requisito cumplido={p.perfilCompleto}>Perfil completo</Requisito>
          </ul>
          {!listo && (
            <Link to="/postulante/perfil" className="mt-2 inline-block font-medium underline underline-offset-2">
              Completar en mi perfil
            </Link>
          )}
          <div className="mt-4">
            <Boton onClick={() => p.alInscribirse(curso.data)} disabled={!listo}>
              Inscribirme
            </Boton>
          </div>
        </div>
      )}
    </Tarjeta>
  );
}
