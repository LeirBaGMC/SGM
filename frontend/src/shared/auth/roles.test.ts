import { describe, expect, it } from "vitest";
import { leerPayload, rolesDelToken } from "./roles";
import { tokenFalso } from "@/test/token";

describe("rolesDelToken", () => {
  it("lee los grupos de Cognito del Access Token en orden fijo", () => {
    expect(rolesDelToken(tokenFalso({ "cognito:groups": ["tutor", "admin"] }))).toEqual(["admin", "tutor"]);
  });
  it("un usuario sin grupo se trata como postulante", () => {
    expect(rolesDelToken(tokenFalso({ sub: "x" }))).toEqual(["postulante"]);
  });
  it("ignora grupos desconocidos", () => {
    expect(rolesDelToken(tokenFalso({ "cognito:groups": ["superusuario"] }))).toEqual(["postulante"]);
  });
  it("sin token o con token inválido no hay roles", () => {
    expect(rolesDelToken(undefined)).toEqual([]);
    expect(rolesDelToken("no-es-jwt")).toEqual([]);
    expect(leerPayload("a.@@@.c")).toBeNull();
  });
  it("decodifica caracteres UTF-8 del payload", () => {
    expect(leerPayload(tokenFalso({ name: "x" }))?.name).toBe("x");
    const conTilde = `e30.${btoa(String.fromCharCode(...new TextEncoder().encode('{"n":"Pérez"}')))}.f`;
    expect(leerPayload(conTilde)?.n).toBe("Pérez");
  });
});
