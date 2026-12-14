import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { tokenFalso } from "@/test/token";

const auth = vi.hoisted(() => ({ estado: {} as Record<string, unknown> }));
vi.mock("react-oidc-context", () => ({ useAuth: () => auth.estado }));
vi.mock("@/shared/auth/oidc", () => ({ urlCierreSesion: () => "/salir" }));

const { rutas } = await import("./rutas");

function sesion(grupos: string[] | null) {
  auth.estado = {
    isLoading: false,
    isAuthenticated: grupos !== null,
    user: grupos === null ? null : { access_token: tokenFalso({ "cognito:groups": grupos }), profile: { sub: "u-1", name: "Ana Demo" } },
    signinRedirect: vi.fn(),
    removeUser: vi.fn(),
  };
}

function abrir(ruta: string) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const me = { usuario: { id: "u-1", email: "ana@demo.ec", nombres: "Ana", apellidos: "Demo", roles: [], activo: true, perfilCompleto: true }, perfil: null };
  const pagina = { items: [], total: 0, page: 1, size: 20 };
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => Promise.resolve(new Response(JSON.stringify(url.endsWith("/me") ? me : pagina), { status: 200 }))),
  );
  render(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

describe("rutas", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("sin sesión manda al login", async () => {
    sesion(null);
    const router = abrir("/admin/usuarios");
    expect(await screen.findByRole("button", { name: /Iniciar sesión con Microsoft/ })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
  });

  it("la raíz lleva a la pantalla de inicio del rol", async () => {
    sesion(["tutor"]);
    const router = abrir("/");
    // Se comprueba la redirección y el título de la barra superior, no la pantalla (que se descarga aparte).
    await waitFor(() => expect(router.state.location.pathname).toBe("/tutor/postulantes"));
    await waitFor(() => expect(screen.getByRole("banner")).toHaveTextContent("Mis postulantes"));
  });

  it("un postulante no puede abrir pantallas de admin", async () => {
    sesion([]);
    abrir("/admin/usuarios");
    expect(await screen.findByText("No tienes permiso para ver esta pantalla")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Usuarios y roles" })).not.toBeInTheDocument();
  });

  it("el admin ve su menú y la lista de usuarios", async () => {
    sesion(["admin"]);
    abrir("/admin/usuarios");
    expect(await screen.findByRole("heading", { name: "Usuarios y roles" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Parámetros" })).toBeInTheDocument();
    expect(await screen.findByText("No hay usuarios con esos filtros. Un usuario aparece aquí después de su primer ingreso.")).toBeInTheDocument();
    const urls = vi.mocked(fetch).mock.calls.map((c) => c[0]);
    expect(urls[0]).toBe("/api/v1/academic/me");
    expect(urls).toContain("/api/v1/academic/usuarios?page=1&size=20");
  });

  it("coordinación abre la bandeja y consulta las preguntas pendientes", async () => {
    sesion(["coordinador"]);
    abrir("/coordinador/consultas");
    expect(await screen.findByRole("heading", { name: "Consultas escaladas" })).toBeInTheDocument();
    expect(await screen.findByText("No hay consultas por responder.")).toBeInTheDocument();
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toContain(
      "/api/v1/chatbot/bandeja/preguntas?estado=PENDIENTE&page=1&size=20",
    );
  });

  it("un postulante no puede consultar la bandeja de coordinación", async () => {
    sesion([]);
    abrir("/coordinador/consultas");
    expect(await screen.findByText("No tienes permiso para ver esta pantalla")).toBeInTheDocument();
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).not.toContain(
      "/api/v1/chatbot/bandeja/preguntas?estado=PENDIENTE&page=1&size=20",
    );
  });

  it("si /me falla no muestra la pantalla y ofrece reintentar", async () => {
    sesion(["admin"]);
    const router = createMemoryRouter(rutas, { initialEntries: ["/admin/usuarios"] });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "El usuario está desactivado." }), { status: 403 })));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("El usuario está desactivado.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Usuarios y roles" })).not.toBeInTheDocument();
  });

  it("con sesión, /login redirige al inicio", async () => {
    sesion(["coordinador"]);
    const router = abrir("/login");
    await screen.findByRole("heading", { name: "Dashboard" });
    expect(router.state.location.pathname).toBe("/dashboard");
  });
});
