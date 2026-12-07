import { day, remaining, threshold } from "../src/domain/recurrence";
describe("Recordatorios", () => {
  it("recupera un solo umbral al volver con 12 días restantes", () =>
    expect(threshold(12)).toBe(15));
  it("elige el intervalo exacto y omite fechas vencidas", () => {
    expect([15, 10, 5, 3, 1, 0, -1].map(threshold)).toEqual([
      15,
      10,
      5,
      3,
      1,
      undefined,
      undefined,
    ]);
  });
  it("cuenta días civiles de Guayaquil y toma la fecha prorrogada", () => {
    expect(day(new Date("2026-12-06T03:00:00Z"))).toBe("2026-12-05");
    expect(remaining("2026-12-05", new Date("2026-12-17T13:00:00Z"))).toBe(12);
    expect(remaining("2026-12-05", new Date("2026-12-22T13:00:00Z"))).toBe(17);
  });
});
