import { Navigate, useLocation } from "react-router-dom";
import { Activity, FileBarChart2, LogIn, MessagesSquare } from "lucide-react";
import { useSesion } from "@/shared/auth/useSesion";
import { rutaInicio } from "@/shared/layout/menu";
import { Boton } from "@/shared/ui/Boton";
import { Cargando } from "@/shared/ui/Estados";
import logoGranate from "@/assets/uide/logo-granate.png";
import { AnimacionLottie } from "@/shared/ui/AnimacionLottie";

/** Animación "Learning Data" (Alanna Windrim, LottieFiles, Lottie Simple License), recoloreada a la paleta UIDE. */
const cargarAnimacion = () => import("@/assets/uide/aprendizaje.json");

const PUNTOS = [
  {
    Icono: Activity,
    titulo: "Avance y riesgo",
    texto: "Semáforo de cada postulante, al día.",
  },
  {
    Icono: MessagesSquare,
    titulo: "Seguimiento",
    texto: "El tutor registra y el postulante responde.",
  },
  {
    Icono: FileBarChart2,
    titulo: "Reportes",
    texto: "Dashboard listo para coordinación.",
  },
];

/**
 * REF-LOGIN: el formulario real es el managed login de Cognito (Microsoft, Google, cuentas demo).
 * Contenido a la izquierda en tarjetas de vidrio; a la derecha, una ilustración animada (vectorial)
 * sobre manchas suaves de granate y azul UIDE.
 */
export function Login() {
  const sesion = useSesion();
  const volver = (useLocation().state as { volver?: string } | null)?.volver;
  if (sesion.cargando) return <Cargando texto="Verificando sesión…" />;
  if (sesion.autenticado)
    return <Navigate to={volver ?? rutaInicio(sesion.roles)} replace />;

  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-white">
      <Fondo />

      <div className="mx-auto grid min-h-dvh max-w-[1440px] items-center px-5 py-8 sm:px-10 gap-6 lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:gap-12 lg:px-16 xl:px-24">
        <div className="flex flex-col gap-5">
          <main className="animate-entrar rounded-[1.75rem] border border-white/70 bg-white/80 p-8 shadow-[0_24px_60px_-30px_rgb(145_0_72/0.45)] backdrop-blur-xl sm:px-10 sm:py-9">
            <img
              src={logoGranate}
              alt="UIDE, Powered by Arizona State University"
              className="h-16 w-auto sm:h-[4.5rem]"
            />
            <p className="mt-8 text-sm font-bold tracking-[0.12em] text-marca">
              SGM
            </p>
            <h1 className="mt-2 text-3xl leading-[1.1] font-bold text-balance sm:text-4xl">
              Cursos preparatorios de maestría
            </h1>
            <p className="mt-4 text-lg text-tinta/75">
              Ingresa con tu cuenta institucional de Microsoft, con Google o con
              una cuenta de demostración.
            </p>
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
          </main>
          <p className="animate-entrar px-1 text-lg font-semibold text-balance text-marca [animation-delay:120ms]">
            Acompañar a cada postulante hasta su maestría.
          </p>
          <ul aria-label="Qué ofrece SGM" className="grid gap-3 sm:grid-cols-3">
            {PUNTOS.map(({ Icono, titulo, texto }, i) => (
              <li
                key={titulo}
                style={{ animationDelay: `${200 + i * 80}ms` }}
                className="animate-entrar rounded-2xl border border-white/60 bg-white/80 p-3.5 shadow-[0_12px_30px_-20px_rgb(28_31_42/0.5)] backdrop-blur-lg transition-transform duration-300 ease-(--ease-salida) hover:-translate-y-1"
              >
                <span className="grid size-9 place-items-center rounded-full bg-marca text-white">
                  <Icono aria-hidden className="size-4" />
                </span>
                <p className="mt-3 font-semibold">{titulo}</p>
                <p className="mt-0.5 text-sm text-tinta/75">{texto}</p>
              </li>
            ))}
          </ul>
        </div>
        <AnimacionLottie
          cargar={cargarAnimacion}
          className="order-first mx-auto -mb-2 aspect-square w-60 animate-aparecer sm:w-72 lg:order-none lg:mb-0 lg:w-full lg:max-w-[40rem]"
        />
      </div>
    </div>
  );
}

/** Fondo claro con manchas difusas de granate, azul y oro que se mueven muy despacio. */
function Fondo() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      <div className="absolute inset-0 bg-[radial-gradient(55rem_40rem_at_0%_0%,var(--color-realce),transparent_70%)]" />
      <div className="absolute top-[8%] right-[6%] size-[34rem] rounded-full bg-marca/15 blur-3xl motion-safe:animate-[acercar_18s_ease-in-out_infinite_alternate]" />
      <div className="absolute right-[28%] bottom-[-10%] size-[28rem] rounded-full bg-dato/10 blur-3xl motion-safe:animate-[acercar_22s_ease-in-out_infinite_alternate-reverse]" />
      <div className="absolute top-[40%] right-[-6%] size-72 rounded-full bg-oro/15 blur-3xl" />
    </div>
  );
}
