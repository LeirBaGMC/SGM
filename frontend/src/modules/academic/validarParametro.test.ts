import { describe, expect, it } from "vitest";
import { errorParametro } from "./validarParametro";

describe("errorParametro (mismas reglas que academic)", () => {
  it.each([
    ["INT", "7", null],
    ["INT", "7.5", "entero"],
    ["DECIMAL", "70", null],
    ["DECIMAL", "70.25", null],
    ["DECIMAL", "70,5", "punto"],
    ["BOOL", "true", null],
    ["BOOL", "si", "sí o no"],
    ["LISTA_INT", "15,10,5,3,1", null],
    ["LISTA_INT", "15, 10", "sin espacios"],
    ["LISTA_TEXTO", "a,b", null],
    ["LISTA_TEXTO", "a,,b", "vacíos"],
    ["TEXT", "lo que sea", null],
    ["INT", "  ", "obligatorio"],
  ] as const)("%s %j", (tipo, valor, esperado) => {
    const r = errorParametro(tipo, valor);
    if (esperado === null) expect(r).toBeNull();
    else expect(r).toContain(esperado);
  });
});
