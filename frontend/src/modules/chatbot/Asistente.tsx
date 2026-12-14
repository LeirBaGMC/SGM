import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, MessageSquarePlus, Send, User, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useApi } from "@/shared/api/useApi";
import type { Pagina } from "@/shared/api/cliente";
import { formatearFechaHora } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { cn } from "@/shared/ui/cn";
import { Cargando } from "@/shared/ui/Estados";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { useMe } from "@/shared/auth/useMe";
import { useSesion } from "@/shared/auth/useSesion";
import type { Postulacion } from "@/modules/academic/tipos";
import logoAlma from "./alma.png";
import type { BotonBot, Conversacion, Fuente, Mensaje, RespuestaBot, ResultadoAccion } from "./tipos";

const CLAVE = ["chatbot", "conversaciones"] as const;

/** Sugerencias iniciales según el rol. */
const SUGERENCIAS: Record<string, string[]> = {
  postulante: ["¿Cómo voy en mi curso?", "¿Qué documentos me faltan?", "¿Cómo van mis evidencias?", "¿Tengo mensajes de mi tutor?"],
  tutor: ["Resumen de mis pendientes", "¿Dónde reviso evidencias?"],
  coordinador: ["Ver mis programas", "Resumen de mis pendientes", "¿Cómo asigno un tutor?"],
  admin: ["Ver programas", "Resumen global del dashboard", "¿Cómo asigno un coordinador?"],
};

const BIENVENIDA_POR_ROL = {
  admin: "Empieza revisando los programas registrados. Puedo orientarte para crear uno o asignar coordinadores.",
  coordinador: "Tu primer paso es abrir Mis programas y elegir el que vas a gestionar.",
  tutor: "Empieza revisando tus postulantes asignados y sus entregas pendientes.",
  postulante: "Empieza por tu perfil. Después podrás elegir un programa y consultar el estado de tu inscripción.",
};

interface Burbuja {
  id: string;
  emisor: "USUARIO" | "BOT";
  contenido: string;
  fuentes?: Fuente[];
  acciones?: BotonBot[];
  escalada?: boolean;
}

/** Chat con el asistente de preguntas frecuentes (todos los roles). */
export function Asistente() {
  const api = useApi();
  const qc = useQueryClient();
  const [conversacionId, setConversacionId] = useState<string | null>(null);
  const [burbujas, setBurbujas] = useState<Burbuja[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const fin = useRef<HTMLDivElement>(null);
  const navegar = useNavigate();
  const { roles, sub } = useSesion();
  const { data: perfil } = useMe(sub);
  const nombre = perfil?.usuario.nombres?.trim();
  const [programaId, setProgramaId] = useState("");
  const postulaciones = useQuery({
    queryKey: ["academic", "mis-postulaciones"],
    enabled: roles.includes("postulante"),
    queryFn: ({ signal }) => api.get<Pagina<Postulacion>>("academic", "/me/postulaciones", { query: { size: 100 }, signal }),
  });
  const programas = postulaciones.data?.items ?? [];
  const sugerencias = [
    "¿Cómo funciona SGM?",
    ...new Set(roles.flatMap((r) => SUGERENCIAS[r] ?? [])),
  ].slice(0, 5);
  const ocupado = enviando || cargandoHistorial;

  const conversaciones = useQuery({
    queryKey: CLAVE,
    queryFn: ({ signal }) => api.get<Pagina<Conversacion>>("chatbot", "/conversaciones", { query: { size: 20 }, signal }),
  });

  useEffect(() => {
    fin.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [burbujas, enviando]);

  async function abrir(c: Conversacion) {
    setConversacionId(c.id);
    setCargandoHistorial(true);
    try {
      const r = await api.get<Pagina<Mensaje>>("chatbot", `/conversaciones/${c.id}/mensajes`, { query: { size: 100 } });
      setBurbujas(
        r.items.map((m) => ({ id: m.id, emisor: m.emisor, contenido: m.contenido, fuentes: m.fuentes, acciones: m.acciones })),
      );
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCargandoHistorial(false);
    }
  }

  function nueva() {
    setConversacionId(null);
    setBurbujas([]);
  }

  async function enviar(mensaje: string) {
    const limpio = mensaje.trim();
    if (!limpio || ocupado) return;
    setTexto("");
    setBurbujas((b) => [...b, { id: `u-${Date.now()}`, emisor: "USUARIO", contenido: limpio }]);
    setEnviando(true);
    try {
      const r = await api.post<RespuestaBot>("chatbot", "/preguntas", {
        mensaje: limpio,
        ...(programaId ? { programaId } : {}),
        ...(conversacionId ? { conversacionId } : {}),
      });
      setConversacionId(r.conversacionId);
      setBurbujas((b) => [
        ...b,
        {
          id: r.mensajeId,
          emisor: "BOT",
          contenido: r.respuesta,
          fuentes: r.fuentes,
          acciones: r.acciones,
          escalada: Boolean(r.preguntaPendienteId),
        },
      ]);
      void qc.invalidateQueries({ queryKey: CLAVE });
    } catch (e) {
      toast.error((e as Error).message);
      setTexto(limpio);
      setBurbujas((b) => b.slice(0, -1));
    } finally {
      setEnviando(false);
    }
  }

  /** Confirmar o cancelar una acción: quita los botones de esa burbuja y agrega el resultado. */
  async function resolver(burbujaId: string, b: Extract<BotonBot, { accionId: string }>) {
    if (enviando) return;
    setEnviando(true);
    try {
      const ruta = b.tipo === "CONFIRMAR" ? "confirmacion" : "cancelacion";
      const r = await api.post<ResultadoAccion>("chatbot", `/acciones/${b.accionId}/${ruta}`);
      setBurbujas((xs) => [
        ...xs.map((x) => (x.id === burbujaId ? { ...x, acciones: [] } : x)),
        { id: r.mensajeId, emisor: "BOT", contenido: r.respuesta },
      ]);
      if (r.estado === "EJECUTADA") void qc.invalidateQueries({ queryKey: ["followup"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  function alBoton(burbujaId: string, b: BotonBot) {
    if (b.tipo === "PREGUNTA") void enviar(b.mensaje);
    else if (b.tipo === "ENLACE") navegar(b.ruta);
    else void resolver(burbujaId, b);
  }

  const historial = conversaciones.data?.items ?? [];
  const primerIngreso = conversaciones.isSuccess && historial.length === 0;
  const rolInicial = (["admin", "coordinador", "tutor", "postulante"] as const).find((rol) => roles.includes(rol));
  const bienvenida = primerIngreso && rolInicial
    ? BIENVENIDA_POR_ROL[rolInicial]
    : "Cuéntame qué quieres hacer en SGM o elige una opción para empezar.";

  return (
    <div>
      <EncabezadoPagina
        titulo="Alma · Asistente virtual"
        acciones={
          <>
            {roles.includes("coordinador") && (
              <Link to="/coordinador/consultas" className="self-center text-sm font-medium underline underline-offset-2">
                Consultas escaladas
              </Link>
            )}
            <Boton variante="secundario" onClick={nueva} disabled={ocupado}>
              <MessageSquarePlus aria-hidden className="size-4" />
              Nueva conversación
            </Boton>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <Tarjeta className="hidden p-3 lg:block sm:p-3">
          <h2 className="px-2 pb-2 text-sm font-semibold">Conversaciones</h2>
          {conversaciones.isLoading && <Cargando />}
          {!conversaciones.isLoading && !historial.length && (
            <p className="px-2 text-xs text-tinta/70">Aún no tienes conversaciones.</p>
          )}
          <ul className="space-y-1">
            {historial.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => void abrir(c)}
                  disabled={ocupado}
                  className={cn(
                    "w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-realce",
                    c.id === conversacionId && "bg-realce font-medium",
                  )}
                >
                  <span className="line-clamp-2">{c.resumen ?? "Conversación"}</span>
                  <span className="mt-0.5 block text-xs text-tinta/60">
                    {formatearFechaHora(c.ultimoMensajeEn ?? c.iniciadaEn)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Tarjeta>

        <Tarjeta className="flex h-[calc(100dvh-12rem)] min-h-[28rem] flex-col p-0 sm:p-0">
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" aria-live="polite">
            {cargandoHistorial && <Cargando />}
            {!cargandoHistorial && !burbujas.length && (
              <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
                <img src={logoAlma} alt="" className="size-16 rounded-2xl" />
                <div>
                  <p className="font-semibold">{nombre ? `¡Hola, ${nombre}! Soy Alma.` : "¡Hola! Soy Alma."}</p>
                  <p className="max-w-md text-sm text-tinta/70">{bienvenida}</p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <Boton
                    variante={primerIngreso ? "primario" : "secundario"}
                    tam="chico"
                    onClick={() => void enviar("¿Por dónde empiezo?")}
                  >
                    Guíame para empezar
                  </Boton>
                  {sugerencias.map((s) => (
                    <Boton key={s} variante="secundario" tam="chico" onClick={() => void enviar(s)}>
                      {s}
                    </Boton>
                  ))}
                </div>
              </div>
            )}
            {burbujas.map((b) => (
              <BurbujaChat key={b.id} burbuja={b} alBoton={(x) => alBoton(b.id, x)} ocupado={enviando} />
            ))}
            {enviando && (
              <div className="flex items-center gap-2 text-sm text-tinta/70">
                <img src={logoAlma} alt="" className="size-5" />
                <span className="animate-pulse">Alma está escribiendo…</span>
              </div>
            )}
            <div ref={fin} />
          </div>
          {programas.length > 1 && (
            <label className="flex flex-wrap items-center gap-2 px-3 pt-3 text-sm sm:px-4">
              Programa de la consulta
              <select
                className="max-w-full rounded-lg border border-tinta/30 bg-white px-2 py-1.5"
                value={programaId}
                onChange={(e) => setProgramaId(e.target.value)}
              >
                <option value="">Selecciona un programa</option>
                {programas.map((p) => (
                  <option key={p.programaId} value={p.programaId}>{p.programaNombre ?? "Programa"}</option>
                ))}
              </select>
            </label>
          )}
          {burbujas.length > 0 && !ocupado && !burbujas.at(-1)?.acciones?.length && (
            <div className="px-3 pb-2 sm:px-4">
              <Boton variante="secundario" tam="chico" onClick={() => void enviar("¿Qué puedes hacer?")}>
                Ver opciones
              </Boton>
            </div>
          )}
          <form
            className="flex items-end gap-2 border-t border-tinta/10 p-3 sm:p-4"
            onSubmit={(e) => {
              e.preventDefault();
              void enviar(texto);
            }}
          >
            <label htmlFor="mensaje-chat" className="sr-only">
              Escribe tu pregunta
            </label>
            <textarea
              id="mensaje-chat"
              rows={1}
              maxLength={1000}
              placeholder="Dile a Alma qué quieres hacer…"
              className="max-h-32 min-h-10 flex-1 resize-none rounded-lg border border-tinta/30 bg-white px-3 py-2 text-sm"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void enviar(texto);
                }
              }}
            />
            <Boton type="submit" tam="icono" aria-label="Enviar" disabled={!texto.trim() || ocupado}>
              <Send aria-hidden className="size-4" />
            </Boton>
          </form>
        </Tarjeta>
      </div>
    </div>
  );
}

function BurbujaChat({ burbuja: b, alBoton, ocupado }: { burbuja: Burbuja; alBoton: (b: BotonBot) => void; ocupado: boolean }) {
  const esUsuario = b.emisor === "USUARIO";
  return (
    <div className={cn("flex items-start gap-2", esUsuario && "flex-row-reverse")}>
      <span
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-full",
          esUsuario ? "bg-dato text-white" : "bg-realce text-marca",
        )}
      >
        {esUsuario ? <User aria-hidden className="size-4" /> : <img src={logoAlma} alt="" className="size-7" />}
      </span>
      <div
        className={cn(
          "max-w-[80%] rounded-2xl px-4 py-2 text-sm whitespace-pre-line",
          esUsuario ? "rounded-tr-sm bg-dato text-white" : "rounded-tl-sm bg-fondo",
          b.escalada && "border border-oro",
        )}
      >
        <span className="sr-only">{esUsuario ? "Tú:" : "Alma:"}</span>
        {b.contenido}
        {!!b.fuentes?.length && (
          <p className="mt-2 border-t border-tinta/10 pt-1 text-xs text-tinta/70">
            Fuente: {b.fuentes.map((f) => f.titulo).join(" · ")}
          </p>
        )}
        {!!b.acciones?.length && (
          <div className="mt-3 flex flex-wrap gap-2">
            {b.acciones.map((a) => (
              <Boton
                key={`${a.tipo}-${a.etiqueta}`}
                tam="chico"
                variante={a.tipo === "CONFIRMAR" ? "primario" : "secundario"}
                disabled={ocupado && a.tipo !== "ENLACE"}
                onClick={() => alBoton(a)}
              >
                {a.tipo === "ENLACE" && <ArrowRight aria-hidden className="size-3.5" />}
                {a.tipo === "CONFIRMAR" && <Check aria-hidden className="size-3.5" />}
                {a.tipo === "CANCELAR" && <X aria-hidden className="size-3.5" />}
                {a.etiqueta}
              </Boton>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
