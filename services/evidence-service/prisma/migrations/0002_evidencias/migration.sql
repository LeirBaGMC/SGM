-- CreateTable
CREATE TABLE "DocumentoPersonal" (
    "id" UUID NOT NULL,
    "postulanteId" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "archivo" JSONB NOT NULL,
    "objeto" TEXT NOT NULL,
    "cargadoEn" TIMESTAMPTZ(6) NOT NULL,
    "aggregateVersion" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "DocumentoPersonal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Evidencia" (
    "id" UUID NOT NULL,
    "inscripcionId" UUID NOT NULL,
    "actividadId" UUID NOT NULL,
    "postulanteId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "estado" TEXT NOT NULL,
    "comentarioPostulante" TEXT,
    "archivo" JSONB NOT NULL,
    "objeto" TEXT NOT NULL,
    "cargadaEn" TIMESTAMPTZ(6) NOT NULL,
    "observacion" TEXT,
    "revisadoPor" UUID,
    "revisadoEn" TIMESTAMPTZ(6),
    "aggregateVersion" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Evidencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InscripcionProyectada" (
    "id" UUID NOT NULL,
    "postulanteId" UUID NOT NULL,
    "programaId" UUID,
    "cursoId" UUID,
    "tutorId" UUID,
    "estado" TEXT,
    "version" INTEGER NOT NULL,
    "tutorVersion" INTEGER NOT NULL DEFAULT 0,
    "estadoVersion" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "InscripcionProyectada_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActividadProyectada" (
    "id" UUID NOT NULL,
    "cursoId" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "eliminada" BOOLEAN NOT NULL,
    "version" INTEGER NOT NULL,

    CONSTRAINT "ActividadProyectada_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgramaProyectado" (
    "id" UUID NOT NULL,
    "coordinadorIds" UUID[],
    "version" INTEGER NOT NULL,

    CONSTRAINT "ProgramaProyectado_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DocumentoPersonal_objeto_key" ON "DocumentoPersonal"("objeto");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentoPersonal_postulanteId_tipo_numero_key" ON "DocumentoPersonal"("postulanteId", "tipo", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "Evidencia_objeto_key" ON "Evidencia"("objeto");

-- CreateIndex
CREATE INDEX "Evidencia_inscripcionId_estado_idx" ON "Evidencia"("inscripcionId", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "Evidencia_inscripcionId_actividadId_version_key" ON "Evidencia"("inscripcionId", "actividadId", "version");

-- CreateIndex
CREATE INDEX "InscripcionProyectada_postulanteId_idx" ON "InscripcionProyectada"("postulanteId");

-- CreateIndex
CREATE INDEX "InscripcionProyectada_tutorId_idx" ON "InscripcionProyectada"("tutorId");

