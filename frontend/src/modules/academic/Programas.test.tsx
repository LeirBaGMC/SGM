import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderConQuery, servidorFalso } from "@/test/render";

vi.mock("react-oidc-context", () => ({ useAuth: () => ({ user: { access_token: "t" }, signinRedirect: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { toast } = await import("sonner");
const { Programas } = await import("./Programas");

const ana = { id: "11111111-1111-4111-8111-111111111111", nombres: "Ana", apellidos: "Coord", email: "ana@demo.ec" };
const luis = { id: "22222222-2222-4222-8222-222222222222", nombres: "Luis", apellidos: "Coord", email: "luis@demo.ec" };
const programa = { id: "p-1", nombre: "Maestría en Software", descripcion: "Preparatorio", activo: true, coordinadores: [ana] };
const pagina = (items: unknown[]) => ({ items, total: items.length, page: 1, size: 20 });

describe("Programas", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lista programas con sus coordinadores y el estado vacío", async () => {
    servidorFalso({ "GET /api/v1/academic/programas": () => [200, pagina([programa])] });
    renderConQuery(<Programas />);
    const tabla = await screen.findByRole("table", { name: "Programas" });
    expect(tabla).toHaveTextContent("Maestría en Software");
    expect(tabla).toHaveTextContent("Ana Coord");
  });

  it("crea un programa validando el nombre", async () => {
    const f = servidorFalso({
      "GET /api/v1/academic/programas": () => [200, pagina([])],
      "POST /api/v1/academic/programas": (b) => [201, { id: "p-2", activo: true, ...(b as object) }],
    });
    renderConQuery(<Programas />);
    await screen.findByText(/Todavía no hay programas/);
    await userEvent.click(screen.getByRole("button", { name: "Agregar programa" }));
    const dialogo = screen.getByRole("dialog", { name: "Nuevo programa" });
    await userEvent.type(within(dialogo).getByLabelText(/Nombre/), "MS");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Guardar" }));
    expect(await within(dialogo).findByText("Mínimo 3 caracteres.")).toBeInTheDocument();
    await userEvent.type(within(dialogo).getByLabelText(/Nombre/), "c Datos");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Programa "MSc Datos" guardado.'));
    const post = f.mock.calls.find((c) => c[1]?.method === "POST")!;
    expect(JSON.parse(String(post[1]!.body))).toEqual({ nombre: "MSc Datos", descripcion: "" });
  });

  it("reemplaza los coordinadores con los marcados", async () => {
    const f = servidorFalso({
      "GET /api/v1/academic/programas": () => [200, pagina([programa])],
      "GET /api/v1/academic/usuarios": (_b, url) => {
        expect(url.searchParams.get("rol")).toBe("coordinador");
        return [200, pagina([ana, luis])];
      },
      "PUT /api/v1/academic/programas/p-1/coordinadores": () => [200, programa],
    });
    renderConQuery(<Programas />);
    await userEvent.click(await screen.findByRole("button", { name: "Coordinadores de Maestría en Software" }));
    const dialogo = screen.getByRole("dialog");
    const casillaAna = await within(dialogo).findByRole("checkbox", { name: /Ana Coord/ });
    expect(casillaAna).toBeChecked();
    await userEvent.click(casillaAna);
    await userEvent.click(within(dialogo).getByRole("checkbox", { name: /Luis Coord/ }));
    await userEvent.click(within(dialogo).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Coordinadores actualizados."));
    const put = f.mock.calls.find((c) => c[1]?.method === "PUT")!;
    expect(JSON.parse(String(put[1]!.body))).toEqual({ coordinadorIds: [luis.id] });
  });

  it("pide confirmación antes de desactivar", async () => {
    const f = servidorFalso({
      "GET /api/v1/academic/programas": () => [200, pagina([programa])],
      "PATCH /api/v1/academic/programas/p-1": (b) => [200, { ...programa, ...(b as object) }],
    });
    renderConQuery(<Programas />);
    await userEvent.click(await screen.findByRole("button", { name: "Desactivar Maestría en Software" }));
    const dialogo = screen.getByRole("dialog", { name: "Desactivar programa" });
    expect(f.mock.calls.some((c) => c[1]?.method === "PATCH")).toBe(false);
    await userEvent.click(within(dialogo).getByRole("button", { name: "Desactivar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Programa desactivado."));
    const patch = f.mock.calls.find((c) => c[1]?.method === "PATCH")!;
    expect(JSON.parse(String(patch[1]!.body))).toEqual({ activo: false });
  });

  it("si el backend rechaza, muestra el mensaje y deja el diálogo abierto", async () => {
    servidorFalso({
      "GET /api/v1/academic/programas": () => [200, pagina([programa])],
      "PATCH /api/v1/academic/programas/p-1": () => [409, { detail: "Ya existe un programa con ese nombre." }],
    });
    renderConQuery(<Programas />);
    await userEvent.click(await screen.findByRole("button", { name: "Editar Maestría en Software" }));
    const dialogo = screen.getByRole("dialog", { name: "Editar programa" });
    expect(within(dialogo).getByLabelText(/Nombre/)).toHaveValue("Maestría en Software");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Ya existe un programa con ese nombre."));
    expect(screen.getByRole("dialog", { name: "Editar programa" })).toBeInTheDocument();
  });
});
