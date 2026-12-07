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
  if (sesion.autenticado) return <Navigate to={volver ?? rutaInicio(sesion.roles)} replace />;

  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-[440px] animate-entrar rounded-tarjeta border border-bosque/10 bg-white p-8 shadow-[0_1px_2px_rgb(45_69_53/0.05),0_16px_40px_-20px_rgb(45_69_53/0.35)]">
          <div className="flex items-center gap-3">
            <span aria-hidden className="grid size-11 place-items-center rounded-xl bg-bosque text-lg font-bold text-papel">
              S
            </span>
            <p className="text-2xl font-bold tracking-wide">SGM</p>
          </div>
          <h1 className="mt-6 text-xl font-semibold text-balance">Cursos preparatorios de maestría</h1>
          <p className="mt-2 text-sm text-tinta/80">
            Ingresa con tu cuenta institucional de Microsoft, con Google o con una cuenta de demostración.
          </p>
          {sesion.error && (
            <p role="alert" className="mt-4 rounded-lg bg-riesgo-alto/10 p-3 text-sm text-riesgo-alto">
              No se pudo iniciar sesión. Intenta de nuevo.
            </p>
          )}
          <Boton className="mt-6 w-full py-2.5" onClick={() => void sesion.iniciarSesion(volver)}>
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
  { Icono: Activity, texto: "Avance y semáforo de riesgo de cada postulante, al día." },
  { Icono: MessagesSquare, texto: "Seguimientos del tutor con respuesta y trazabilidad." },
  { Icono: FileBarChart2, texto: "Dashboard y reportes listos para coordinación." },
];

/** Panel decorativo del login (D-28): verde bosque con flores de jazmín dibujadas en SVG propio. */
function PanelMarca() {
  return (
    <div className="relative m-6 hidden overflow-hidden rounded-tarjeta bg-bosque text-papel lg:flex lg:items-center">
      <Jazmin className="absolute -top-16 -right-16 size-80 opacity-20" />
      <Jazmin className="absolute -bottom-24 -left-20 size-96 rotate-45 opacity-10" />
      <Jazmin className="absolute right-12 bottom-14 size-20 -rotate-12 opacity-25" />
      <div className="relative max-w-md animate-entrar px-12 [animation-delay:120ms]">
        <p className="text-3xl leading-tight font-semibold text-balance">Acompañar a cada postulante hasta su maestría.</p>
        <ul className="mt-8 space-y-4">
          {PUNTOS.map(({ Icono, texto }) => (
            <li key={texto} className="flex items-start gap-3 text-papel/90">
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

/** Flor de jazmín de cinco pétalos, en trazo; hereda el color del texto. */
function Jazmin({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      {[0, 72, 144, 216, 288].map((a) => (
        <path key={a} transform={`rotate(${a} 100 100)`} d="M100 92 C 82 70, 84 30, 100 18 C 116 30, 118 70, 100 92 Z" />
      ))}
      <circle cx="100" cy="100" r="9" />
      <path d="M100 109 C 104 140, 120 165, 150 185" />
      <path d="M128 160 C 140 150, 158 150, 168 158 C 156 168, 140 168, 128 160 Z" />
    </svg>
  );
}
