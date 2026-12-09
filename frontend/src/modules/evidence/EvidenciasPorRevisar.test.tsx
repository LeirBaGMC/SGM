import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderConQuery, servidorFalso } from "@/test/render";

import { tokenFalso } from "@/test/token";

const auth = vi.hoisted(() => ({ token: "t" }));
vi.mock("react-oidc-context", () => ({ useAuth: () => ({ user: { access_token: auth.token }, signinRedirect: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { toast } = await import("sonner");
const { EvidenciasPorRevisar, textoEspera } = await import("./EvidenciasPorRevisar");

const pagina = (items: unknown[]) => ({ items, total: items.length, page: 1, size: 100 });
const item = (id: string, postulante: string, actividad: string, cursoId: string, cursoNombre: string, dias: number, cargadaEn: string) => ({
  evidenciaId: id,
  inscripcionId: `i-${id}`,
  actividadId: `a-${id}`,
  actividadNombre: actividad,
  postulanteId: `p-${id}`,
  postulanteNombre: postulante,
  cursoId,
  cursoNombre,
  version: 1,
  cargadaEn,
  diasEsperando: dias,
});
const bandeja = [
  item("e-2", "Ana Pérez", "Proyecto final", "c-2", "Bases de datos", 0, "2026-12-06T15:00:00Z"),
  item("e-1", "Alex Carrion", "Certificado AWS", "c-1", "Fundamentos de programación", 4, "2026-12-02T15:00:00Z"),
];
const detalle = {
  id: "e-1",
  inscripcionId: "i-e-1",
  actividadId: "a-e-1",
  version: 1,
  estado: "EN_REVISION",
  comentarioPostulante: "Adjunto el certificado",
  archivo: { nombreOriginal: "certificado.pdf", tipoMime: "application/pdf", tamanioBytes: 2048 },
  cargadaEn: "2026-12-02T15:00:00Z",
};

describe("Evidencias por revisar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.token = "t";
  });

  it("el coordinador ve las evidencias de sus programas con nombres de academic", async () => {
    auth.token = tokenFalso({ "cognito:groups": ["coordinador"] });
    const sinNombres = { ...bandeja[1], postulanteNombre: undefined, cursoNombre: undefined };
    const pedidas: string[] = [];
    servidorFalso({
      "GET /api/v1/evidence/tutor/evidencias-por-revisar": () => [200, pagina([sinNombres])],
      "GET /api/v1/academic/inscripciones": () => [
        200,
        pagina([{ id: "i-e-1", postulanteId: "p-e-1", cursoId: "c-1", programaId: "pr-1", estado: "ACTIVA" }]),
      ],
      "GET /api/v1/academic/cursos/c-1": () => [200, { id: "c-1", nombre: "Fundamentos de programación" }],
      "GET /api/v1/academic/programas/pr-1/postulaciones": () => [
        200,
        pagina([{ postulanteId: "p-e-1", postulante: { nombres: "Alex", apellidos: "Carrion" } }]),
      ],
      "GET /api/v1/followup/tutor/postulantes": () => {
        pedidas.push("followup");
        return [403, {}];
      },
    });
    renderConQuery(<EvidenciasPorRevisar />);
    const tabla = await screen.findByRole("table", { name: "Evidencias por revisar" });
    expect(await within(tabla).findByText("Alex Carrion")).toBeInTheDocument();
    expect(within(tabla).getByText("Fundamentos de programación")).toBeInTheDocument();
    expect(pedidas).toEqual([]);
  });

  it("lista primero la más antigua, resalta la espera y filtra por curso", async () => {
    servidorFalso({ "GET /api/v1/evidence/tutor/evidencias-por-revisar": () => [200, pagina(bandeja)] });
    renderConQuery(<EvidenciasPorRevisar />);
    const tabla = await screen.findByRole("table", { name: "Evidencias por revisar" });
    const filas = within(tabla).getAllByRole("row");
    expect(filas[1]).toHaveTextContent("Alex Carrion");
    expect(filas[1]).toHaveTextContent("Hace 4 días");
    expect(filas[2]).toHaveTextContent("Ana Pérez");
    await userEvent.selectOptions(screen.getByLabelText("Curso"), "c-2");
    expect(within(tabla).getAllByRole("row")).toHaveLength(2);
    expect(within(tabla).queryByText("Alex Carrion")).not.toBeInTheDocument();
  });

  it("rechazar exige observación y la envía", async () => {
    let cuerpo: unknown;
    servidorFalso({
      "GET /api/v1/evidence/tutor/evidencias-por-revisar": () => [200, pagina(bandeja)],
      "GET /api/v1/evidence/evidencias/e-1": () => [200, detalle],
      "POST /api/v1/evidence/evidencias/e-1/rechazo": (b) => {
        cuerpo = b;
        return [200, { ...detalle, estado: "RECHAZADA" }];
      },
    });
    renderConQuery(<EvidenciasPorRevisar />);
    await userEvent.click(await screen.findByRole("button", { name: "Revisar Certificado AWS de Alex Carrion" }));
    const d = screen.getByRole("dialog");
    expect(await within(d).findByText("Adjunto el certificado")).toBeInTheDocument();
    expect(within(d).getByText("certificado.pdf")).toBeInTheDocument();
    await userEvent.click(within(d).getByRole("button", { name: "Rechazar" }));
    expect(within(d).getByRole("alert")).toHaveTextContent("Escribe qué debe corregir");
    expect(cuerpo).toBeUndefined();
    await userEvent.type(within(d).getByLabelText("Observación"), "El certificado está borroso");
    await userEvent.click(within(d).getByRole("button", { name: "Rechazar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Evidencia rechazada. El postulante verá tu observación."));
    expect(cuerpo).toEqual({ observacion: "El certificado está borroso" });
  });

  it("aprueba sin observación", async () => {
    let cuerpo: unknown;
    servidorFalso({
      "GET /api/v1/evidence/tutor/evidencias-por-revisar": () => [200, pagina(bandeja)],
      "GET /api/v1/evidence/evidencias/e-1": () => [200, detalle],
      "POST /api/v1/evidence/evidencias/e-1/aprobacion": (b) => {
        cuerpo = b;
        return [200, { ...detalle, estado: "APROBADA" }];
      },
    });
    renderConQuery(<EvidenciasPorRevisar />);
    await userEvent.click(await screen.findByRole("button", { name: "Revisar Certificado AWS de Alex Carrion" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Aprobar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(cuerpo).toEqual({});
  });

  it("completa nombres con los postulantes del tutor cuando evidence no los trae", async () => {
    auth.token = tokenFalso({ "cognito:groups": ["tutor"] });
    const sinNombres = { ...bandeja[1], postulanteNombre: undefined, cursoNombre: undefined };
    servidorFalso({
      "GET /api/v1/evidence/tutor/evidencias-por-revisar": () => [200, pagina([sinNombres])],
      "GET /api/v1/followup/tutor/postulantes": () => [
        200,
        pagina([{ inscripcionId: "i-e-1", postulanteId: "p-e-1", postulanteNombre: "Alex Carrion", cursoNombre: "Fundamentos de programación" }]),
      ],
    });
    renderConQuery(<EvidenciasPorRevisar />);
    const tabla = await screen.findByRole("table", { name: "Evidencias por revisar" });
    expect(await within(tabla).findByText("Alex Carrion")).toBeInTheDocument();
    expect(within(tabla).getByText("Fundamentos de programación")).toBeInTheDocument();
  });

  it("bandeja vacía", async () => {
    servidorFalso({ "GET /api/v1/evidence/tutor/evidencias-por-revisar": () => [200, pagina([])] });
    renderConQuery(<EvidenciasPorRevisar />);
    expect(await screen.findByText("No tienes evidencias pendientes de revisión.")).toBeInTheDocument();
  });

  it("texto de espera", () => {
    expect(textoEspera(0)).toBe("Hoy");
    expect(textoEspera(1)).toBe("Hace 1 día");
    expect(textoEspera(5)).toBe("Hace 5 días");
  });
});
