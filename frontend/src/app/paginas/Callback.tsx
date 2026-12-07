import { Navigate } from "react-router-dom";
import { useAuth } from "react-oidc-context";
import { rolesDelToken } from "@/shared/auth/roles";
import { rutaInicio } from "@/shared/layout/menu";
import { Cargando, ErrorEstado } from "@/shared/ui/Estados";

export function Callback() {
  const auth = useAuth();
  if (auth.error)
    return <ErrorEstado mensaje="No se pudo completar el inicio de sesión." reintentar={() => void auth.signinRedirect()} />;
  if (!auth.isAuthenticated) return <Cargando texto="Iniciando sesión…" />;
  const volver = (auth.user?.state as { volver?: string } | undefined)?.volver;
  return <Navigate to={volver && volver !== "/login" ? volver : rutaInicio(rolesDelToken(auth.user?.access_token))} replace />;
}
