import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import {
  ActividadesCompletadas,
  CumplimientoFechas,
  PostulantesPorPrograma,
  SeguimientosPorTutor,
} from "./GraficosGestion";

describe("gráficos de gestión del dashboard", () => {
  it("muestra los postulantes y el avance de cada programa", () => {
    render(
      <PostulantesPorPrograma
        datos={[
          {
            programaId: "p",
            nombre: "Software",
            postulantes: 4,
            avancePromedio: 62.4,
          },
          {
            programaId: "q",
            nombre: "Datos",
            postulantes: 1,
            avancePromedio: 10,
          },
        ]}
      />,
    );
    const lista = screen.getByRole("list", {
      name: "Postulantes por programa",
    });
    expect(within(lista).getByText("4 postulantes")).toBeInTheDocument();
    expect(within(lista).getByText("1 postulante")).toBeInTheDocument();
    expect(within(lista).getByText("Avance promedio 62 %")).toBeInTheDocument();
  });

  it("separa los seguimientos sin respuesta de cada tutor", () => {
    render(
      <SeguimientosPorTutor
        datos={[
          {
            tutorId: "t1",
            nombre: "Tina Uno",
            seguimientos: 5,
            sinRespuesta: 2,
          },
          {
            tutorId: "t2",
            nombre: "Toño Dos",
            seguimientos: 1,
            sinRespuesta: 0,
          },
        ]}
      />,
    );
    expect(screen.getByText("2 sin respuesta")).toBeInTheDocument();
    expect(
      screen.getByText("Ninguno pendiente de respuesta"),
    ).toBeInTheDocument();
    expect(screen.getByRole("meter", { name: "Tina Uno" })).toHaveAttribute(
      "aria-valuenow",
      "5",
    );
  });

  it("calcula el porcentaje de actividades completadas", () => {
    render(
      <ActividadesCompletadas datos={{ completadas: 3, pendientes: 9 }} />,
    );
    expect(screen.getByText("25 %")).toBeInTheDocument();
    expect(
      screen.getByRole("meter", { name: "Actividades completadas" }),
    ).toHaveAttribute("aria-valuetext", "3 de 12 completadas");
  });

  it("detalla el cumplimiento de fechas con texto, no solo color", () => {
    render(
      <CumplimientoFechas
        datos={{ aTiempo: 3, tarde: 1, vencidas: 2, porVencer: 1, enPlazo: 3 }}
      />,
    );
    expect(screen.getByText("75 %")).toBeInTheDocument();
    const detalle = screen.getByRole("list", {
      name: "Detalle de cumplimiento de fechas",
    });
    expect(
      within(detalle).getByText("Vencidas sin entregar").parentElement,
    ).toHaveTextContent("220 %");
  });

  it("indica cuando no hay datos", () => {
    render(
      <CumplimientoFechas
        datos={{ aTiempo: 0, tarde: 0, vencidas: 0, porVencer: 0, enPlazo: 0 }}
      />,
    );
    expect(
      screen.getByText("No hay actividades en las inscripciones activas."),
    ).toBeInTheDocument();
  });
});
