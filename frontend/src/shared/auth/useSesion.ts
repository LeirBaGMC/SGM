import { useMemo } from "react";
import { useAuth } from "react-oidc-context";
import { rolesDelToken, type Rol } from "./roles";
import { urlCierreSesion } from "./oidc";

export function useSesion() {
  const auth = useAuth();
  const token = auth.user?.access_token;
  const roles = useMemo(() => rolesDelToken(token), [token]);
  const perfil = auth.user?.profile;
  return {
    cargando: auth.isLoading,
    autenticado: auth.isAuthenticated,
    error: auth.error,
    token,
    sub: perfil?.sub,
    roles,
    tieneRol: (...r: Rol[]) => r.some((x) => roles.includes(x)),
    nombre: String(perfil?.name ?? perfil?.given_name ?? perfil?.email ?? "Usuario"),
    email: perfil?.email,
    iniciarSesion: (volver?: string) => auth.signinRedirect({ state: { volver } }),
    cerrarSesion: async () => {
      await auth.removeUser();
      window.location.assign(urlCierreSesion());
    },
  };
}
