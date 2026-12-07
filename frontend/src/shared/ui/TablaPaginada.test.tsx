import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TablaPaginada, type Columna } from "./TablaPaginada";

type Fila = { id: string; nombre: string };
const columnas: Columna<Fila>[] = [{ clave: "nombre", titulo: "Nombre", celda: (f) => f.nombre }];
const base = { columnas, claveFila: (f: Fila) => f.id, etiqueta: "Personas", alCambiarPagina: vi.fn(), error: null, cargando: false };

describe("TablaPaginada", () => {
  it("muestra el esqueleto mientras carga", () => {
    render(<TablaPaginada {...base} cargando datos={undefined} />);
    expect(screen.getByRole("status", { name: "Cargando" })).toBeInTheDocument();
  });

  it("muestra el estado vacío", () => {
    render(<TablaPaginada {...base} datos={{ items: [], total: 0, page: 1, size: 20 }} vacio="Sin personas." />);
    expect(screen.getByText("Sin personas.")).toBeInTheDocument();
  });

  it("muestra el error con Reintentar", async () => {
    const reintentar = vi.fn();
    render(<TablaPaginada {...base} datos={undefined} error={new Error("Falló la carga.")} reintentar={reintentar} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Falló la carga.");
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(reintentar).toHaveBeenCalledOnce();
  });

  it("muestra filas y pagina con el servidor", async () => {
    const alCambiarPagina = vi.fn();
    render(
      <TablaPaginada
        {...base}
        alCambiarPagina={alCambiarPagina}
        datos={{ items: [{ id: "1", nombre: "Ana" }, { id: "2", nombre: "Luis" }], total: 45, page: 2, size: 20 }}
      />,
    );
    expect(screen.getByRole("table", { name: "Personas" })).toHaveTextContent("Ana");
    expect(screen.getByText("21–40 de 45")).toBeInTheDocument();
    expect(screen.getByText("Página 2 de 3")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Página siguiente" }));
    expect(alCambiarPagina).toHaveBeenCalledWith(3);
    await userEvent.click(screen.getByRole("button", { name: "Página anterior" }));
    expect(alCambiarPagina).toHaveBeenCalledWith(1);
  });

  it("desactiva Siguiente en la última página", () => {
    render(<TablaPaginada {...base} datos={{ items: [{ id: "1", nombre: "Ana" }], total: 1, page: 1, size: 20 }} />);
    expect(screen.getByRole("button", { name: "Página siguiente" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Página anterior" })).toBeDisabled();
  });
});
