import { useMemo } from "react";
import { useAuth } from "react-oidc-context";
import { rolesDelToken, type Rol } from "./roles";
import { urlCierreSesion } from "./oidc";

export type Proveedor = "Microsoft" | "Google" | "COGNITO";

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
    nombre: String(
      perfil?.name ?? perfil?.given_name ?? perfil?.email ?? "Usuario",
    ),
    email: perfil?.email,
    /**
     * Microsoft y Google saltan la página de Cognito (identity_provider); COGNITO abre solo el
     * formulario de correo y contraseña de las cuentas de demostración, en español.
     */
    iniciarSesion: (volver?: string, proveedor?: Proveedor) =>
      auth.signinRedirect({
        state: { volver },
        extraQueryParams: proveedor
          ? { identity_provider: proveedor, lang: "es" }
          : { lang: "es" },
      }),
    cerrarSesion: async () => {
      await auth.removeUser();
      window.location.assign(urlCierreSesion());
    },
  };
}
