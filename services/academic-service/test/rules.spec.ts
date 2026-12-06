import { HttpException } from "@nestjs/common";
import {
  requireEnrollmentProfile,
  validCedula,
  validateIdentification,
  validateWeights,
  validateDates,
  validateParameter,
} from "../src/domain/rules";

function code(fn: () => void, status: number, expected: string) {
  try {
    fn();
    throw new Error("Se esperaba un error");
  } catch (e) {
    expect(e).toBeInstanceOf(HttpException);
    expect((e as HttpException).getStatus()).toBe(status);
    expect((e as HttpException).getResponse()).toMatchObject({
      code: expected,
    });
  }
}
describe("Reglas académicas", () => {
  it("valida cédula y rechaza dígito verificador, provincia y formato incorrectos", () => {
    expect(validCedula("1710034065")).toBe(true);
    for (const cedula of [
      "1710034066",
      "0010034065",
      "9910034065",
      "0000000000",
      "171003406",
      "abcdefghij",
    ])
      expect(validCedula(cedula)).toBe(false);
  });
  it("valida el formato del pasaporte", () => {
    validateIdentification("PASAPORTE", "AB123456");
    code(
      () => validateIdentification("PASAPORTE", "<x>"),
      422,
      "PASAPORTE_INVALIDO",
    );
  });
  it("exige suma 100, cobertura completa, unicidad y valores positivos", () => {
    validateWeights(
      [
        { id: "a", ponderacion: 40 },
        { id: "b", ponderacion: 60 },
      ],
      ["a", "b"],
    );
    for (const rows of [
      [],
      [{ id: "a", ponderacion: 90 }],
      [
        { id: "a", ponderacion: 50 },
        { id: "a", ponderacion: 50 },
      ],
      [
        { id: "a", ponderacion: 0 },
        { id: "b", ponderacion: 100 },
      ],
      [{ id: "a", ponderacion: NaN }],
    ])
      code(() => validateWeights(rows), 422, "PONDERACIONES_INVALIDAS");
    code(
      () => validateWeights([{ id: "a", ponderacion: 100 }], ["a", "b"]),
      422,
      "PONDERACIONES_INVALIDAS",
    );
  });
  it("devuelve los dos conflictos obligatorios de inscripción", () => {
    code(() => requireEnrollmentProfile(false, true), 409, "PERFIL_INCOMPLETO");
    code(
      () => requireEnrollmentProfile(true, false),
      409,
      "CONSENTIMIENTO_REQUERIDO",
    );
    requireEnrollmentProfile(true, true);
  });
  it("rechaza rangos de fecha invertidos e iguales", () => {
    code(
      () => validateDates(new Date("2026-12-10"), new Date("2026-12-09")),
      422,
      "FECHAS_INVALIDAS",
    );
    code(
      () => validateDates(new Date("2026-12-10"), new Date("2026-12-10")),
      422,
      "FECHAS_INVALIDAS",
    );
  });
  it("valida tipos de parámetros sin coerción ambigua", () => {
    validateParameter("INT", "70");
    validateParameter("LISTA_INT", "15,10,5,3,1");
    code(() => validateParameter("INT", "7.5"), 422, "PARAMETRO_INVALIDO");
    code(() => validateParameter("BOOL", "yes"), 422, "PARAMETRO_INVALIDO");
  });
});
