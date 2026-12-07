import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderConQuery, servidorFalso } from "@/test/render";

vi.mock("react-oidc-context", () => ({ useAuth: () => ({ user: { access_token: "t" }, signinRedirect: vi.fn() }) }));
const { Bitacora, consultaBitacora } = await import("./Bitacora");
const { Historial } = await import("./Historial");
const { nombreEvento } = await import("./tipos");

const registro = (id: string, extra = {}) => ({
  id,
  eventId: `ev-${id}`,
  tipoEvento: "evidencia.aprobada.v1",
  actorId: "11111111-2222-3333-4444-555555555555",
  actorRol: "tutor",
  operacion: "APROBAR",
  recurso: "evidencia",
  recursoId: "aaaaaaaa-0000-0000-0000-000000000000",
  postulanteId: "p-1",
  resultado: "EXITO",
  ocurridoEn: "2026-12-07T15:30:00Z",
  correlationId: "c-1",
  detalle: { version: 2 },
  ...extra,
});

describe("Bitácora", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lista registros, filtra y muestra el detalle", async () => {
    const pedidos: URL[] = [];
    servidorFalso({
      "GET /api/v1/audit/bitacora": (_b, url) => {
        pedidos.push(url);
        return [200, { items: [registro("r-1"), registro("r-2", { actorId: "system", actorRol: null, resultado: "FALLO" })], page: 1, size: 20, total: 2 }];
      },
    });
    renderConQuery(<Bitacora />);
    const tabla = await screen.findByRole("table", { name: "Bitácora" });
    const filas = within(tabla).getAllByRole("row");
    expect(filas[1]).toHaveTextContent("07/12/2026 10:30");
    expect(filas[1]).toHaveTextContent("Evidencia aprobada");
    expect(filas[1]).toHaveTextContent("Tutor");
    expect(filas[1]).not.toHaveTextContent("evidencia.aprobada.v1");
    expect(filas[2]).toHaveTextContent("Sistema");
    expect(filas[2]).toHaveTextContent("Fallo");

    await userEvent.selectOptions(screen.getByLabelText("Operación"), "Aprobar");
    await waitFor(() => expect(pedidos.at(-1)?.searchParams.get("operacion")).toBe("APROBAR"));
    expect(pedidos.at(-1)?.searchParams.get("page")).toBe("1");

    await userEvent.click(within(filas[1]).getByRole("button", { name: "Ver detalle: Evidencia aprobada, 07/12/2026 10:30" }));
    const d = screen.getByRole("dialog");
    expect(d).toHaveTextContent("ev-r-1");
    expect(d).toHaveTextContent("version");
    expect(within(d).getByText("Datos técnicos (para soporte)")).toBeInTheDocument();
  });

  it("filtra por recursos y operaciones que audit sí registra", async () => {
    const pedidos: URL[] = [];
    servidorFalso({
      "GET /api/v1/audit/bitacora": (_b, url) => {
        pedidos.push(url);
        return [200, { items: [], page: 1, size: 20, total: 0 }];
      },
    });
    renderConQuery(<Bitacora />);
    await userEvent.selectOptions(screen.getByLabelText("Recurso"), "Riesgo");
    await userEvent.selectOptions(screen.getByLabelText("Operación"), "Responder");
    await waitFor(() => expect(pedidos.at(-1)?.searchParams.get("operacion")).toBe("RESPONDER"));
    expect(pedidos.at(-1)?.searchParams.get("entidad")).toBe("riesgo");
    expect(screen.queryByRole("option", { name: "notificacion" })).not.toBeInTheDocument();
  });

  it("da nombre legible a eventos conocidos y nuevos", () => {
    expect(nombreEvento("seguimiento.respondido.v1")).toBe("Seguimiento respondido");
    expect(nombreEvento("algo.nuevo.v2")).toBe("Algo nuevo");
  });

  it("convierte las fechas al día completo en hora de Ecuador", () => {
    const q = consultaBitacora({ page: 1, size: 20, entidad: "", operacion: "", resultado: "", desde: "2026-12-01", hasta: "2026-12-07" });
    expect(q.desde).toBe("2026-12-01T00:00:00-05:00");
    expect(q.hasta).toBe("2026-12-07T23:59:59-05:00");
  });
});

describe("Historial del postulante", () => {
  it("pide el historial de la inscripción del más reciente al más antiguo y carga más", async () => {
    const pedidos: URL[] = [];
    const evento = (id: string, extra = {}) => ({ id, fecha: "2026-12-07T15:30:00Z", tipo: "SEGUIMIENTO", tipoContacto: "LLAMADA", descripcion: `Evento ${id}`, actorNombre: "Ana Tutor", ...extra });
    servidorFalso({
      "GET /api/v1/audit/postulantes/p-1/historial": (_b, url) => {
        pedidos.push(url);
        return url.searchParams.get("page") === "1"
          ? [200, { items: [evento("h-1"), evento("h-2", { tipo: "CORREO", tipoContacto: null, actorNombre: null })], page: 1, size: 50, total: 51 }]
          : [200, { items: [evento("h-3", { tipo: "ENTREGA", tipoContacto: null })], page: 2, size: 50, total: 51 }];
      },
    });
    renderConQuery(<Historial postulanteId="p-1" inscripcionId="i-1" />);
    const lista = await screen.findByRole("list", { name: "Historial del postulante" });
    expect(within(lista).getAllByRole("listitem")[0]).toHaveTextContent("Seguimiento (Llamada)");
    expect(within(lista).getAllByRole("listitem")[0]).toHaveTextContent("Por Ana Tutor");
    expect(pedidos[0].searchParams.get("orden")).toBe("desc");
    expect(pedidos[0].searchParams.get("inscripcionId")).toBe("i-1");
    await userEvent.click(screen.getByRole("button", { name: "Ver más" }));
    expect(await screen.findByText("Evento h-3")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ver más" })).not.toBeInTheDocument();
  });
});
