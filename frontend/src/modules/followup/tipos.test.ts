import { describe, expect, it } from "vitest";
import { textoMotivo } from "./tipos";

describe("textoMotivo", () => {
  it("redondea los números con decimales de la descripción", () => {
    expect(textoMotivo({ descripcion: "Brecha de 30.56 puntos frente al avance esperado" })).toBe(
      "Brecha de 31 puntos frente al avance esperado",
    );
    expect(textoMotivo({ descripcion: "Sin actividad hace 7 días" })).toBe("Sin actividad hace 7 días");
  });
});
