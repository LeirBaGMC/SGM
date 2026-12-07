import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderConQuery, servidorFalso } from "@/test/render";

vi.mock("react-oidc-context", () => ({ useAuth: () => ({ user: { access_token: "t" }, signinRedirect: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { toast } = await import("sonner");
const { Parametros } = await import("./Parametros");

const lista = {
  items: [
    { clave: "DIAS_ALERTA", valor: "15,10,5,3,1", tipoDato: "LISTA_INT", descripcion: "Días antes del vencimiento" },
    { clave: "AVANCE_MINIMO_APROBACION", valor: "70", tipoDato: "DECIMAL" },
    { clave: "LIMITE_DOCUMENTO_MB", valor: "10", tipoDato: "INT" },
  ],
};

describe("Parametros", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lista los parámetros ordenados y sin cambios no deja guardar", async () => {
    servidorFalso({ "GET /api/v1/academic/parametros": () => [200, lista] });
    renderConQuery(<Parametros />);
    const filas = await screen.findAllByRole("row");
    expect(filas[1]).toHaveTextContent("AVANCE_MINIMO_APROBACION");
    expect(screen.getByRole("button", { name: /Guardar cambios/ })).toBeDisabled();
  });

  it("valida en línea y bloquea el guardado con un valor inválido", async () => {
    servidorFalso({ "GET /api/v1/academic/parametros": () => [200, lista] });
    renderConQuery(<Parametros />);
    const campo = await screen.findByRole("textbox", { name: "Valor de LIMITE_DOCUMENTO_MB" });
    await userEvent.clear(campo);
    await userEvent.type(campo, "10.5");
    expect(screen.getByRole("alert")).toHaveTextContent("Debe ser un número entero.");
    expect(campo).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Guardar cambios (1)" })).toBeDisabled();
  });

  it("envía solo los valores cambiados en un lote", async () => {
    const f = servidorFalso({
      "GET /api/v1/academic/parametros": () => [200, lista],
      "PUT /api/v1/academic/parametros": () => [200, lista],
    });
    renderConQuery(<Parametros />);
    const dias = await screen.findByRole("textbox", { name: "Valor de DIAS_ALERTA" });
    await userEvent.clear(dias);
    await userEvent.type(dias, "7,3,1");
    const limite = screen.getByRole("textbox", { name: "Valor de LIMITE_DOCUMENTO_MB" });
    await userEvent.clear(limite);
    await userEvent.type(limite, "10");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios (1)" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Parámetros guardados (1)."));
    const put = f.mock.calls.find((c) => c[1]?.method === "PUT")!;
    expect(JSON.parse(String(put[1]!.body))).toEqual({ items: [{ clave: "DIAS_ALERTA", valor: "7,3,1" }] });
  });

  it("muestra el error del backend (422) y conserva lo editado", async () => {
    servidorFalso({
      "GET /api/v1/academic/parametros": () => [200, lista],
      "PUT /api/v1/academic/parametros": () => [422, { detail: "AVANCE_MINIMO_APROBACION debe estar entre 0 y 100." }],
    });
    renderConQuery(<Parametros />);
    const avance = await screen.findByRole("textbox", { name: "Valor de AVANCE_MINIMO_APROBACION" });
    await userEvent.clear(avance);
    await userEvent.type(avance, "170");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios (1)" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("AVANCE_MINIMO_APROBACION debe estar entre 0 y 100."));
    expect(avance).toHaveValue("170");
  });
});
