import { Injectable } from "@nestjs/common";
import { fail } from "./storage";
const Breaker = require("opossum") as new (
  fn: (id: string) => Promise<unknown>,
  options: object,
) => { fire(id: string): Promise<unknown> };
@Injectable()
export class AcademicClient {
  private readonly breaker = new Breaker(
    async (id) => {
      const secret = process.env.INTERNAL_TOKEN;
      if (!secret || !process.env.ACADEMIC_URL)
        throw new Error("Academic sin configurar");
      const res = await fetch(
        new URL(
          "/internal/v1/inscripciones/" + encodeURIComponent(id) + "/tutor",
          process.env.ACADEMIC_URL,
        ),
        {
          signal: AbortSignal.timeout(2000),
          redirect: "error",
          headers: {
            "X-Internal-Token": secret,
          },
        },
      );
      if (!res.ok) throw new Error("Academic no disponible");
      const data = (await res.json()) as {
        inscripcionId?: unknown;
        postulanteId?: unknown;
        estadoInscripcion: string;
        tutorId?: unknown;
      } | null;
      if (
        data?.inscripcionId !== id ||
        typeof data.postulanteId !== "string" ||
        !["ACTIVA", "CANCELADA"].includes(data.estadoInscripcion) ||
        !(data.tutorId === null || typeof data.tutorId === "string")
      )
        throw new Error("Respuesta inválida de academic");
      return data;
    },
    {
      timeout: 2000,
      volumeThreshold: 3,
      errorThresholdPercentage: 50,
      resetTimeout: 10000,
    },
  );
  async confirm(id: string, tutorId: string, owner: string) {
    const result = await this.breaker
      .fire(id)
      .catch(() =>
        fail(
          403,
          "ASIGNACION_NO_VERIFICABLE",
          "No se pudo confirmar el tutor vigente.",
        ),
      );
    const data = result as {
      tutorId: string | null;
      postulanteId: string;
      estadoInscripcion: string;
    };
    return (
      data.tutorId === tutorId &&
      data.postulanteId === owner &&
      data.estadoInscripcion === "ACTIVA"
    );
  }
}
