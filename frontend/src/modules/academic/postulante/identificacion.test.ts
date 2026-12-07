import { describe, expect, it } from "vitest";
import { cedulaValida, pasaporteValido } from "./identificacion";

describe("identificación", () => {
  it("acepta cédulas con dígito verificador correcto", () => {
    expect(cedulaValida("1710034065")).toBe(true);
    expect(cedulaValida("0926687856")).toBe(true);
  });

  it("rechaza dígito verificador, provincia o largo incorrectos", () => {
    expect(cedulaValida("1710034066")).toBe(false);
    expect(cedulaValida("2510034065")).toBe(false);
    expect(cedulaValida("171003406")).toBe(false);
    expect(cedulaValida("17100340AB")).toBe(false);
  });

  it("el pasaporte solo se valida por formato", () => {
    expect(pasaporteValido("AB12345")).toBe(true);
    expect(pasaporteValido("AB-12")).toBe(false);
  });
});
