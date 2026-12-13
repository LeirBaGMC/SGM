import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { renderConQuery, servidorFalso } from "@/test/render";

vi.mock("react-oidc-context", () => ({ useAuth: () => ({ user: { access_token: "t" }, signinRedirect: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { toast } = await import("sonner");
const { MisActividades } = await import("./MisActividades");
const { MiAvance } = await import("@/modules/followup/MiAvance");

const pagina = (items: unknown[]) => ({ items, total: items.length, page: 1, size: 100 });
const render = (ui: React.ReactElement) => renderConQuery(<MemoryRouter>{ui}</MemoryRouter>);

const avance = {
  inscripcionId: "i-1",
  cursoId: "c-1",
  cursoNombre: "Fundamentos de programación",
  programaNombre: "Maestría en Software",
  avance: 40,
  avanceEsperado: 55,
  brecha: 15,
  diasRestantes: 12,
  fechaLimiteEfectiva: "2027-02-01T04:59:59Z",
  estadoProceso: "EN_CURSO",
  aprobado: false,
  actividadesTotal: 2,
  actividadesAprobadas: 1,
  calculadoEn: "2026-12-06T20:00:00Z",
};
const act = (id: string, nombre: string, tipo: string, orden: number) => ({
  id,
  cursoId: "c-1",
  tipo,
  nombre,
  descripcion: null,
  obligatoria: true,
  ponderacion: 50,
  fechaLimite: "2027-01-15T04:59:59Z",
  orden,
});
const evidencia = (actividadId: string, estado: string, extra = {}) => ({
  id: `e-${actividadId}`,
  inscripcionId: "i-1",
  actividadId,
  version: 1,
  estado,
  archivo: { nombreOriginal: "x.pdf", tipoMime: "application/pdf", tamanioBytes: 1000 },
  cargadaEn: "2026-12-06T20:00:00Z",
  ...extra,
});

describe("Mis actividades", () => {
  beforeEach(() => vi.clearAllMocks());

  const rutas = (evidencias: unknown[]) => ({
    "GET /api/v1/followup/me/avances": () => [200, pagina([avance])] as [number, unknown],
    "GET /api/v1/academic/cursos/c-1/actividades": () =>
      [200, { items: [act("a-2", "Proyecto final", "PROYECTO", 2), act("a-1", "Certificado AWS", "CERTIFICADO", 1)], sumaPonderaciones: 100 }] as [number, unknown],
    "GET /api/v1/evidence/inscripciones/i-1/evidencias": (_b: unknown, url: URL) => {
      expect(url.searchParams.get("soloUltima")).toBe("true");
      return [200, pagina(evidencias)] as [number, unknown];
    },
  });

  it("cruza actividades con la última evidencia y muestra la observación del rechazo", async () => {
    servidorFalso(rutas([evidencia("a-1", "RECHAZADA", { observacion: "El certificado está borroso" })]));
    render(<MisActividades />);
    const tabla = await screen.findByRole("table", { name: "Mis actividades" });
    const filas = within(tabla).getAllByRole("row");
    expect(filas[1]).toHaveTextContent("Certificado AWS");
    expect(filas[1]).toHaveTextContent("Rechazada");
    expect(filas[1]).toHaveTextContent("El certificado está borroso");
    expect(filas[2]).toHaveTextContent("Sin entregar");
    expect(within(tabla).getByRole("button", { name: "Volver a subir evidencia de Certificado AWS" })).toBeInTheDocument();
    expect(within(tabla).getByRole("button", { name: "Subir evidencia de Proyecto final" })).toBeInTheDocument();
  });

  it("no deja subir otra versión mientras está en revisión o aprobada", async () => {
    servidorFalso(rutas([evidencia("a-1", "APROBADA"), evidencia("a-2", "EN_REVISION")]));
    render(<MisActividades />);
    const tabla = await screen.findByRole("table", { name: "Mis actividades" });
    expect(within(tabla).queryByRole("button", { name: /Subir/ })).not.toBeInTheDocument();
    expect(within(tabla).getAllByRole("button", { name: /Ver archivo/ })).toHaveLength(2);
  });

  it("valida el archivo y lo envía como multipart", async () => {
    let enviado: FormData | undefined;
    servidorFalso({
      ...rutas([]),
      "POST /api/v1/evidence/inscripciones/i-1/actividades/a-1/evidencias": (b) => {
        enviado = b as FormData;
        return [201, evidencia("a-1", "EN_REVISION")];
      },
    });
    render(<MisActividades />);
    await userEvent.click(await screen.findByRole("button", { name: "Subir evidencia de Certificado AWS" }));
    const d = screen.getByRole("dialog");
    await userEvent.click(within(d).getByRole("button", { name: "Enviar" }));
    expect(within(d).getByRole("alert")).toHaveTextContent("Elige un archivo.");
    const entrada = within(d).getByLabelText(/Archivo/);
    await userEvent.upload(entrada, new File(["%PDF-1.7"], "certificado.zip"), { applyAccept: false });
    expect(within(d).getByRole("alert")).toHaveTextContent("El archivo debe ser PDF de hasta 10 MB.");
    const pdf = new File(["%PDF-1.7"], "certificado.pdf", { type: "application/pdf" });
    await userEvent.upload(entrada, pdf);
    await userEvent.type(within(d).getByLabelText("Comentario para tu tutor"), "Adjunto el certificado");
    await userEvent.click(within(d).getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Evidencia enviada. Tu tutor la revisará."));
    expect(enviado?.get("archivo")).toBeInstanceOf(File);
    expect((enviado?.get("archivo") as File).name).toBe("certificado.pdf");
    expect(enviado?.get("comentario")).toBe("Adjunto el certificado");
  });

  it("conserva el comentario y muestra junto al archivo el rechazo del servidor", async () => {
    servidorFalso({
      ...rutas([]),
      "POST /api/v1/evidence/inscripciones/i-1/actividades/a-1/evidencias": () =>
        [422, { code: "ARCHIVO_INVALIDO", detail: "El archivo no es un PDF válido." }],
    });
    render(<MisActividades />);
    await userEvent.click(await screen.findByRole("button", { name: "Subir evidencia de Certificado AWS" }));
    const dialogo = within(screen.getByRole("dialog"));
    const input = dialogo.getByLabelText(/Archivo/);
    const comentario = dialogo.getByLabelText("Comentario para tu tutor");
    await userEvent.upload(input, new File(["texto"], "invalido.pdf", { type: "application/pdf" }));
    await userEvent.type(comentario, "Comentario de prueba");
    await userEvent.click(dialogo.getByRole("button", { name: "Enviar" }));
    expect(await dialogo.findByRole("alert")).toHaveTextContent("El archivo no es un PDF válido.");
    expect(input).toHaveAttribute("aria-invalid", "true");
    await userEvent.upload(input, new File(["%PDF-1.7"], "valido.pdf", { type: "application/pdf" }));
    expect(dialogo.queryByRole("alert")).not.toBeInTheDocument();
    expect(comentario).toHaveValue("Comentario de prueba");
  });

  it("espera la inscripción recién creada sin mostrar un curso anterior", async () => {
    let consultado = false;
    const anterior = { ...avance, inscripcionId: "i-anterior", cursoId: "c-anterior" };
    servidorFalso({
      ...rutas([]),
      "GET /api/v1/followup/me/avances": () => {
        if (consultado) return [200, pagina([anterior, avance])];
        consultado = true;
        return [200, pagina([anterior])];
      },
    });
    renderConQuery(
      <MemoryRouter initialEntries={["/postulante/actividades?inscripcion=i-1"]}>
        <MisActividades />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Estamos preparando las actividades/)).toBeInTheDocument();
    expect(await screen.findByText("Certificado AWS", {}, { timeout: 4000 })).toBeInTheDocument();
  });

  it("sin inscripciones invita a inscribirse", async () => {
    servidorFalso({ "GET /api/v1/followup/me/avances": () => [200, pagina([])] });
    render(<MisActividades />);
    expect(await screen.findByRole("link", { name: "Ir a Inscripción" })).toHaveAttribute("href", "/postulante/inscripcion");
  });
});

describe("Mi avance", () => {
  beforeEach(() => vi.clearAllMocks());

  it("muestra avance, esperado, plazo y ritmo sin pedir el semáforo", async () => {
    servidorFalso({
      "GET /api/v1/followup/me/avances": () => [200, pagina([avance])],
      "GET /api/v1/followup/inscripciones/i-1/riesgo": () => {
        throw new Error("El postulante no debe pedir el semáforo");
      },
    });
    render(<MiAvance />);
    expect(await screen.findByText("Fundamentos de programación")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    expect(screen.getByText("Esperado hoy: 55%")).toBeInTheDocument();
    expect(screen.getByText(/Faltan 12 días/)).toHaveTextContent("31/01/2027");
    expect(screen.getByText("15 puntos bajo lo esperado")).toBeInTheDocument();
    expect(screen.getByText("1 de 2")).toBeInTheDocument();
  });
});

describe("textoDias", () => {
  it("dice cuánto falta o cuánto pasó", async () => {
    const { textoDias } = await import("@/modules/followup/MiAvance");
    expect(textoDias(5)).toBe("Faltan 5 días");
    expect(textoDias(1)).toBe("Falta 1 día");
    expect(textoDias(0)).toBe("Vence hoy");
    expect(textoDias(-1)).toBe("Venció hace 1 día");
    expect(textoDias(-4)).toBe("Venció hace 4 días");
  });

  it("ritmo frente a lo esperado", async () => {
    const { textoRitmo } = await import("@/modules/followup/MiAvance");
    expect(textoRitmo(0)).toBe("Vas al día");
    expect(textoRitmo(-3)).toBe("Vas al día");
    expect(textoRitmo(1)).toBe("1 punto bajo lo esperado");
  });
});
