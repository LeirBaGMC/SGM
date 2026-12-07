-- CreateTable
CREATE TABLE "Proyeccion" (
    "tipo" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "datos" JSONB NOT NULL,
    "version" INTEGER NOT NULL,

    CONSTRAINT "Proyeccion_pkey" PRIMARY KEY ("tipo","id")
);

-- CreateTable
CREATE TABLE "Calculo" (
    "id" UUID NOT NULL,
    "avance" JSONB NOT NULL,
    "riesgo" JSONB NOT NULL,
    "version" INTEGER NOT NULL,
    "evaluadoEn" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Calculo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecuenciaCaso" (
    "anio" INTEGER NOT NULL,
    "valor" INTEGER NOT NULL,

    CONSTRAINT "SecuenciaCaso_pkey" PRIMARY KEY ("anio")
);

-- CreateTable
CREATE TABLE "Caso" (
    "id" UUID NOT NULL,
    "numero" TEXT NOT NULL,
    "inscripcionId" UUID NOT NULL,
    "postulanteId" UUID NOT NULL,
    "tutorId" UUID NOT NULL,
    "motivo" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'ABIERTO',
    "abiertoEn" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cerradoEn" TIMESTAMPTZ(6),
    "aggregateVersion" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Caso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Seguimiento" (
    "id" UUID NOT NULL,
    "casoId" UUID NOT NULL,
    "inscripcionId" UUID NOT NULL,
    "postulanteId" UUID NOT NULL,
    "tutorId" UUID NOT NULL,
    "fechaHora" TIMESTAMPTZ(6) NOT NULL,
    "tipoContacto" TEXT NOT NULL,
    "accionRealizada" TEXT NOT NULL,
    "resultado" TEXT,
    "observaciones" TEXT,
    "recomendaciones" TEXT,
    "proximaAccion" TEXT,
    "fechaProximaAccion" TIMESTAMPTZ(6),
    "evidenciaId" UUID,
    "requiereRespuesta" BOOLEAN NOT NULL DEFAULT false,
    "respuestaPostulante" TEXT,
    "fechaRespuesta" TIMESTAMPTZ(6),
    "registradoEn" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aggregateVersion" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Seguimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Compromiso" (
    "id" UUID NOT NULL,
    "seguimientoId" UUID NOT NULL,
    "descripcion" TEXT NOT NULL,
    "fechaLimite" TIMESTAMPTZ(6),
    "cumplido" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Compromiso_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Caso_numero_key" ON "Caso"("numero");

-- CreateIndex
CREATE INDEX "Caso_inscripcionId_idx" ON "Caso"("inscripcionId");

-- CreateIndex
CREATE INDEX "Seguimiento_inscripcionId_idx" ON "Seguimiento"("inscripcionId");

-- CreateIndex
CREATE INDEX "Seguimiento_postulanteId_idx" ON "Seguimiento"("postulanteId");

-- CreateIndex
CREATE INDEX "Compromiso_seguimientoId_idx" ON "Compromiso"("seguimientoId");

-- AddForeignKey
ALTER TABLE "Seguimiento" ADD CONSTRAINT "Seguimiento_casoId_fkey" FOREIGN KEY ("casoId") REFERENCES "Caso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Compromiso" ADD CONSTRAINT "Compromiso_seguimientoId_fkey" FOREIGN KEY ("seguimientoId") REFERENCES "Seguimiento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
