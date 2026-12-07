import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderConQuery, servidorFalso } from "@/test/render";

vi.mock("react-oidc-context", () => ({ useAuth: () => ({ user: { access_token: "t" }, signinRedirect: vi.fn() }) }));
vi.mock("@/shared/auth/useSesion", () => ({ useSesion: () => ({ sub: "u-admin", roles: ["admin"] }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { toast } = await import("sonner");
const { Usuarios } = await import("./Usuarios");

const pagina = (items: unknown[]) => ({ items, total: items.length, page: 1, size: 20 });
const sinNombre = { id: "u-2", nombres: "", apellidos: "", email: "luis+tutor@demo.ec", roles: ["postulante"], activo: true };
const admin = { id: "u-admin", nombres: "Katty", apellidos: "Admin", email: "admin@demo.ec", roles: ["admin"], activo: true };

describe("Usuarios y roles", () => {
  beforeEach(() => vi.clearAllMocks());

  it("muestra el correo cuando el usuario no tiene nombre y le asigna el rol tutor", async () => {
    const f = servidorFalso({
      "GET /api/v1/academic/usuarios": () => [200, pagina([admin, sinNombre])],
      "PUT /api/v1/academic/usuarios/u-2/roles": () => [200, { ...sinNombre, roles: ["tutor"] }],
    });
    renderConQuery(<Usuarios />);
    const tabla = await screen.findByRole("table", { name: "Usuarios" });
    expect(tabla).toHaveTextContent("luis+tutor@demo.ec");
    await userEvent.click(within(tabla).getByRole("button", { name: "Cambiar roles de luis+tutor@demo.ec" }));
    const d = screen.getByRole("dialog");
    await userEvent.click(within(d).getByRole("checkbox", { name: /Postulante/ }));
    expect(within(d).getByRole("button", { name: "Guardar" })).toBeDisabled();
    await userEvent.click(within(d).getByRole("checkbox", { name: /Tutor/ }));
    await userEvent.click(within(d).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const put = f.mock.calls.find((c) => c[1]?.method === "PUT")!;
    expect(JSON.parse(String(put[1]!.body))).toEqual({ roles: ["tutor"] });
  });

  it("no deja que el admin se quite su propio rol de administrador", async () => {
    servidorFalso({ "GET /api/v1/academic/usuarios": () => [200, pagina([admin])] });
    renderConQuery(<Usuarios />);
    await userEvent.click(await screen.findByRole("button", { name: "Cambiar roles de Katty Admin" }));
    expect(within(screen.getByRole("dialog")).getByRole("checkbox", { name: /Administrador/ })).toBeDisabled();
  });
});
