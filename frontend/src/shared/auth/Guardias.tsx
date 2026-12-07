import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useSesion } from "./useSesion";
import type { Rol } from "./roles";
import { Cargando } from "@/shared/ui/Estados";

export function RequiereSesion({ children }: { children: ReactNode }) {
  const sesion = useSesion();
  const ubicacion = useLocation();
  if (sesion.cargando) return <Cargando texto="Verificando sesión…" />;
  if (!sesion.autenticado)
    return <Navigate to="/login" replace state={{ volver: ubicacion.pathname + ubicacion.search }} />;
  return <>{children}</>;
}

export function RequiereRol({ roles, children }: { roles: readonly Rol[]; children: ReactNode }) {
  const { tieneRol } = useSesion();
  if (!tieneRol(...roles))
    return (
      <div role="alert" className="mx-auto mt-16 max-w-md rounded-tarjeta bg-white p-8 text-center shadow-sm">
        <ShieldAlert aria-hidden className="mx-auto mb-3 size-10 text-accion" />
        <h1 className="text-lg font-semibold">No tienes permiso para ver esta pantalla</h1>
        <p className="mt-2 text-sm text-tinta/80">Si crees que es un error, pide al administrador que revise tus roles.</p>
      </div>
    );
  return <>{children}</>;
}
