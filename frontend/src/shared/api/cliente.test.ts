import { describe, expect, it, vi } from "vitest";
import { ApiError, crearCliente } from "./cliente";

const respuesta = (status: number, cuerpo?: unknown, tipo = "application/json") =>
  new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), { status, headers: { "Content-Type": tipo } });

describe("crearCliente", () => {
  it("envía el Access Token y arma la URL del gateway con la query sin vacíos", async () => {
    const f = vi.fn().mockResolvedValue(respuesta(200, { ok: true }));
    const api = crearCliente({ obtenerToken: () => "tok", fetch: f });
    await api.get("academic", "/usuarios", { query: { page: 2, q: "", rol: undefined, activo: false } });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("/api/v1/academic/usuarios?page=2&activo=false");
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(init.method).toBe("GET");
  });

  it("serializa el cuerpo JSON en escrituras", async () => {
    const f = vi.fn().mockResolvedValue(respuesta(201, { id: "1" }));
    const api = crearCliente({ obtenerToken: () => undefined, fetch: f });
    expect(await api.post("evidence", "/evidencias", { a: 1 })).toEqual({ id: "1" });
    const init = f.mock.calls[0][1];
    expect(init.body).toBe('{"a":1}');
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(init.headers.Authorization).toBeUndefined();
  });

  it("envía FormData sin convertirlo a JSON ni fijar el Content-Type", async () => {
    const f = vi.fn().mockResolvedValue(respuesta(201, { id: "e-1" }));
    const api = crearCliente({ obtenerToken: () => "t", fetch: f });
    const datos = new FormData();
    datos.append("comentario", "hola");
    await api.post("evidence", "/inscripciones/i/actividades/a/evidencias", datos);
    const init = f.mock.calls[0][1];
    expect(init.body).toBe(datos);
    expect(init.headers["Content-Type"]).toBeUndefined();
  });

  it("devuelve undefined en 204", async () => {
    const f = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const api = crearCliente({ obtenerToken: () => "t", fetch: f });
    await expect(api.post("notifications", "/me/notificaciones/lectura")).resolves.toBeUndefined();
  });

  it("convierte problem+json en ApiError con el detalle y el código", async () => {
    const f = vi.fn().mockResolvedValue(
      respuesta(409, { title: "Conflict", status: 409, detail: "No puedes quitarte el rol admin.", code: "AUTO_DEGRADACION" }, "application/problem+json"),
    );
    const api = crearCliente({ obtenerToken: () => "t", fetch: f });
    const error = await api.put("academic", "/usuarios/1/roles", { roles: [] }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, message: "No puedes quitarte el rol admin.", code: "AUTO_DEGRADACION" });
  });

  it("usa un mensaje en español si el error no trae cuerpo", async () => {
    const f = vi.fn().mockResolvedValue(new Response("", { status: 403 }));
    const api = crearCliente({ obtenerToken: () => "t", fetch: f });
    await expect(api.get("audit", "/auditoria")).rejects.toThrow("No tienes permiso para realizar esta acción.");
  });

  it("avisa cuando la sesión expiró (401)", async () => {
    const alNoAutorizado = vi.fn();
    const f = vi.fn().mockResolvedValue(respuesta(401, { detail: "Token expirado" }));
    const api = crearCliente({ obtenerToken: () => "t", fetch: f, alNoAutorizado });
    await expect(api.get("followup", "/tutor/postulantes")).rejects.toMatchObject({ status: 401 });
    expect(alNoAutorizado).toHaveBeenCalledOnce();
  });

  it("un fallo de red se vuelve ApiError 0 con mensaje claro", async () => {
    const f = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    const api = crearCliente({ obtenerToken: () => "t", fetch: f });
    await expect(api.get("reports", "/reportes/1")).rejects.toMatchObject({ status: 0, message: expect.stringContaining("conectar") });
  });
});
