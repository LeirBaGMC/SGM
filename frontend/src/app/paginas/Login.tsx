import { Navigate, useLocation } from "react-router-dom";
import { Activity, FileBarChart2, LogIn, MessagesSquare } from "lucide-react";
import { useSesion } from "@/shared/auth/useSesion";
import { rutaInicio } from "@/shared/layout/menu";
import { Boton } from "@/shared/ui/Boton";
import { Cargando } from "@/shared/ui/Estados";

/** REF-LOGIN: el formulario real es el managed login de Cognito (Microsoft, Google, cuentas demo). */
export function Login() {
  const sesion = useSesion();
  const volver = (useLocation().state as { volver?: string } | null)?.volver;
  if (sesion.cargando) return <Cargando texto="Verificando sesión…" />;
  if (sesion.autenticado)
    return <Navigate to={volver ?? rutaInicio(sesion.roles)} replace />;

  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-[440px] animate-entrar rounded-tarjeta border border-tinta/10 bg-white p-8 shadow-[0_1px_2px_rgb(38_46_54/0.05),0_16px_40px_-20px_rgb(38_46_54/0.35)]">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="relative grid size-11 place-items-center rounded-xl bg-marca text-lg font-bold text-white"
            >
              S
              <span className="absolute right-1.5 bottom-1.5 size-1.5 rounded-full bg-oro" />
            </span>
            <p className="text-2xl font-bold tracking-wide">SGM</p>
          </div>
          <h1 className="mt-6 text-xl font-semibold text-balance">
            Cursos preparatorios de maestría
          </h1>
          <p className="mt-2 text-sm text-tinta/80">
            Ingresa con tu cuenta institucional de Microsoft, con Google o con
            una cuenta de demostración.
          </p>
          {sesion.error && (
            <p
              role="alert"
              className="mt-4 rounded-lg bg-riesgo-alto/10 p-3 text-sm text-texto-alto"
            >
              No se pudo iniciar sesión. Intenta de nuevo.
            </p>
          )}
          <Boton
            className="mt-6 w-full py-2.5"
            onClick={() => void sesion.iniciarSesion(volver)}
          >
            <LogIn aria-hidden className="size-4" />
            Iniciar sesión
          </Boton>
        </div>
      </div>
      <PanelMarca />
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

/** Panel del login (D-28): ilustración 3D propia (tarjetas del sistema flotando) y el propósito; sin imágenes de terceros. */
function PanelMarca() {
  return (
    <div className="relative m-6 hidden flex-col justify-center gap-12 overflow-hidden rounded-tarjeta bg-marca px-12 py-10 text-fondo lg:flex">
      {/* Eco del manual UIDE: franja azul en la esquina y trazo oro en forma de cápsula sobre el granate. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -bottom-24 size-80 rounded-tl-[9rem] bg-accion"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-8 left-6 -right-6 rounded-l-[12rem] border-2 border-r-0 border-oro/80"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 -left-24 size-96 rounded-full bg-white/10 blur-3xl"
      />
      <Escena3D />
      <div className="relative max-w-md animate-entrar [animation-delay:200ms]">
        <p className="text-3xl leading-tight font-semibold text-balance">
          Acompañar a cada postulante hasta su maestría.
        </p>
        <ul className="mt-8 space-y-4">
          {PUNTOS.map(({ Icono, texto }) => (
            <li key={texto} className="flex items-start gap-3 text-fondo/90">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10">
                <Icono aria-hidden className="size-4" />
              </span>
              <span className="pt-1 text-sm">{texto}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * Tres tarjetas de SGM en perspectiva que flotan a distinto ritmo (CSS 3D, sin librerías).
 * Datos de muestra, solo decorativos; con "reducir movimiento" quedan quietas.
 */
function Escena3D() {
  return (
    <div aria-hidden className="relative h-64 [perspective:1100px]">
      <div className="absolute inset-0 [transform:rotateX(14deg)_rotateY(-22deg)_rotateZ(3deg)] [transform-style:preserve-3d]">
        <div className="absolute top-2 left-0 w-56 animate-flotar rounded-2xl bg-white p-4 text-tinta shadow-2xl [--z:40px]">
          <div className="flex items-center justify-between">
            <span className="text-xs text-tinta/70">Cumplimiento promedio</span>
            <span className="grid size-7 place-items-center rounded-full bg-realce text-marca">
              <Activity className="size-3.5" />
            </span>
          </div>
          <p className="mt-1 text-2xl font-semibold">62 %</p>
          <div className="mt-2 h-1.5 rounded-full bg-suave">
            <div className="h-full w-[62%] rounded-full bg-accion" />
          </div>
        </div>

        <div className="absolute top-20 left-48 w-44 animate-flotar rounded-2xl bg-white p-4 text-tinta shadow-2xl [--z:90px] [animation-delay:-2s]">
          <span className="text-xs text-tinta/70">Riesgo</span>
          <svg
            viewBox="0 0 100 100"
            className="mx-auto mt-1 size-20 -rotate-90"
          >
            <circle
              cx="50"
              cy="50"
              r="40"
              fill="none"
              stroke="var(--color-suave)"
              strokeWidth="12"
            />
            <circle
              cx="50"
              cy="50"
              r="40"
              fill="none"
              stroke="var(--color-riesgo-bajo)"
              strokeWidth="12"
              strokeDasharray="120 251"
            />
            <circle
              cx="50"
              cy="50"
              r="40"
              fill="none"
              stroke="var(--color-riesgo-medio)"
              strokeWidth="12"
              strokeDasharray="60 251"
              strokeDashoffset="-123"
            />
            <circle
              cx="50"
              cy="50"
              r="40"
              fill="none"
              stroke="var(--color-riesgo-alto)"
              strokeWidth="12"
              strokeDasharray="62 251"
              strokeDashoffset="-186"
            />
          </svg>
        </div>

        <div className="absolute top-40 left-6 w-60 animate-flotar rounded-2xl bg-white p-3.5 text-tinta shadow-2xl [--z:20px] [animation-delay:-4s]">
          {[
            ["Evidencia aprobada", "bg-riesgo-bajo"],
            ["Seguimiento respondido", "bg-marca"],
          ].map(([t, c]) => (
            <div key={t} className="flex items-center gap-2.5 py-1">
              <span className={`size-2 rounded-full ${c}`} />
              <span className="text-xs font-medium">{t}</span>
              <span className="ml-auto text-[10px] text-tinta/70">
                hace 5 min
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
