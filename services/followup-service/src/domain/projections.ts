import { Injectable } from "@nestjs/common";
import { EventEnvelope, SqlExecutor } from "@sgm/events";

/**
 * Proyecciones de followup a partir de eventos (inscripcion.*, tutor.*, actividad.actualizada.v1,
 * curso.actualizado.v1, plazo.prorrogado.v1, evidencia.*, programa.coordinadores.actualizados.v1)
 * con aggregateVersion por entidad, y recálculo de avance y semáforo con src/domain/reglas.ts.
 *
 * Contrato TDD: test/followup.database.spec.ts llama a `apply` a través de processWithInbox,
 * igual que evidence-service. Codex implementa esta clase y la registra en el módulo.
 */
@Injectable()
export class Projections {
  async apply(_event: EventEnvelope, _tx: SqlExecutor): Promise<void> {
    throw new Error("No implementado: Projections.apply (TDD, ver test/followup.database.spec.ts)");
  }
}
