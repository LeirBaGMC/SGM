import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { renderConQuery, servidorFalso } from "@/test/render";

vi.mock("react-oidc-context", () => ({ useAuth: () => ({ user: { access_token: "t" }, signinRedirect: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { toast } = await import("sonner");
const { MisPostulantes, FichaPostulante } = await import("./index");
const { cuerpoSeguimiento } = await import("./Seguimientos");

const pagina = (items: unknown[]) => ({ items, total: items.length, page: 1, size: 100 });
const fila = (id: string, nombre: string, riesgo: string, avance: number, extra = {}) => ({
  inscripcionId: id,
  postulanteId: `p-${id}`,
  postulanteNombre: nombre,
  programaNombre: "Maestría en Software",
  cursoId: "c-1",
  cursoNombre: "Fundamentos de programación",
  avance,
  brecha: 10,
  diasRestantes: 20,
  estadoProceso: "EN_CURSO",
  riesgo,
  motivos: [],
  ultimoSeguimiento: null,
  seguimientosSinRespuesta: 0,
  ...extra,
});
const lista = [
  fila("i-1", "Ana Pérez", "BAJO", 80),
  fila("i-2", "Alex Carrion", "ALTO", 10, { seguimientosSinRespuesta: 2, ultimoSeguimiento: "2026-12-05T15:00:00Z" }),
];

describe("Mis postulantes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("ordena por riesgo, muestra seguimientos sin respuesta y filtra", async () => {
    servidorFalso({ "GET /api/v1/followup/tutor/postulantes": () => [200, pagina(lista)] });
    renderConQuery(
      <MemoryRouter>
        <MisPostulantes />
      </MemoryRouter>,
    );
    const tabla = await screen.findByRole("table", { name: "Mis postulantes" });
    const filas = within(tabla).getAllByRole("row");
    expect(filas[1]).toHaveTextContent("Alex Carrion");
    expect(filas[1]).toHaveTextContent("Riesgo alto");
    expect(filas[1]).toHaveTextContent("2 sin respuesta");
    expect(within(filas[1]).getByRole("link", { name: "Ver ficha de Alex Carrion" })).toHaveAttribute("href", "/tutor/postulantes/i-2");

    await userEvent.selectOptions(screen.getByLabelText("Riesgo"), "BAJO");
    expect(within(tabla).getAllByRole("row")).toHaveLength(2);
    expect(within(tabla).getByText("Ana Pérez")).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText("Riesgo"), "");
    await userEvent.type(screen.getByLabelText("Buscar"), "alex");
    expect(within(tabla).queryByText("Ana Pérez")).not.toBeInTheDocument();
  });

  it("sin asignados explica de dónde vienen", async () => {
    servidorFalso({ "GET /api/v1/followup/tutor/postulantes": () => [200, pagina([])] });
    renderConQuery(
      <MemoryRouter>
        <MisPostulantes />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Todavía no tienes postulantes asignados/)).toBeInTheDocument();
  });
});

const caso = {
  id: "k-1",
  numero: "SEG-2026-000001",
  inscripcionId: "i-2",
  postulanteId: "p-i-2",
  tutorId: "t",
  motivo: "No entrega actividades",
  estado: "ABIERTO",
  abiertoEn: "2026-12-05T15:00:00Z",
  totalSeguimientos: 0,
};

function rutasFicha(extra: Record<string, (b: unknown) => [number, unknown?]> = {}) {
  return {
    "GET /api/v1/followup/tutor/postulantes": () => [200, pagina(lista)] as [number, unknown],
    "GET /api/v1/academic/inscripciones/i-2": () =>
      [
        200,
        {
          id: "i-2",
          cursoId: "c-1",
          postulante: {
            nombres: "Alex",
            apellidos: "Carrion",
            email: "alex@example.com",
            telefono: "0991234567",
            ciudad: "Quito",
            tituloTercerNivel: "Ingeniería en Sistemas",
            institucionTitulo: null,
            aniosExperiencia: 3,
          },
        },
      ] as [number, unknown],
    "GET /api/v1/followup/inscripciones/i-2/avance": () =>
      [
        200,
        {
          inscripcionId: "i-2",
          avance: 10,
          avanceEsperado: 45,
          brecha: 35,
          diasRestantes: 20,
          fechaLimiteEfectiva: "2027-02-01T04:59:59Z",
          estadoProceso: "EN_CURSO",
          aprobado: false,
          actividadesTotal: 2,
          actividadesAprobadas: 0,
          calculadoEn: "2026-12-06T00:00:00Z",
        },
      ] as [number, unknown],
    "GET /api/v1/followup/inscripciones/i-2/riesgo": () =>
      [200, { inscripcionId: "i-2", nivel: "ALTO", motivos: [{ codigo: "BRECHA_ALTA", descripcion: "Brecha de 35 puntos", nivel: "ALTO" }] }] as [
        number,
        unknown,
      ],
    "GET /api/v1/academic/cursos/c-1/actividades": () =>
      [
        200,
        {
          items: [
            { id: "a-1", cursoId: "c-1", tipo: "CERTIFICADO", nombre: "Certificado AWS", obligatoria: true, ponderacion: 40, fechaLimite: "2027-01-15T04:59:59Z", orden: 1 },
          ],
          sumaPonderaciones: 100,
        },
      ] as [number, unknown],
    "GET /api/v1/evidence/inscripciones/i-2/evidencias": () =>
      [
        200,
        pagina([
          {
            id: "e-1",
            inscripcionId: "i-2",
            actividadId: "a-1",
            version: 1,
            estado: "EN_REVISION",
            archivo: { nombreOriginal: "x.pdf", tipoMime: "application/pdf", tamanioBytes: 1000 },
            cargadaEn: "2026-12-06T15:00:00Z",
          },
        ]),
      ] as [number, unknown],
    "GET /api/v1/followup/inscripciones/i-2/casos": () => [200, pagina([caso])] as [number, unknown],
    "GET /api/v1/followup/inscripciones/i-2/seguimientos": () => [200, pagina([])] as [number, unknown],
    ...extra,
  };
}

const renderFicha = () =>
  renderConQuery(
    <MemoryRouter initialEntries={["/tutor/postulantes/i-2"]}>
      <Routes>
        <Route path="/tutor/postulantes/:inscripcionId" element={<FichaPostulante />} />
      </Routes>
    </MemoryRouter>,
  );

describe("Ficha del postulante", () => {
  beforeEach(() => vi.clearAllMocks());

  it("muestra avance, riesgo con motivos y la evidencia por revisar", async () => {
    servidorFalso(rutasFicha());
    renderFicha();
    expect(await screen.findByRole("heading", { name: "Alex Carrion" })).toBeInTheDocument();
    expect(await screen.findByText("10%")).toBeInTheDocument();
    expect(await screen.findByText("Brecha de 35 puntos")).toBeInTheDocument();
    const tabla = await screen.findByRole("table", { name: "Actividades del postulante" });
    expect(within(tabla).getByText("En revisión")).toBeInTheDocument();
    expect(within(tabla).getByRole("button", { name: "Revisar Certificado AWS" })).toBeInTheDocument();
  });

  it("muestra cómo contactar al postulante y su formación", async () => {
    servidorFalso(rutasFicha());
    renderFicha();
    expect(await screen.findByRole("link", { name: "alex@example.com" })).toHaveAttribute("href", "mailto:alex@example.com");
    expect(screen.getByRole("link", { name: "0991234567" })).toHaveAttribute("href", "tel:0991234567");
    expect(screen.getByText("Quito")).toBeInTheDocument();
    expect(screen.getByText("Ingeniería en Sistemas · 3 años de experiencia")).toBeInTheDocument();
  });

  it("muestra el número individual en el historial del tutor", async () => {
    servidorFalso(rutasFicha({
      "GET /api/v1/followup/inscripciones/i-2/seguimientos": () => [200, pagina([{
        id: "s-1",
        casoId: "k-1",
        numeroCaso: "SEG-2026-000001",
        numeroSeguimiento: "SEG-2026-000001-02",
        fechaHora: "2026-12-06T15:00:00Z",
        tipoContacto: "LLAMADA",
        accionRealizada: "Revisé su avance",
      }])],
    }));
    renderFicha();
    await userEvent.click(await screen.findByRole("tab", { name: "Seguimientos" }));
    expect(await screen.findByText("· SEG-2026-000001-02")).toBeInTheDocument();
  });

  it("registra un seguimiento con compromiso y no acepta fecha futura", async () => {
    let cuerpo: Record<string, unknown> | undefined;
    servidorFalso(
      rutasFicha({
        "POST /api/v1/followup/casos/k-1/seguimientos": (b) => {
          cuerpo = b as Record<string, unknown>;
          return [201, { id: "s-1" }];
        },
      }),
    );
    renderFicha();
    await userEvent.click(await screen.findByRole("tab", { name: "Seguimientos" }));
    await userEvent.click(await screen.findByRole("button", { name: "Registrar seguimiento" }));
    const d = screen.getByRole("dialog");

    const fecha = within(d).getByLabelText(/Fecha y hora/);
    await userEvent.clear(fecha);
    await userEvent.type(fecha, "2099-01-01T10:00");
    await userEvent.selectOptions(within(d).getByLabelText(/Tipo de contacto/), "LLAMADA");
    await userEvent.type(within(d).getByLabelText(/Acción realizada/), "Llamé para revisar su avance");
    await userEvent.click(within(d).getByRole("button", { name: "Registrar" }));
    expect(await within(d).findByText(/No puede ser futura/)).toBeInTheDocument();
    expect(cuerpo).toBeUndefined();

    await userEvent.clear(fecha);
    await userEvent.type(fecha, "2026-12-06T10:30");
    await userEvent.click(within(d).getByRole("button", { name: "Agregar compromiso" }));
    await userEvent.type(within(d).getByLabelText("Compromiso 1"), "Subir el certificado");
    await userEvent.click(within(d).getByLabelText("El postulante debe responder"));
    await userEvent.selectOptions(await within(d).findByLabelText("Evidencia vinculada"), "e-1");
    await userEvent.click(within(d).getByRole("button", { name: "Registrar" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Seguimiento registrado en SEG-2026-000001."));
    expect(cuerpo).toMatchObject({
      fechaHora: "2026-12-06T10:30:00-05:00",
      tipoContacto: "LLAMADA",
      accionRealizada: "Llamé para revisar su avance",
      requiereRespuesta: true,
      evidenciaId: "e-1",
      compromisos: [{ descripcion: "Subir el certificado" }],
    });
    expect(cuerpo).not.toHaveProperty("resultado");
  });

  it("cambia el estado del caso al siguiente permitido", async () => {
    let cuerpo: unknown;
    servidorFalso(
      rutasFicha({
        "PUT /api/v1/followup/casos/k-1/estado": (b) => {
          cuerpo = b;
          return [200, { ...caso, estado: "EN_SEGUIMIENTO" }];
        },
      }),
    );
    renderFicha();
    await userEvent.click(await screen.findByRole("tab", { name: "Seguimientos" }));
    await userEvent.click(await screen.findByRole("button", { name: "Cambiar estado" }));
    const d = screen.getByRole("dialog");
    expect(within(d).getByLabelText("Nuevo estado")).toHaveValue("EN_SEGUIMIENTO");
    await userEvent.click(within(d).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("SEG-2026-000001: En seguimiento."));
    expect(cuerpo).toEqual({ estado: "EN_SEGUIMIENTO" });
  });
});

describe("cuerpoSeguimiento", () => {
  it("omite vacíos y convierte fechas a hora de Ecuador", () => {
    const c = cuerpoSeguimiento({
      fechaHora: "2026-12-06T09:00",
      tipoContacto: "CORREO",
      accionRealizada: " Envié recordatorio ",
      resultado: "",
      observaciones: "",
      recomendaciones: "",
      proximaAccion: "Llamar",
      fechaProximaAccion: "2026-12-10",
      requiereRespuesta: false,
      compromisos: [],
    });
    expect(c).toEqual({
      fechaHora: "2026-12-06T09:00:00-05:00",
      tipoContacto: "CORREO",
      accionRealizada: "Envié recordatorio",
      resultado: undefined,
      observaciones: undefined,
      recomendaciones: undefined,
      proximaAccion: "Llamar",
      fechaProximaAccion: "2026-12-10T23:59:59-05:00",
      requiereRespuesta: false,
      compromisos: undefined,
    });
  });
});

describe("Mensajes del tutor (postulante)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("muestra el seguimiento pendiente y envía la respuesta", async () => {
    const { MensajesTutor } = await import("../MensajesTutor");
    let cuerpo: unknown;
    servidorFalso({
      "GET /api/v1/followup/me/seguimientos": (_b, url) => {
        expect(url.searchParams.get("pendientesDeRespuesta")).toBe("true");
        return [
          200,
          pagina([
            {
              id: "s-1",
              casoId: "k-1",
              numeroCaso: "SEG-2026-000001",
              inscripcionId: "i-2",
              fechaHora: "2026-12-06T15:00:00Z",
              tipoContacto: "WHATSAPP",
              accionRealizada: "¿Cuándo subes el proyecto?",
              requiereRespuesta: true,
              sinRespuesta: false,
              registradoEn: "2026-12-06T15:00:00Z",
              compromisos: [{ id: "c-1", descripcion: "Subir el proyecto", cumplido: false }],
            },
          ]),
        ];
      },
      "POST /api/v1/followup/seguimientos/s-1/respuesta": (b) => {
        cuerpo = b;
        return [200, {}];
      },
    });
    renderConQuery(<MensajesTutor />);
    expect(await screen.findByText("¿Cuándo subes el proyecto?")).toBeInTheDocument();
    expect(screen.getByText("Subir el proyecto")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Responder" }));
    const d = screen.getByRole("dialog");
    await userEvent.click(within(d).getByRole("button", { name: "Enviar" }));
    expect(within(d).getByRole("alert")).toHaveTextContent("Escribe tu respuesta.");
    await userEvent.type(within(d).getByLabelText(/Tu respuesta/), "El jueves");
    await userEvent.click(within(d).getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Respuesta enviada a tu tutor."));
    expect(cuerpo).toEqual({ respuesta: "El jueves" });
  });
});
