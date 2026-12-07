import { Navigate, useLocation } from "react-router-dom";
import {
  Activity,
  FileBarChart2,
  KeyRound,
  MessagesSquare,
} from "lucide-react";
import { useSesion, type Proveedor } from "@/shared/auth/useSesion";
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
 * REF-LOGIN: Microsoft y Google van directo a su proveedor; las cuentas demo usan el managed login
 * de Cognito (formulario de correo y contraseña con la marca UIDE).
 * Contenido a la izquierda en tarjetas de vidrio; a la derecha, una ilustración animada (vectorial)
 * sobre manchas suaves de granate y azul UIDE.
 */
export function Login() {
  const sesion = useSesion();
  const volver = (useLocation().state as { volver?: string } | null)?.volver;
  if (sesion.cargando) return <Cargando texto="Verificando sesión…" />;
  if (sesion.autenticado)
    return <Navigate to={volver ?? rutaInicio(sesion.roles)} replace />;
  const entrar = (proveedor: Proveedor) =>
    void sesion.iniciarSesion(volver, proveedor);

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
              Ingresa con tu cuenta institucional de Microsoft o con Google.
            </p>
            {sesion.error && (
              <p
                role="alert"
                className="mt-6 rounded-lg bg-riesgo-alto/10 p-3 text-sm text-texto-alto"
              >
                No se pudo iniciar sesión. Intenta de nuevo.
              </p>
            )}
            <div className="mt-8 flex flex-col gap-3">
              <Boton
                className="w-full rounded-xl py-3.5 text-base shadow-[0_10px_24px_-12px_var(--color-marca)]"
                onClick={() => entrar("Microsoft")}
              >
                <LogoMicrosoft />
                Iniciar sesión con Microsoft
              </Boton>
              <Boton
                variante="secundario"
                className="w-full rounded-xl py-3.5 text-base"
                onClick={() => entrar("Google")}
              >
                <LogoGoogle />
                Continuar con Google
              </Boton>
            </div>
            <div className="mt-6 flex items-center gap-3 text-sm text-tinta/60">
              <span aria-hidden className="h-px flex-1 bg-tinta/15" />o
              <span aria-hidden className="h-px flex-1 bg-tinta/15" />
            </div>
            <Boton
              variante="fantasma"
              className="mt-3 w-full rounded-xl py-2.5 text-marca"
              onClick={() => entrar("COGNITO")}
            >
              <KeyRound aria-hidden className="size-4" />
              Usar una cuenta de demostración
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

/** Logos oficiales de los proveedores (colores de marca de cada uno, no de UIDE). */
function LogoMicrosoft() {
  return (
    <svg aria-hidden viewBox="0 0 21 21" className="size-[18px] shrink-0">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

function LogoGoogle() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className="size-[18px] shrink-0">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}
