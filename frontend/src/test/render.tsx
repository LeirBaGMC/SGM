import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";

/** Simula el gateway: cada ruta "METODO /api/v1/..." devuelve [status, cuerpo]. */
export type Rutas = Record<string, (body: unknown, url: URL) => [number, unknown?]>;

export function servidorFalso(rutas: Rutas) {
  const f = vi.fn(async (entrada: string, init?: RequestInit) => {
    const url = new URL(entrada, "http://localhost");
    const clave = `${init?.method ?? "GET"} ${url.pathname}`;
    const h = rutas[clave];
    if (!h) return new Response(JSON.stringify({ detail: `Sin ruta falsa: ${clave}` }), { status: 404 });
    const body = init?.body instanceof FormData ? init.body : init?.body ? JSON.parse(String(init.body)) : undefined;
    const [status, cuerpo] = h(body, url);
    return new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), { status });
  });
  vi.stubGlobal("fetch", f);
  return f;
}

export function renderConQuery(ui: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}
