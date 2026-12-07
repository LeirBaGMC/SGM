import { describe, expect, it } from "vitest";
import { menuPara, rutaInicio } from "./menu";

const rutas = (g: ReturnType<typeof menuPara>[number]) => g.items.map((i) => i.ruta);

describe("menuPara", () => {
  it("postulante solo ve su grupo", () => {
    const m = menuPara(["postulante"]);
    expect(m.map((g) => g.rol)).toEqual(["postulante"]);
    expect(rutas(m[0])).toContain("/postulante/avance");
  });

  it("varios roles: un grupo por rol y sin pantallas repetidas", () => {
    const m = menuPara(["coordinador", "admin"]);
    expect(m.map((g) => g.rol)).toEqual(["admin", "coordinador"]);
    expect(rutas(m[0])).toContain("/dashboard");
    expect(rutas(m[1])).not.toContain("/dashboard");
    expect(rutas(m[1])).not.toContain("/reportes");
    const todas = m.flatMap(rutas);
    expect(new Set(todas).size).toBe(todas.length);
  });

  it("tutor no ve pantallas de administración", () => {
    expect(menuPara(["tutor"]).flatMap(rutas).some((r) => r.startsWith("/admin"))).toBe(false);
  });

  it("ruta de inicio según el rol más alto", () => {
    expect(rutaInicio(["admin"])).toBe("/dashboard");
    expect(rutaInicio(["tutor"])).toBe("/tutor/postulantes");
    expect(rutaInicio(["postulante"])).toBe("/postulante/avance");
    expect(rutaInicio([])).toBe("/postulante/avance");
  });
});

describe("pantallaDe", () => {
  it("las subrutas del coordinador pertenecen a «Mis programas»", async () => {
    const { pantallaDe } = await import("./menu");
    expect(pantallaDe("/coordinador/programas")?.etiqueta).toBe("Mis programas");
    expect(pantallaDe("/coordinador/programas/p-1/convocatorias")?.etiqueta).toBe("Mis programas");
    expect(pantallaDe("/coordinador/convocatorias/c-1/cursos")?.etiqueta).toBe("Mis programas");
    expect(pantallaDe("/coordinador/cursos/c-1/actividades")?.etiqueta).toBe("Mis programas");
  });

  it("no confunde rutas que solo comparten el inicio del texto", async () => {
    const { pantallaDe } = await import("./menu");
    expect(pantallaDe("/reportes")?.etiqueta).toBe("Reportes");
    expect(pantallaDe("/admin/programasx")).toBeUndefined();
    expect(pantallaDe("/otra")).toBeUndefined();
  });
});
