BEGIN;

ALTER TABLE "Seguimiento" ADD COLUMN "numeroSeguimiento" TEXT;

-- Conserva el número que ya se publicó en trazabilidad.
WITH publicados AS (
    SELECT DISTINCT ON (payload #>> '{data,seguimientoId}')
        payload #>> '{data,seguimientoId}' AS id,
        payload #>> '{data,numeroSeguimiento}' AS numero
    FROM outbox_event
    WHERE event_type = 'seguimiento.registrado.v1'
      AND payload #>> '{data,numeroSeguimiento}' IS NOT NULL
    ORDER BY payload #>> '{data,seguimientoId}', created_at, event_id
)
UPDATE "Seguimiento" AS seguimiento
SET "numeroSeguimiento" = publicados.numero
FROM publicados
WHERE seguimiento.id::text = publicados.id;

-- Los seguimientos anteriores al evento numerado ocupan los huecos de su caso.
WITH pendientes AS (
    SELECT id, "casoId",
           row_number() OVER (PARTITION BY "casoId" ORDER BY "registradoEn", id) AS orden
    FROM "Seguimiento"
    WHERE "numeroSeguimiento" IS NULL
), casos_pendientes AS (
    SELECT DISTINCT "casoId" FROM pendientes
), disponibles AS (
    SELECT caso.id AS "casoId", candidato.numero,
           row_number() OVER (PARTITION BY caso.id ORDER BY secuencia.valor) AS orden
    FROM casos_pendientes
    JOIN "Caso" AS caso ON caso.id = casos_pendientes."casoId"
    CROSS JOIN LATERAL generate_series(1, caso."ultimoSeguimiento") AS secuencia(valor)
    CROSS JOIN LATERAL (
        SELECT caso.numero || '-' ||
               lpad(secuencia.valor::text, greatest(2, length(secuencia.valor::text)), '0') AS numero
    ) AS candidato
    WHERE NOT EXISTS (
        SELECT 1 FROM "Seguimiento" AS previo
        WHERE previo."casoId" = caso.id AND previo."numeroSeguimiento" = candidato.numero
    )
)
UPDATE "Seguimiento" AS seguimiento
SET "numeroSeguimiento" = disponibles.numero
FROM pendientes
JOIN disponibles USING ("casoId", orden)
WHERE seguimiento.id = pendientes.id;

ALTER TABLE "Seguimiento" ALTER COLUMN "numeroSeguimiento" SET NOT NULL;
CREATE UNIQUE INDEX "Seguimiento_numeroSeguimiento_key" ON "Seguimiento"("numeroSeguimiento");

COMMIT;
