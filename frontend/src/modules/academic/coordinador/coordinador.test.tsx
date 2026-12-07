import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { renderConQuery, servidorFalso } from "@/test/render";

vi.mock("react-oidc-context", () => ({ useAuth: () => ({ user: { access_token: "t" }, signinRedirect: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { toast } = await import("sonner");
const { Actividades, AsignacionTutores, Convocatorias } = await import("./index");

const pagina = (items: unknown[]) => ({ items, total: items.length, page: 1, size: 20 });
const enRuta = (ruta: string, url: string, ui: React.ReactElement) =>
  renderConQuery(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path={ruta} element={ui} />
      </Routes>
    </MemoryRouter>,
  );
const cuerpo = (f: ReturnType<typeof servidorFalso>, metodo: string) =>
  JSON.parse(String(f.mock.calls.find((c) => c[1]?.method === metodo)![1]!.body));

const programa = { id: "p-1", nombre: "Maestría en Software", descripcion: null, activo: true };
const convocatoria = {
  id: "cv-1",
  programaId: "p-1",
  nombre: "2027-A",
  fechaInicio: "2027-01-04T05:00:00.000Z",
  fechaCierre: "2027-02-01T04:59:59.000Z",
  cupos: 30,
  inscritos: 0,
  avanceMinimo: 70,
  estado: "BORRADOR",
  bloqueada: false,
};
const curso = {
  id: "c-1",
  convocatoriaId: "cv-1",
  nombre: "Fundamentos",
  descripcion: null,
  fechaInicio: "2027-01-04T05:00:00.000Z",
  fechaLimite: "2027-03-01T04:59:59.000Z",
  estado: "BORRADOR",
  sumaPonderaciones: 90,
};
const act = (id: string, nombre: string, ponderacion: number, orden: number) => ({
  id,
  cursoId: "c-1",
  tipo: "CERTIFICADO",
  nombre,
  descripcion: null,
  obligatoria: true,
  ponderacion,
  fechaLimite: "2027-02-15T04:59:59.000Z",
  orden,
});

describe("Convocatorias", () => {
  beforeEach(() => vi.clearAllMocks());

  it("crea una convocatoria con fechas en hora de Ecuador y valida el cierre", async () => {
    const f = servidorFalso({
      "GET /api/v1/academic/programas/p-1": () => [200, programa],
      "GET /api/v1/academic/programas/p-1/convocatorias": () => [200, pagina([])],
      "POST /api/v1/academic/programas/p-1/convocatorias": (b) => [201, { ...convocatoria, ...(b as object) }],
    });
    enRuta("/coordinador/programas/:programaId/convocatorias", "/coordinador/programas/p-1/convocatorias", <Convocatorias />);
    expect(await screen.findByRole("heading", { name: "Convocatorias de Maestría en Software" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Nueva convocatoria" }));
    const d = screen.getByRole("dialog", { name: "Nueva convocatoria" });
    await userEvent.type(within(d).getByLabelText(/Nombre/), "2027-A");
    await userEvent.type(within(d).getByLabelText(/Fecha de inicio/), "2027-02-01");
    await userEvent.type(within(d).getByLabelText(/Fecha de cierre/), "2027-01-04");
    await userEvent.click(within(d).getByRole("button", { name: "Guardar" }));
    expect(await within(d).findByText("El cierre debe ser después del inicio.")).toBeInTheDocument();
    await userEvent.clear(within(d).getByLabelText(/Fecha de cierre/));
    await userEvent.type(within(d).getByLabelText(/Fecha de cierre/), "2027-02-28");
    await userEvent.click(within(d).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Convocatoria "2027-A" guardada.'));
    expect(cuerpo(f, "POST")).toEqual({
      nombre: "2027-A",
      fechaInicio: "2027-02-01T00:00:00-05:00",
      fechaCierre: "2027-02-28T23:59:59-05:00",
      cupos: 30,
      avanceMinimo: 70,
    });
  });

  it("al editar una convocatoria con inscritos no envía el avance mínimo", async () => {
    const f = servidorFalso({
      "GET /api/v1/academic/programas/p-1": () => [200, programa],
      "GET /api/v1/academic/programas/p-1/convocatorias": () => [200, pagina([{ ...convocatoria, bloqueada: true, estado: "PUBLICADA" }])],
      "PATCH /api/v1/academic/convocatorias/cv-1": () => [200, convocatoria],
    });
    enRuta("/coordinador/programas/:programaId/convocatorias", "/coordinador/programas/p-1/convocatorias", <Convocatorias />);
    await userEvent.click(await screen.findByRole("button", { name: "Editar 2027-A" }));
    const d = screen.getByRole("dialog", { name: "Editar convocatoria" });
    expect(within(d).getByLabelText(/Avance mínimo/)).toHaveAttribute("readonly");
    await userEvent.click(within(d).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(cuerpo(f, "PATCH")).not.toHaveProperty("avanceMinimo");
    expect(screen.queryByRole("button", { name: "Publicar 2027-A" })).not.toBeInTheDocument();
  });
});

describe("Actividades y ponderaciones", () => {
  beforeEach(() => vi.clearAllMocks());

  const rutas = (sumaGuardada: number, items: unknown[]) => ({
    "GET /api/v1/academic/cursos/c-1": () => [200, { ...curso, sumaPonderaciones: sumaGuardada }] as [number, unknown],
    "GET /api/v1/academic/convocatorias/cv-1": () => [200, convocatoria] as [number, unknown],
    "GET /api/v1/academic/programas/p-1": () => [200, programa] as [number, unknown],
    "GET /api/v1/academic/cursos/c-1/actividades": () => [200, { items, sumaPonderaciones: sumaGuardada }] as [number, unknown],
  });

  it("muestra cuánto falta, bloquea publicar y guarda el lote cuando suma 100", async () => {
    const f = servidorFalso({
      ...rutas(90, [act("a-2", "Proyecto final", 50, 2), act("a-1", "Certificado AWS", 40, 1)]),
      "PUT /api/v1/academic/cursos/c-1/ponderaciones": () => [200, { items: [], sumaPonderaciones: 100 }],
    });
    enRuta("/coordinador/cursos/:cursoId/actividades", "/coordinador/cursos/c-1/actividades", <Actividades />);
    expect(await screen.findByText("Suma 90 de 100: faltan 10.")).toBeInTheDocument();
    const filas = within(screen.getByRole("table", { name: "Actividades" })).getAllByRole("row");
    expect(filas[1]).toHaveTextContent("Certificado AWS"); // ordenadas por "orden"
    expect(screen.getByRole("button", { name: /Publicar curso/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Guardar ponderaciones" })).toBeDisabled();

    const campo = screen.getByLabelText("Ponderación de Certificado AWS");
    await userEvent.clear(campo);
    await userEvent.type(campo, "60");
    expect(screen.getByText("Suma 110 de 100: sobran 10.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar ponderaciones" })).toBeDisabled();
    await userEvent.clear(campo);
    await userEvent.type(campo, "50");
    expect(screen.getByText("Suma completa: 100 de 100.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Guardar ponderaciones" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Ponderaciones guardadas."));
    expect(cuerpo(f, "PUT")).toEqual({
      items: [
        { actividadId: "a-1", ponderacion: 50 },
        { actividadId: "a-2", ponderacion: 50 },
      ],
    });
  });

  it("publica el curso cuando lo guardado suma 100", async () => {
    const f = servidorFalso({
      ...rutas(100, [act("a-1", "Certificado AWS", 100, 1)]),
      "PATCH /api/v1/academic/cursos/c-1": () => [200, { ...curso, estado: "PUBLICADO" }],
    });
    enRuta("/coordinador/cursos/:cursoId/actividades", "/coordinador/cursos/c-1/actividades", <Actividades />);
    await screen.findByText("Suma completa: 100 de 100.");
    await userEvent.click(screen.getByRole("button", { name: /Publicar curso/ }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "Publicar curso" })).getByRole("button", { name: "Publicar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Curso publicado."));
    expect(cuerpo(f, "PATCH")).toEqual({ estado: "PUBLICADO" });
  });

  it("no deja poner una fecha límite posterior a la del curso", async () => {
    servidorFalso(rutas(0, []));
    enRuta("/coordinador/cursos/:cursoId/actividades", "/coordinador/cursos/c-1/actividades", <Actividades />);
    await screen.findByText(/todavía no tiene actividades/);
    await userEvent.click(screen.getByRole("button", { name: "Nueva actividad" }));
    const d = await screen.findByRole("dialog", { name: "Nueva actividad" });
    expect(within(d).getByLabelText(/Ponderación/)).toHaveValue(100);
    await userEvent.type(within(d).getByLabelText(/Nombre/), "Certificado AWS");
    await userEvent.selectOptions(within(d).getByLabelText(/Tipo/), "CERTIFICADO");
    const fecha = within(d).getByLabelText(/Fecha límite/);
    await userEvent.clear(fecha);
    await userEvent.type(fecha, "2027-03-15");
    await userEvent.click(within(d).getByRole("button", { name: "Guardar" }));
    expect(await within(d).findByText("No puede pasar la fecha límite del curso.")).toBeInTheDocument();
  });
});

describe("Asignación de tutores", () => {
  beforeEach(() => vi.clearAllMocks());

  const ana = { id: "u-ana", nombres: "Ana", apellidos: "Postulante", email: "ana@demo.ec" };
  const tutorA = { id: "t-a", nombres: "Tomás", apellidos: "Tutor", email: "tomas@demo.ec" };
  const tutorB = { id: "t-b", nombres: "Teresa", apellidos: "Tutora", email: "teresa@demo.ec" };
  const base = (postulaciones: unknown[], inscripciones: unknown[] = []) => ({
    "GET /api/v1/academic/programas": () => [200, pagina([programa])] as [number, unknown],
    "GET /api/v1/academic/programas/p-1/postulaciones": () => [200, pagina(postulaciones)] as [number, unknown],
    "GET /api/v1/academic/programas/p-1/convocatorias": () => [200, pagina([convocatoria])] as [number, unknown],
    "GET /api/v1/academic/convocatorias/cv-1/cursos": () =>
      [200, pagina([{ ...curso, estado: "PUBLICADO" }, { ...curso, id: "c-2", nombre: "Borrador oculto" }])] as [number, unknown],
    "GET /api/v1/academic/tutores": () => [200, pagina([tutorA, tutorB])] as [number, unknown],
    "GET /api/v1/academic/inscripciones": () => [200, pagina(inscripciones)] as [number, unknown],
  });

  it("asigna curso publicado y tutor a un postulante sin asignar", async () => {
    const f = servidorFalso({
      ...base([{ id: "po-1", postulanteId: "u-ana", postulante: ana, programaId: "p-1", creadaEn: "2027-01-05T15:00:00Z", asignacion: null }]),
      "PUT /api/v1/academic/postulaciones/po-1/asignacion": () => [200, {}],
    });
    enRuta("/coordinador/inscripciones", "/coordinador/inscripciones", <AsignacionTutores />);
    const tabla = await screen.findByRole("table", { name: "Postulantes de Maestría en Software" });
    expect(tabla).toHaveTextContent("Sin asignar");
    await userEvent.click(within(tabla).getByRole("button", { name: "Asignar curso y tutor a Ana Postulante" }));
    const d = screen.getByRole("dialog", { name: "Asignar curso y tutor" });
    const selectCurso = within(d).getByLabelText(/Curso/);
    await waitFor(() => expect(within(selectCurso).getByRole("option", { name: "Fundamentos (2027-A)" })).toBeInTheDocument());
    expect(within(selectCurso).queryByRole("option", { name: /Borrador oculto/ })).not.toBeInTheDocument();
    await userEvent.selectOptions(selectCurso, "c-1");
    await userEvent.selectOptions(within(d).getByLabelText(/Tutor/), "t-b");
    await userEvent.click(within(d).getByRole("button", { name: "Asignar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(cuerpo(f, "PUT")).toEqual({ cursoId: "c-1", tutorId: "t-b" });
  });

  it("muestra el tutor vigente de la inscripción y lo cambia con motivo", async () => {
    const asignacion = { id: "as-1", postulacionId: "po-1", postulanteId: "u-ana", cursoId: "c-1", tutorId: "t-a", asignadoEn: "", inscripcionId: "i-1" };
    const f = servidorFalso({
      ...base(
        [{ id: "po-1", postulanteId: "u-ana", postulante: ana, programaId: "p-1", creadaEn: "2027-01-05T15:00:00Z", asignacion }],
        [{ id: "i-1", postulanteId: "u-ana", cursoId: "c-1", convocatoriaId: "cv-1", programaId: "p-1", tutorId: "t-b", estado: "ACTIVA" }],
      ),
      "PUT /api/v1/academic/inscripciones/i-1/tutor": () => [200, {}],
    });
    enRuta("/coordinador/inscripciones", "/coordinador/inscripciones?programa=p-1", <AsignacionTutores />);
    const tabla = await screen.findByRole("table");
    await waitFor(() => expect(tabla).toHaveTextContent("Teresa Tutora"));
    expect(tabla).toHaveTextContent("Inscrito");
    await userEvent.click(within(tabla).getByRole("button", { name: "Cambiar tutor de Ana Postulante" }));
    const d = screen.getByRole("dialog", { name: "Cambiar tutor" });
    expect(within(d).queryByRole("option", { name: /Teresa/ })).not.toBeInTheDocument();
    await userEvent.selectOptions(within(d).getByLabelText(/Nuevo tutor/), "t-a");
    await userEvent.click(within(d).getByRole("button", { name: "Guardar" }));
    expect(await within(d).findByText(/Explica el motivo/)).toBeInTheDocument();
    await userEvent.type(within(d).getByLabelText(/Motivo/), "Cambio de carga horaria");
    await userEvent.click(within(d).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(cuerpo(f, "PUT")).toEqual({ tutorId: "t-a", motivo: "Cambio de carga horaria" });
  });
});
