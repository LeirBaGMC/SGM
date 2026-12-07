import { WebStorageStateStore, type User } from "oidc-client-ts";
import type { AuthProviderProps } from "react-oidc-context";

const env = import.meta.env;

/** Authorization Code + PKCE contra Cognito, también en local (MASTER_PLAN §7). */
export const oidcConfig: AuthProviderProps = {
  authority: env.VITE_COGNITO_AUTHORITY,
  client_id: env.VITE_COGNITO_CLIENT_ID,
  redirect_uri: `${window.location.origin}/auth/callback`,
  post_logout_redirect_uri: `${window.location.origin}/`,
  response_type: "code",
  scope: "openid email profile",
  automaticSilentRenew: true,
  userStore: new WebStorageStateStore({ store: window.sessionStorage }),
  // Quita ?code=&state= de la barra de direcciones; la ruta /auth/callback decide a dónde ir.
  onSigninCallback: (_user: User | undefined) => {
    window.history.replaceState({}, document.title, window.location.pathname);
  },
};

/** Cognito no implementa end_session_endpoint: el cierre va a /logout del dominio. */
export function urlCierreSesion(): string {
  const params = new URLSearchParams({
    client_id: env.VITE_COGNITO_CLIENT_ID,
    logout_uri: `${window.location.origin}/`,
  });
  return `${env.VITE_COGNITO_DOMAIN}/logout?${params}`;
}
