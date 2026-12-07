-- CreateTable
CREATE TABLE "Proyeccion" (
    "tipo" TEXT NOT NULL,
    "id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "datos" JSONB NOT NULL,

    CONSTRAINT "Proyeccion_pkey" PRIMARY KEY ("tipo","id")
);

-- CreateTable
CREATE TABLE "Notificacion" (
    "id" UUID NOT NULL,
    "origen" TEXT NOT NULL,
    "destinatarioId" UUID NOT NULL,
    "postulanteId" UUID NOT NULL,
    "inscripcionId" UUID,
    "programaId" UUID,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "mensaje" TEXT NOT NULL,
    "leida" BOOLEAN NOT NULL DEFAULT false,
    "creadaEn" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leidaEn" TIMESTAMPTZ(6),

    CONSTRAINT "Notificacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Correo" (
    "id" UUID NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'PENDING',
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "idMensajeProveedor" TEXT,
    "diasRestantes" INTEGER,
    "creadoEn" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "enviadoEn" TIMESTAMPTZ(6),
    "siguiente" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Correo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RevisionDiaria" (
    "fecha" TEXT NOT NULL,
    "id" UUID NOT NULL,

    CONSTRAINT "RevisionDiaria_pkey" PRIMARY KEY ("fecha")
);

-- CreateTable
CREATE TABLE "Recordatorio" (
    "inscripcionId" UUID NOT NULL,
    "actividadId" UUID NOT NULL,
    "umbral" INTEGER NOT NULL,
    "fechaLimiteEfectiva" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Recordatorio_pkey" PRIMARY KEY ("inscripcionId","actividadId","umbral","fechaLimiteEfectiva")
);

-- CreateIndex
CREATE INDEX "Notificacion_destinatarioId_leida_idx" ON "Notificacion"("destinatarioId", "leida");

-- CreateIndex
CREATE UNIQUE INDEX "Notificacion_origen_destinatarioId_key" ON "Notificacion"("origen", "destinatarioId");

-- CreateIndex
CREATE INDEX "Correo_estado_siguiente_idx" ON "Correo"("estado", "siguiente");

-- CreateIndex
CREATE UNIQUE INDEX "RevisionDiaria_id_key" ON "RevisionDiaria"("id");

-- AddForeignKey
ALTER TABLE "Correo" ADD CONSTRAINT "Correo_id_fkey" FOREIGN KEY ("id") REFERENCES "Notificacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
