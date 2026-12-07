import { Navigate, useLocation } from "react-router-dom";
import { Activity, FileBarChart2, LogIn, MessagesSquare } from "lucide-react";
import { useSesion } from "@/shared/auth/useSesion";
import { rutaInicio } from "@/shared/layout/menu";
import { Boton } from "@/shared/ui/Boton";
import { Cargando } from "@/shared/ui/Estados";
import logoGranate from "@/assets/uide/logo-granate.png";
import fotoEstudiante from "@/assets/uide/estudiante.webp";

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
 * Una sola foto institucional de fondo, difuminada hacia la izquierda y con velo granate suave;
 * el contenido va en tarjetas de vidrio para que la foto se sienta sin competir con el texto.
 */
export function Login() {
  const sesion = useSesion();
  const volver = (useLocation().state as { volver?: string } | null)?.volver;
  if (sesion.cargando) return <Cargando texto="Verificando sesión…" />;
  if (sesion.autenticado)
    return <Navigate to={volver ?? rutaInicio(sesion.roles)} replace />;

  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-white">
      <FondoFoto />

      <div className="mx-auto grid min-h-dvh max-w-[1440px] items-center gap-10 px-5 py-10 sm:px-10 lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] lg:gap-16 lg:px-16 xl:px-24">
        <main className="animate-entrar rounded-[1.75rem] border border-white/70 bg-white/80 p-8 shadow-[0_24px_60px_-30px_rgb(145_0_72/0.45)] backdrop-blur-xl sm:p-10">
          <img
            src={logoGranate}
            alt="UIDE, Powered by Arizona State University"
            className="h-16 w-auto sm:h-[4.5rem]"
          />
          <p className="mt-10 text-sm font-bold tracking-[0.12em] text-marca">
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

        <section
          aria-label="Qué ofrece SGM"
          className="flex flex-col gap-6 self-end lg:items-end lg:pb-6"
        >
          <p className="max-w-md animate-entrar text-3xl leading-tight font-bold text-balance text-white [animation-delay:120ms] [text-shadow:0_2px_18px_rgb(60_0_30/0.55)] max-lg:text-marca max-lg:[text-shadow:none] lg:text-right lg:text-4xl">
            Acompañar a cada postulante hasta su maestría.
          </p>
          <ul className="grid gap-3 sm:grid-cols-3 lg:hidden xl:grid xl:w-full xl:max-w-2xl">
            {PUNTOS.map(({ Icono, titulo, texto }, i) => (
              <li
                key={titulo}
                style={{ animationDelay: `${200 + i * 80}ms` }}
                className="animate-entrar rounded-2xl border border-white/60 bg-white/75 p-4 shadow-[0_12px_30px_-20px_rgb(28_31_42/0.5)] backdrop-blur-lg transition-transform duration-300 ease-(--ease-salida) hover:-translate-y-1"
              >
                <span className="grid size-9 place-items-center rounded-full bg-marca text-white">
                  <Icono aria-hidden className="size-4" />
                </span>
                <p className="mt-3 font-semibold">{titulo}</p>
                <p className="mt-0.5 text-sm text-tinta/75">{texto}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div aria-hidden className="absolute inset-x-0 bottom-0 h-1.5 bg-oro" />
    </div>
  );
}

/** Foto de fondo: ocupa la derecha y se funde hacia el blanco; en móvil queda tenue detrás de todo. */
function FondoFoto() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
      <img
        src={fotoEstudiante}
        alt=""
        className="absolute inset-y-0 right-0 h-full w-full origin-right object-cover object-[60%_20%] opacity-25 motion-safe:animate-[acercar_24s_ease-in-out_infinite_alternate] lg:w-auto lg:max-w-none lg:opacity-100 lg:[mask-image:linear-gradient(to_right,transparent,black_40%)]"
      />
      {/* Velo granate abajo y halo claro arriba a la izquierda: unen la foto con la paleta UIDE. */}
      <div className="absolute inset-0 bg-gradient-to-t from-marca/40 via-marca/0 via-40% to-transparent" />
      <div className="absolute inset-0 bg-[radial-gradient(55rem_40rem_at_0%_0%,var(--color-realce),transparent_70%)] opacity-80" />
    </div>
  );
}
