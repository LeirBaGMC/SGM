import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Activity, FileBarChart2, LogIn, MessagesSquare } from "lucide-react";
import { useSesion } from "@/shared/auth/useSesion";
import { rutaInicio } from "@/shared/layout/menu";
import { Boton } from "@/shared/ui/Boton";
import { Cargando } from "@/shared/ui/Estados";
import { cn } from "@/shared/ui/cn";
import logoGranate from "@/assets/uide/logo-granate.png";
import logoBlanco from "@/assets/uide/logo-blanco.png";
import fotoEstudiante from "@/assets/uide/estudiante.webp";
import fotoVida from "@/assets/uide/vida-universitaria.webp";
import fotoCampana from "@/assets/uide/campana.webp";

/** REF-LOGIN: el formulario real es el managed login de Cognito (Microsoft, Google, cuentas demo). */
export function Login() {
  const sesion = useSesion();
  const volver = (useLocation().state as { volver?: string } | null)?.volver;
  if (sesion.cargando) return <Cargando texto="Verificando sesión…" />;
  if (sesion.autenticado)
    return <Navigate to={volver ?? rutaInicio(sesion.roles)} replace />;

  return (
    <div className="grid min-h-full bg-white lg:grid-cols-[minmax(0,1fr)_minmax(0,40rem)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,46rem)]">
      <PanelFotos />
      <main className="relative flex items-center justify-center overflow-hidden p-6 sm:p-10 lg:order-first">
        {/* Halo granate muy tenue (eco de la portada del manual UIDE). */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_40rem_at_0%_0%,var(--color-realce),transparent_70%)]"
        />
        <div className="relative w-full max-w-[460px] animate-entrar">
          <img
            src={logoGranate}
            alt="UIDE, Powered by Arizona State University"
            className="hidden h-[4.5rem] w-auto lg:block"
          />
          <div className="lg:mt-12">
            <p className="text-sm font-bold tracking-[0.12em] text-marca">
              SGM
            </p>
            <h1 className="mt-2 text-3xl leading-[1.1] font-bold text-balance sm:text-4xl">
              Cursos preparatorios de maestría
            </h1>
            <p className="mt-4 text-lg text-tinta/75">
              Ingresa con tu cuenta institucional de Microsoft, con Google o con
              una cuenta de demostración.
            </p>
          </div>
          {sesion.error && (
            <p
              role="alert"
              className="mt-6 rounded-lg bg-riesgo-alto/10 p-3 text-sm text-texto-alto"
            >
              No se pudo iniciar sesión. Intenta de nuevo.
            </p>
          )}
          <Boton
            className="mt-8 w-full rounded-xl py-3.5 text-base shadow-[0_10px_24px_-12px_var(--color-marca)]"
            onClick={() => void sesion.iniciarSesion(volver)}
          >
            <LogIn aria-hidden className="size-4" />
            Iniciar sesión
          </Boton>
          <ul className="mt-10 space-y-3.5 border-t border-tinta/10 pt-7">
            {PUNTOS.map(({ Icono, texto }) => (
              <li
                key={texto}
                className="flex items-center gap-3 text-[0.95rem] text-tinta/80"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-realce text-marca">
                  <Icono aria-hidden className="size-4" />
                </span>
                {texto}
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}

const PUNTOS = [
  {
    Icono: Activity,
    texto: "Avance y semáforo de riesgo de cada postulante, al día.",
  },
  {
    Icono: MessagesSquare,
    texto: "Seguimientos del tutor con respuesta y trazabilidad.",
  },
  {
    Icono: FileBarChart2,
    texto: "Dashboard y reportes listos para coordinación.",
  },
];

/** Fotos institucionales UIDE (material entregado por la autora). Posición elegida para no cortar caras ni textos. */
const FOTOS = [
  {
    src: fotoEstudiante,
    alt: "Estudiante de la UIDE sonriendo frente al campus",
    posicion: "50% 30%",
  },
  {
    src: fotoVida,
    alt: "Estudiantes de la UIDE en una actividad del campus",
    posicion: "50% 40%",
  },
  {
    src: fotoCampana,
    alt: "Campaña UIDE: Reinventemos el futuro",
    traeTexto: true,
    posicion: "50% 45%",
  },
];
const INTERVALO_MS = 6000;

function useMovimientoReducido() {
  const [reducido, setReducido] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    setReducido(mq.matches);
    const cambio = () => setReducido(mq.matches);
    mq.addEventListener("change", cambio);
    return () => mq.removeEventListener("change", cambio);
  }, []);
  return reducido;
}

/**
 * Carrusel de fotos con fundido y acercamiento lento. Se pausa al pasar el mouse o con foco,
 * y no avanza solo si el sistema pide reducir movimiento. Los puntos permiten cambiar de foto a mano.
 */
function PanelFotos() {
  const [actual, setActual] = useState(0);
  const [pausa, setPausa] = useState(false);
  const reducido = useMovimientoReducido();

  useEffect(() => {
    if (pausa || reducido) return;
    const id = window.setInterval(
      () => setActual((i) => (i + 1) % FOTOS.length),
      INTERVALO_MS,
    );
    return () => window.clearInterval(id);
  }, [pausa, reducido]);

  return (
    <section
      aria-label="Fotos de la UIDE"
      className="relative h-64 overflow-hidden bg-marca sm:h-80 lg:m-4 lg:h-auto lg:rounded-[1.75rem]"
      onMouseEnter={() => setPausa(true)}
      onMouseLeave={() => setPausa(false)}
      onFocus={() => setPausa(true)}
      onBlur={() => setPausa(false)}
    >
      {FOTOS.map((f, i) => (
        <img
          key={f.src}
          src={f.src}
          alt={i === actual ? f.alt : ""}
          aria-hidden={i !== actual}
          style={{ objectPosition: f.posicion }}
          className={cn(
            "absolute inset-0 size-full object-cover transition-[opacity,transform] duration-[1200ms,7000ms] ease-out motion-reduce:transition-none",
            i === actual ? "scale-105 opacity-100" : "scale-100 opacity-0",
          )}
        />
      ))}
      {/* Velos para que el logo y el texto se lean sobre cualquier foto. */}
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-t from-marca/90 via-marca/0 via-55% to-tinta/30"
      />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-1.5 bg-oro" />

      <img
        src={logoBlanco}
        alt="UIDE, Powered by Arizona State University"
        className="absolute top-6 left-6 h-12 w-auto sm:h-14 lg:hidden"
      />

      <div className="absolute inset-x-6 bottom-8 flex items-end justify-between gap-6 text-white lg:inset-x-10 lg:bottom-10">
        <p
          className={cn(
            "max-w-sm text-2xl leading-tight font-bold text-balance drop-shadow transition-opacity duration-500 lg:text-3xl",
            "traeTexto" in FOTOS[actual] && "opacity-0",
          )}
          aria-hidden={"traeTexto" in FOTOS[actual]}
        >
          Acompañar a cada postulante hasta su maestría.
        </p>
        <div className="flex shrink-0 gap-2">
          {FOTOS.map((f, i) => (
            <button
              key={f.src}
              type="button"
              aria-label={`Ver foto ${i + 1} de ${FOTOS.length}`}
              aria-current={i === actual}
              onClick={() => setActual(i)}
              className={cn(
                "h-2 rounded-full transition-[width,background-color] duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                i === actual ? "w-7 bg-oro" : "w-2 bg-white/60 hover:bg-white",
              )}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
