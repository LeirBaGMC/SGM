import { describe, expect, it } from "vitest";
import { esPonderacionValida, estadoSuma, sumar } from "./ponderaciones";

describe("validador de ponderaciones", () => {
  it("suma sin errores de coma flotante", () => {
    expect(sumar([33.33, 33.33, 33.34])).toBe(100);
    expect(sumar([0.1, 0.2])).toBe(0.3);
  });

  it("dice cuánto falta o sobra", () => {
    expect(estadoSuma(100)).toEqual({ completo: true, texto: "Suma completa: 100 de 100." });
    expect(estadoSuma(70).texto).toBe("Suma 70 de 100: faltan 30.");
    expect(estadoSuma(112.5).texto).toBe("Suma 112.5 de 100: sobran 12.5.");
  });

  it("acepta solo valores mayores que 0 y hasta 100", () => {
    expect(esPonderacionValida(0)).toBe(false);
    expect(esPonderacionValida(0.5)).toBe(true);
    expect(esPonderacionValida(100)).toBe(true);
    expect(esPonderacionValida(101)).toBe(false);
    expect(esPonderacionValida(Number.NaN)).toBe(false);
  });
});
