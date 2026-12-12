ALTER TABLE "Caso" ADD COLUMN "ultimoSeguimiento" INTEGER NOT NULL DEFAULT 0;

UPDATE "Caso" AS caso
SET "ultimoSeguimiento" = conteo.total
FROM (
    SELECT "casoId", COUNT(*)::INTEGER AS total
    FROM "Seguimiento"
    GROUP BY "casoId"
) AS conteo
WHERE caso.id = conteo."casoId";
