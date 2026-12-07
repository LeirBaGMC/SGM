import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { renderConQuery, servidorFalso } from "@/test/render";

vi.mock("react-oidc-context", () => ({
  useAuth: () => ({ isAuthenticated: true, user: { access_token: "t", profile: { sub: "u-ana" } }, signinRedirect: vi.fn() }),
}));
vi.mock("@/shared/auth/useSesion", () => ({ useSesion: () => ({ sub: "u-ana", roles: ["postulante"], autenticado: true }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { toast } = await import("sonner");
const { Inscripcion, Perfil } = await import("./index");

const pagina = (items: unknown[]) => ({ items, total: items.length, page: 1, size: 100 });
const cuerpo = (f: ReturnType<typeof servidorFalso>, metodo: string, ruta: string) =>
  JSON.parse(String(f.mock.calls.find((c) => c[1]?.method === metodo && String(c[0]).includes(ruta))![1]!.body));
const render = (ui: React.ReactElement) => renderConQuery(<MemoryRouter>{ui}</MemoryRouter>);

const usuario = { id: "u-ana", email: "ana@demo.ec", nombres: "Ana", apellidos: "", roles: ["postulante"], activo: true, perfilCompleto: false };
const sinConsentimiento = { vigente: false, requiereAceptacion: true, version: null };
const conConsentimiento = { vigente: true, requiereAceptacion: false, version: "demo-1", aceptadoEn: "2026-12-06T15:00:00Z" };

describe("Perfil", () => {
  beforeEach(() => vi.clearAllMocks());

  it("pide el consentimiento antes de dejar guardar el perfil", async () => {
    let consentimiento: object = sinConsentimiento;
    const f = servidorFalso({
      "GET /api/v1/academic/me": () => [200, { usuario, perfil: null, consentimiento }],
      "GET /api/v1/academic/consentimiento/vigente": () => [200, { version: "demo-1", texto: "Autorizo el tratamiento.", vigenteDesde: "2026-12-01T00:00:00Z" }],
      "POST /api/v1/academic/me/consentimiento": () => {
        consentimiento = conConsentimiento;
        return [201, conConsentimiento];
      },
    });
    render(<Perfil />);
    expect(await screen.findByText("Autorizo el tratamiento.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
    const aceptar = screen.getByRole("button", { name: "Aceptar" });
    expect(aceptar).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: /autorizo el tratamiento/i }));
    await userEvent.click(aceptar);
    await waitFor(() => expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled());
    expect(cuerpo(f, "POST", "/me/consentimiento")).toEqual({ version: "demo-1" });
    expect(screen.getByRole("button", { name: "Retirar consentimiento" })).toBeInTheDocument();
  });

  it("valida la cédula y no envía los campos vacíos", async () => {
    const f = servidorFalso({
      "GET /api/v1/academic/me": () => [200, { usuario, perfil: null, consentimiento: conConsentimiento }],
      "PUT /api/v1/academic/me/perfil": () => [200, { usuario, perfil: null, consentimiento: conConsentimiento }],
    });
    render(<Perfil />);
    await userEvent.type(await screen.findByLabelText(/Apellidos/), "Pérez");
    await userEvent.type(screen.getByLabelText(/Número de identificación/), "1710034066");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("La cédula no es válida: revisa los 10 dígitos.")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText(/Número de identificación/));
    await userEvent.type(screen.getByLabelText(/Número de identificación/), "1710034065");
    await userEvent.type(screen.getByLabelText(/Años de experiencia/), "3");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Perfil guardado."));
    expect(cuerpo(f, "PUT", "/me/perfil")).toEqual({
      nombres: "Ana",
      apellidos: "Pérez",
      perfil: { tipoIdentificacion: "CEDULA", numeroIdentificacion: "1710034065", aniosExperiencia: 3 },
    });
  });
});

describe("Inscripción", () => {
  beforeEach(() => vi.clearAllMocks());

  const abierto = {
    programaId: "p-1",
    nombre: "Maestría en Software",
    convocatoriaId: "cv-1",
    convocatoriaNombre: "Prueba",
    fechaCierre: "2027-01-07T04:59:59Z",
    cuposDisponibles: 30,
  };
  const curso = { id: "c-1", convocatoriaId: "cv-1", nombre: "Fundamentos", descripcion: null, fechaInicio: "2026-12-06T05:00:00Z", fechaLimite: "2027-02-01T04:59:59Z", estado: "PUBLICADO", sumaPonderaciones: 100 };
  const postulacion = (asignacion: unknown) => ({ id: "po-1", postulanteId: "u-ana", programaId: "p-1", programaNombre: "Maestría en Software", creadaEn: "2026-12-06T15:00:00Z", asignacion });
  const asignacion = { id: "as-1", postulacionId: "po-1", postulanteId: "u-ana", cursoId: "c-1", tutorId: "t-1", asignadoEn: "", inscripcionId: null };

  it("elige un programa con convocatoria abierta", async () => {
    const f = servidorFalso({
      "GET /api/v1/academic/me": () => [200, { usuario, perfil: null, consentimiento: sinConsentimiento }],
      "GET /api/v1/academic/me/postulaciones": () => [200, pagina([])],
      "GET /api/v1/academic/programas/con-convocatoria-abierta": () => [200, pagina([abierto])],
      "POST /api/v1/academic/me/postulaciones": () => [201, postulacion(null)],
    });
    render(<Inscripcion />);
    expect(await screen.findByRole("heading", { name: "Elige el programa al que aspiras" })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Elegir este programa" }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "Elegir programa" })).getByRole("button", { name: "Elegir" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(cuerpo(f, "POST", "/me/postulaciones")).toEqual({ programaId: "p-1" });
  });

  it("sin asignación avisa que espera al coordinador y no repite el programa elegido", async () => {
    servidorFalso({
      "GET /api/v1/academic/me": () => [200, { usuario, perfil: null, consentimiento: sinConsentimiento }],
      "GET /api/v1/academic/me/postulaciones": () => [200, pagina([postulacion(null)])],
      "GET /api/v1/academic/programas/con-convocatoria-abierta": () => [200, pagina([abierto])],
    });
    render(<Inscripcion />);
    expect(await screen.findByText("Tu coordinador te asignará un curso y un tutor.")).toBeInTheDocument();
    expect(await screen.findByText("No hay otros programas con convocatoria abierta.")).toBeInTheDocument();
  });

  it("con curso asignado exige perfil y consentimiento, y luego inscribe", async () => {
    let completo = false;
    const f = servidorFalso({
      "GET /api/v1/academic/me": () => [
        200,
        completo
          ? { usuario: { ...usuario, apellidos: "Pérez", perfilCompleto: true }, perfil: { tipoIdentificacion: "CEDULA", numeroIdentificacion: "1710034065" }, consentimiento: conConsentimiento }
          : { usuario, perfil: null, consentimiento: sinConsentimiento },
      ],
      "GET /api/v1/academic/me/postulaciones": () => [200, pagina([postulacion(asignacion)])],
      "GET /api/v1/academic/programas/con-convocatoria-abierta": () => [200, pagina([])],
      "GET /api/v1/academic/cursos/c-1": () => [200, curso],
      "POST /api/v1/academic/me/inscripciones": () => [201, {}],
    });
    const { unmount } = render(<Inscripcion />);
    expect(await screen.findByText("Fundamentos")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Inscribirme" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Completar en mi perfil" })).toHaveAttribute("href", "/postulante/perfil");
    unmount();

    completo = true;
    render(<Inscripcion />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Inscribirme" })).toBeEnabled());
    await userEvent.click(screen.getByRole("button", { name: "Inscribirme" }));
    const d = screen.getByRole("dialog", { name: "Inscribirme" });
    expect(d).toHaveTextContent("Fundamentos");
    expect(d).toHaveTextContent("31/01/2027");
    await userEvent.click(within(d).getByRole("button", { name: "Inscribirme" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(cuerpo(f, "POST", "/me/inscripciones")).toEqual({ asignacionId: "as-1" });
  });
});
