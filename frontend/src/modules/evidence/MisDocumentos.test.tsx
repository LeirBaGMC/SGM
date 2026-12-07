import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderConQuery, servidorFalso } from "@/test/render";

vi.mock("react-oidc-context", () => ({ useAuth: () => ({ user: { access_token: "t" }, signinRedirect: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { toast } = await import("sonner");
const { MisDocumentos, filasDocumentos, siguienteCarta } = await import("./MisDocumentos");

const pagina = (items: unknown[]) => ({ items, total: items.length, page: 1, size: 100 });
const doc = (tipo: string, numero = 1, nombre = `${tipo.toLowerCase()}.pdf`) => ({
  id: `d-${tipo}-${numero}`,
  postulanteId: "p-1",
  tipo,
  numero,
  archivo: { nombreOriginal: nombre, tipoMime: "application/pdf", tamanioBytes: 1000 },
  cargadoEn: "2026-12-06T20:00:00Z",
});

describe("Mis documentos", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lista los 8 tipos y marca los cargados", async () => {
    servidorFalso({
      "GET /api/v1/evidence/documentos": (_b, url) => {
        expect(url.searchParams.get("postulanteId")).toBeNull();
        return [200, pagina([doc("HOJA_VIDA", 1, "cv.pdf")])];
      },
    });
    renderConQuery(<MisDocumentos />);
    const tabla = await screen.findByRole("table", { name: "Mis documentos" });
    const filas = within(tabla).getAllByRole("row");
    expect(filas).toHaveLength(9);
    const hoja = filas.find((f) => f.textContent?.includes("Hoja de vida"))!;
    expect(hoja).toHaveTextContent("Cargado");
    expect(hoja).toHaveTextContent("cv.pdf");
    expect(within(hoja).getByRole("button", { name: "Reemplazar Hoja de vida" })).toBeInTheDocument();
    expect(within(tabla).getByRole("button", { name: "Subir Título de grado" })).toBeInTheDocument();
    expect(screen.getByText("1 de 8 tipos cargados")).toBeInTheDocument();
  });

  it("sube el PDF como multipart con tipo y número", async () => {
    let enviado: FormData | undefined;
    servidorFalso({
      "GET /api/v1/evidence/documentos": () => [200, pagina([])],
      "POST /api/v1/evidence/documentos": (b) => {
        enviado = b as FormData;
        return [201, doc("TITULO_GRADO")];
      },
    });
    renderConQuery(<MisDocumentos />);
    await userEvent.click(await screen.findByRole("button", { name: "Subir Título de grado" }));
    const d = screen.getByRole("dialog");
    const entrada = within(d).getByLabelText(/Archivo/);
    await userEvent.upload(entrada, new File(["x"], "titulo.docx"), { applyAccept: false });
    await userEvent.click(within(d).getByRole("button", { name: "Enviar" }));
    expect(within(d).getByRole("alert")).toHaveTextContent("El archivo debe ser PDF de hasta 10 MB.");
    await userEvent.upload(entrada, new File(["%PDF-1.7"], "titulo.pdf", { type: "application/pdf" }));
    await userEvent.click(within(d).getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Documento cargado."));
    expect(enviado?.get("tipo")).toBe("TITULO_GRADO");
    expect(enviado?.get("numero")).toBe("1");
    expect((enviado?.get("archivo") as File).name).toBe("titulo.pdf");
  });

  it("agrega otra carta de recomendación con el siguiente número", async () => {
    let enviado: FormData | undefined;
    servidorFalso({
      "GET /api/v1/evidence/documentos": () => [200, pagina([doc("CARTA_RECOMENDACION", 1)])],
      "POST /api/v1/evidence/documentos": (b) => {
        enviado = b as FormData;
        return [201, doc("CARTA_RECOMENDACION", 2)];
      },
    });
    renderConQuery(<MisDocumentos />);
    await userEvent.click(await screen.findByRole("button", { name: "Agregar otra carta de recomendación" }));
    const d = screen.getByRole("dialog");
    expect(d).toHaveTextContent("Carta de recomendación 2");
    await userEvent.upload(within(d).getByLabelText(/Archivo/), new File(["%PDF"], "carta2.pdf", { type: "application/pdf" }));
    await userEvent.click(within(d).getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(enviado?.get("numero")).toBe("2"));
    expect(enviado?.get("tipo")).toBe("CARTA_RECOMENDACION");
  });
});

describe("filas y cartas", () => {
  it("una fila por carta cargada y el siguiente número libre", () => {
    const docs = [doc("CARTA_RECOMENDACION", 3), doc("CARTA_RECOMENDACION", 1)] as never[];
    const cartas = filasDocumentos(docs).filter((f) => f.tipo === "CARTA_RECOMENDACION");
    expect(cartas.map((f) => f.nombre)).toEqual(["Carta de recomendación 1", "Carta de recomendación 3"]);
    expect(siguienteCarta(docs)).toBe(2);
    expect(siguienteCarta([...docs, doc("CARTA_RECOMENDACION", 2)] as never[])).toBeNull();
    expect(siguienteCarta([])).toBe(1);
  });
});
