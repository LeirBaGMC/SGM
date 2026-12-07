import { Navigate, useLocation } from "react-router-dom";
import { LogIn } from "lucide-react";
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
        <div className="w-full max-w-[440px] rounded-tarjeta bg-white p-8 shadow-sm">
          <p className="text-2xl font-bold">SGM</p>
          <h1 className="mt-6 text-xl font-semibold">Cursos preparatorios de maestría</h1>
          <p className="mt-2 text-sm text-tinta/80">
            Ingresa con tu cuenta institucional de Microsoft, con Google o con una cuenta de demostración.
          </p>
          {sesion.error && (
            <p role="alert" className="mt-4 rounded-lg bg-riesgo-alto/10 p-3 text-sm text-riesgo-alto">
              No se pudo iniciar sesión. Intenta de nuevo.
            </p>
          )}
          <Boton className="mt-6 w-full" onClick={() => void sesion.iniciarSesion(volver)}>
            <LogIn aria-hidden className="size-4" />
            Iniciar sesión
          </Boton>
        </div>
      </div>
      {/* D-28: color Faded Denim liso hasta tener una imagen propia */}
      <div className="m-6 hidden rounded-tarjeta bg-denim lg:block" aria-hidden />
    </div>
  );
}
