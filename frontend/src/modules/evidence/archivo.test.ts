import { describe, expect, it } from "vitest";
import { errorArchivo, tamano } from "./archivo";

const archivo = (nombre: string, bytes: number) => new File([new Uint8Array(bytes)], nombre);

describe("validación del archivo de evidencia", () => {
  it("certificado: solo PDF hasta 10 MB", () => {
    expect(errorArchivo(archivo("cert.PDF", 1000), "CERTIFICADO")).toBeNull();
    expect(errorArchivo(archivo("cert.zip", 1000), "CERTIFICADO")).toBe("El archivo debe ser PDF de hasta 10 MB.");
    expect(errorArchivo(archivo("cert.pdf", 11 * 1024 * 1024), "CERTIFICADO")).toBe("El archivo pesa 11.0 MB; el máximo es 10 MB.");
  });

  it("proyecto: PDF o ZIP hasta 25 MB", () => {
    expect(errorArchivo(archivo("proyecto.zip", 20 * 1024 * 1024), "PROYECTO")).toBeNull();
    expect(errorArchivo(archivo("proyecto.docx", 10), "PROYECTO")).toBe("El archivo debe ser PDF o ZIP de hasta 25 MB.");
  });

  it("pide un archivo y rechaza vacíos", () => {
    expect(errorArchivo(null, "PROYECTO")).toBe("Elige un archivo.");
    expect(errorArchivo(archivo("x.pdf", 0), "CERTIFICADO")).toBe("El archivo está vacío.");
  });

  it("muestra el tamaño legible", () => {
    expect(tamano(2048)).toBe("2 KB");
    expect(tamano(3 * 1024 * 1024)).toBe("3.0 MB");
  });
});
