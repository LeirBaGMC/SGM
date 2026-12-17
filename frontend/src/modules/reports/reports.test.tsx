import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { renderConQuery } from "@/test/render";
import { nombreDeArchivo } from "@/shared/api/cliente";

vi.mock("react-oidc-context", () => ({ useAuth: () => ({ user: { access_token: "t" }, signinRedirect: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { toast } = await import("sonner");
const { Dashboard, porcentaje } = await import("./Dashboard");
const { Reportes } = await import("./Reportes");

const pagina = (items: unknown[]) => ({ items, total: items.length, page: 1, size: 100 });
const dashboard = {
  generadoEn: "2026-12-07T15:00:00Z",
  totalPostulantes: 20,
  cursosActivos: 3,
  postulantesAprobados: 5,
  postulantesEnRiesgo: { alto: 2, medio: 4 },
  porcentajeCumplimiento: 61.4,
  actividadesPendientes: 17,
  seguimientosRealizados: 9,
  seguimientosSinRespuesta: 1,
};

/** fetch falso que también responde archivos (Blob) con Content-Disposition. */
function servidor(rutas: Record<string, (url: URL) => Response>) {
  const f = vi.fn(async (entrada: string) => {
    const url = new URL(entrada, "http://localhost");
    const h = rutas[url.pathname];
    return h ? h(url) : new Response(JSON.stringify({ detail: `Sin ruta: ${url.pathname}` }), { status: 404 });
  });
  vi.stubGlobal("fetch", f);
  return f;
}
const json = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200 });

const academic = {
  "/api/v1/academic/programas": () => json(pagina([{ id: "p-1", nombre: "Maestría en Software", activo: true }])),
  "/api/v1/academic/programas/p-1/convocatorias": () => json(pagina([{ id: "v-1", nombre: "2027-I", programaId: "p-1" }])),
  "/api/v1/academic/convocatorias/v-1/cursos": () => json(pagina([{ id: "c-1", nombre: "Fundamentos", convocatoriaId: "v-1" }])),
  "/api/v1/academic/programas/p-1/postulaciones": () =>
    json(
      pagina([
        { id: "po-1", postulanteId: "u-2", postulante: { id: "u-2", nombres: "Alex", apellidos: "Carrión", email: "a@x.ec" }, programaId: "p-1", creadaEn: "", asignacion: null },
      ]),
    ),
};

describe("Dashboard", () => {
  beforeEach(() => vi.clearAllMocks());

  it("muestra los 8 indicadores y filtra por programa, convocatoria y curso", async () => {
    const f = servidor({ ...academic, "/api/v1/reports/dashboard": () => json(dashboard) });
    renderConQuery(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    );
    const resumen = await screen.findByRole("region", { name: "Resumen" });
    expect(within(resumen).getByText("Postulantes activos").parentElement?.parentElement).toHaveTextContent("20");
    expect(within(resumen).getByText("25 % de los postulantes activos")).toBeInTheDocument();
    expect(within(resumen).getByRole("meter", { name: "Cumplimiento promedio" })).toHaveAttribute("aria-valuenow", "61");
    const atencion = screen.getByRole("region", { name: "Atención" });
    expect(within(atencion).getByText("Riesgo alto").parentElement?.parentElement).toHaveTextContent("2");
    expect(within(atencion).getByText("1 sin respuesta después de 72 h")).toBeInTheDocument();

    expect(screen.getByLabelText("Convocatoria")).toBeDisabled();
    await userEvent.selectOptions(screen.getByLabelText("Programa"), await screen.findByRole("option", { name: "Maestría en Software" }));
    await userEvent.selectOptions(screen.getByLabelText("Convocatoria"), await screen.findByRole("option", { name: "2027-I" }));
    await userEvent.selectOptions(screen.getByLabelText("Curso"), await screen.findByRole("option", { name: "Fundamentos" }));
    await userEvent.type(screen.getByLabelText("Desde"), "2026-12-01");

    await waitFor(() => {
      const ultima = new URL(String(f.mock.calls.filter((c) => String(c[0]).includes("/reports/dashboard")).at(-1)?.[0]), "http://localhost");
      expect(ultima.searchParams.get("programaId")).toBe("p-1");
      expect(ultima.searchParams.get("convocatoriaId")).toBe("v-1");
      expect(ultima.searchParams.get("cursoId")).toBe("c-1");
      expect(ultima.searchParams.get("desde")).toBe("2026-12-01T00:00:00-05:00");
    });

    // Cambiar el programa limpia convocatoria y curso.
    await userEvent.selectOptions(screen.getByLabelText("Programa"), "");
    expect(screen.getByLabelText("Convocatoria")).toHaveValue("");
    expect(screen.getByLabelText("Curso")).toBeDisabled();
  });

  it("porcentaje no divide entre cero", () => {
    expect(porcentaje(5, 20)).toBe(25);
    expect(porcentaje(3, 0)).toBe(0);
  });
});

describe("Reportes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
  });

  it("descarga la matriz en Excel con los filtros y el nombre del servidor", async () => {
    const pedidas: URL[] = [];
    const clic = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("matriz-sgm.xlsx");
    });
    servidor({
      ...academic,
      "/api/v1/reports/reportes/matriz": (url) => {
        pedidas.push(url);
        return new Response("x", { status: 200, headers: { "Content-Disposition": 'attachment; filename="matriz-sgm.xlsx"' } });
      },
    });
    renderConQuery(<Reportes />);
    await userEvent.selectOptions(screen.getByLabelText("Programa"), await screen.findByRole("option", { name: "Maestría en Software" }));
    await userEvent.type(screen.getByLabelText("Desde"), "2026-12-01");
    const matriz = screen.getByRole("heading", { name: "Matriz consolidada" }).parentElement!;
    await userEvent.click(within(matriz).getByRole("button", { name: "Excel" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Reporte descargado."));
    expect(clic).toHaveBeenCalled();
    expect(pedidas[0].searchParams.get("formato")).toBe("xlsx");
    expect(pedidas[0].searchParams.get("programaId")).toBe("p-1");
    // La matriz no usa el periodo.
    expect(pedidas[0].searchParams.has("desde")).toBe(false);
    clic.mockRestore();
  });

  it("el reporte individual pide primero programa y postulante", async () => {
    const pedidas: string[] = [];
    const clic = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    servidor({
      ...academic,
      "/api/v1/academic/programas/p-1/postulaciones": (url) => {
        if (url.searchParams.get("page") === "1") return json({ items: [], page: 1, size: 100, total: 101 });
        return academic["/api/v1/academic/programas/p-1/postulaciones"]();
      },
      "/api/v1/reports/reportes/individual/u-2": (url) => {
        pedidas.push(url.pathname);
        return new Response("%PDF", { status: 200 });
      },
    });
    renderConQuery(<Reportes />);
    const individual = screen.getByRole("heading", { name: "Reporte individual" }).parentElement!;
    expect(within(individual).getByLabelText("Postulante")).toBeDisabled();
    expect(within(individual).getByRole("button", { name: "PDF" })).toBeDisabled();

    await userEvent.selectOptions(screen.getByLabelText("Programa"), await screen.findByRole("option", { name: "Maestría en Software" }));
    const alex = await within(individual).findByRole("option", { name: /Alex Carrión/ });
    await userEvent.type(within(individual).getByRole("searchbox"), "carrion");
    await userEvent.selectOptions(within(individual).getByLabelText("Postulante"), alex);
    await userEvent.click(within(individual).getByRole("button", { name: "PDF" }));
    await waitFor(() => expect(pedidas).toEqual(["/api/v1/reports/reportes/individual/u-2"]));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Reporte descargado."));
    clic.mockRestore();
  });

  it("muestra el error del servidor si la descarga falla", async () => {
    servidor({
      ...academic,
      "/api/v1/reports/reportes/trazabilidad": () => new Response(JSON.stringify({ detail: "No tienes permiso." }), { status: 403 }),
    });
    renderConQuery(<Reportes />);
    const traza = screen.getByRole("heading", { name: "Trazabilidad de seguimientos" }).parentElement!;
    await userEvent.click(within(traza).getByRole("button", { name: "PDF" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No tienes permiso."));
  });
});

describe("nombreDeArchivo", () => {
  it("lee filename, filename* y usa el respaldo", () => {
    expect(nombreDeArchivo('attachment; filename="matriz.pdf"', "r.pdf")).toBe("matriz.pdf");
    expect(nombreDeArchivo("attachment; filename*=UTF-8''reporte%20Alex%20Carri%C3%B3n.pdf", "r.pdf")).toBe("reporte Alex Carrión.pdf");
    expect(nombreDeArchivo(null, "r.pdf")).toBe("r.pdf");
  });
});
