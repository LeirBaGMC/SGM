import { useMemo, useRef } from "react";
import { useAuth } from "react-oidc-context";
import { QueryClient } from "@tanstack/react-query";
import { ApiError, crearCliente } from "./cliente";

/** Cliente con el Access Token vigente (nunca el ID Token). */
export function useApi() {
  const auth = useAuth();
  const tokenRef = useRef(auth.user?.access_token);
  tokenRef.current = auth.user?.access_token;
  const signin = auth.signinRedirect;
  return useMemo(
    () =>
      crearCliente({
        obtenerToken: () => tokenRef.current,
        alNoAutorizado: () => void signin({ state: { volver: window.location.pathname } }),
      }),
    [signin],
  );
}

export function crearQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Los 4xx no se reintentan: repetirlos no cambia el resultado.
        retry: (intentos, error) =>
          !(error instanceof ApiError && error.status >= 400 && error.status < 500) && intentos < 2,
      },
      mutations: { retry: false },
    },
  });
}
