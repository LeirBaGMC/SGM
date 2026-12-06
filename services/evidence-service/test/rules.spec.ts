import { nextVersion } from "../src/domain/evidence.service";
import { inspect, MB } from "../src/domain/storage";
describe("reglas de evidencias", () => {
  it("crea versión 1 y permite una nueva solo tras rechazo", () => {
    expect(nextVersion()).toBe(1);
    expect(nextVersion({ version: 2, estado: "RECHAZADA" })).toBe(3);
    expect(() => nextVersion({ version: 2, estado: "EN_REVISION" })).toThrow();
    expect(() => nextVersion({ version: 2, estado: "APROBADA" })).toThrow();
  });
  it("detecta PDF renombrado y rechaza un archivo falso", async () => {
    await expect(
      inspect(
        { originalname: "imagen.png", buffer: Buffer.from("%PDF-1.7\n") },
        false,
      ),
    ).resolves.toMatchObject({ tipoMime: "application/pdf" });
    await expect(
      inspect(
        { originalname: "falso.pdf", buffer: Buffer.from("no es un pdf") },
        false,
      ),
    ).rejects.toMatchObject({ status: 422 });
  });
  it("aplica los límites de 10 y 25 MiB", async () => {
    const file = { originalname: "x.pdf", buffer: Buffer.alloc(10 * MB + 1) };
    file.buffer.write("%PDF-1.7\n");
    await expect(inspect(file, false)).rejects.toMatchObject({ status: 413 });
    await expect(inspect(file, true)).resolves.toMatchObject({
      tamanioBytes: 10 * MB + 1,
    });
    file.buffer = Buffer.alloc(25 * MB + 1);
    file.buffer.write("%PDF-1.7\n");
    await expect(inspect(file, true)).rejects.toMatchObject({ status: 413 });
  });
});
