import { describe, expect, it } from "vitest";
import { aCampoFecha, deCampoFecha, formatearFecha, formatearFechaHora } from "./fechas";

describe("fechas en hora de Ecuador", () => {
  it("convierte el día del formulario en inicio o fin del día con desfase -05:00", () => {
    expect(deCampoFecha("2026-12-31", "inicio")).toBe("2026-12-31T00:00:00-05:00");
    expect(deCampoFecha("2026-12-31", "fin")).toBe("2026-12-31T23:59:59-05:00");
  });

  it("muestra el día de Ecuador aunque en UTC ya sea el día siguiente", () => {
    const iso = "2027-01-01T04:59:59.000Z"; // 31/12 23:59:59 en Guayaquil
    expect(formatearFecha(iso)).toBe("31/12/2026");
    expect(aCampoFecha(iso)).toBe("2026-12-31");
    expect(aCampoFecha(deCampoFecha("2026-12-31", "fin"))).toBe("2026-12-31");
    expect(formatearFechaHora(iso)).toBe("31/12/2026 23:59");
  });

  it("muestra un guion si no hay fecha", () => {
    expect(formatearFecha(null)).toBe("—");
    expect(aCampoFecha(undefined)).toBe("");
  });
});
