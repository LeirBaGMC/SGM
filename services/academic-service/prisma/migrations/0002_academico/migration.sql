-- CreateTable
CREATE TABLE "Usuario" (
    "id" UUID NOT NULL,
    "username" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "nombres" TEXT NOT NULL,
    "apellidos" TEXT NOT NULL,
    "telefono" TEXT,
    "roles" TEXT[],
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "perfilCompleto" BOOLEAN NOT NULL DEFAULT false,
    "creadoEn" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerfilPostulante" (
    "usuarioId" UUID NOT NULL,
    "tipoIdentificacion" TEXT NOT NULL,
    "numeroIdentificacion" TEXT NOT NULL,
    "fechaNacimiento" DATE,
    "tituloTercerNivel" TEXT,
    "institucionTitulo" TEXT,
    "aniosExperiencia" INTEGER,
    "ciudad" TEXT,
    "telefono" TEXT,

    CONSTRAINT "PerfilPostulante_pkey" PRIMARY KEY ("usuarioId")
);

-- CreateTable
CREATE TABLE "Consentimiento" (
    "id" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "version" TEXT NOT NULL,
    "aceptadoEn" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revocadoEn" TIMESTAMPTZ(6),
    "ip" TEXT NOT NULL,

    CONSTRAINT "Consentimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Programa" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Programa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoordinadorPrograma" (
    "programaId" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,

    CONSTRAINT "CoordinadorPrograma_pkey" PRIMARY KEY ("programaId","usuarioId")
);

-- CreateTable
CREATE TABLE "Convocatoria" (
    "id" UUID NOT NULL,
    "programaId" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "fechaInicio" TIMESTAMPTZ(6) NOT NULL,
    "fechaCierre" TIMESTAMPTZ(6) NOT NULL,
    "cupos" INTEGER NOT NULL,
    "avanceMinimo" DOUBLE PRECISION NOT NULL DEFAULT 70,
    "estado" TEXT NOT NULL DEFAULT 'BORRADOR',
    "bloqueada" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Convocatoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Curso" (
    "id" UUID NOT NULL,
    "convocatoriaId" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "fechaInicio" TIMESTAMPTZ(6) NOT NULL,
    "fechaLimite" TIMESTAMPTZ(6) NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'BORRADOR',
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Curso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Actividad" (
    "id" UUID NOT NULL,
    "cursoId" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "obligatoria" BOOLEAN NOT NULL DEFAULT true,
    "ponderacion" DOUBLE PRECISION NOT NULL,
    "fechaLimite" TIMESTAMPTZ(6) NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "eliminada" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Actividad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Parametro" (
    "clave" TEXT NOT NULL,
    "valor" TEXT NOT NULL,
    "tipoDato" TEXT NOT NULL,
    "descripcion" TEXT,
    "actualizadoEn" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Parametro_pkey" PRIMARY KEY ("clave")
);

-- CreateTable
CREATE TABLE "Postulacion" (
    "id" UUID NOT NULL,
    "postulanteId" UUID NOT NULL,
    "programaId" UUID NOT NULL,
    "creadaEn" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Postulacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Asignacion" (
    "id" UUID NOT NULL,
    "postulacionId" UUID NOT NULL,
    "postulanteId" UUID NOT NULL,
    "cursoId" UUID NOT NULL,
    "tutorId" UUID NOT NULL,
    "asignadoPor" UUID NOT NULL,
    "asignadoEn" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Asignacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inscripcion" (
    "id" UUID NOT NULL,
    "asignacionId" UUID NOT NULL,
    "postulanteId" UUID NOT NULL,
    "cursoId" UUID NOT NULL,
    "convocatoriaId" UUID NOT NULL,
    "programaId" UUID NOT NULL,
    "tutorId" UUID NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'ACTIVA',
    "inscritoPor" UUID NOT NULL,
    "motivoInscripcion" TEXT,
    "fechaInscripcion" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaLimiteEfectiva" TIMESTAMPTZ(6) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Inscripcion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Prorroga" (
    "id" UUID NOT NULL,
    "inscripcionId" UUID NOT NULL,
    "fechaLimiteAnterior" TIMESTAMPTZ(6) NOT NULL,
    "fechaLimiteNueva" TIMESTAMPTZ(6) NOT NULL,
    "motivo" TEXT NOT NULL,
    "otorgadaPor" UUID NOT NULL,
    "otorgadaEn" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vigente" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Prorroga_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CambioTutor" (
    "id" UUID NOT NULL,
    "inscripcionId" UUID NOT NULL,
    "tutorAnteriorId" UUID NOT NULL,
    "tutorId" UUID NOT NULL,
    "motivo" TEXT NOT NULL,
    "actorId" UUID NOT NULL,
    "creadoEn" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CambioTutor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_username_key" ON "Usuario"("username");

-- CreateIndex
CREATE UNIQUE INDEX "PerfilPostulante_numeroIdentificacion_key" ON "PerfilPostulante"("numeroIdentificacion");

-- CreateIndex
CREATE INDEX "Consentimiento_usuarioId_aceptadoEn_idx" ON "Consentimiento"("usuarioId", "aceptadoEn");

-- CreateIndex
CREATE UNIQUE INDEX "Programa_nombre_key" ON "Programa"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "Postulacion_postulanteId_programaId_key" ON "Postulacion"("postulanteId", "programaId");

-- CreateIndex
CREATE UNIQUE INDEX "Asignacion_postulacionId_key" ON "Asignacion"("postulacionId");

-- CreateIndex
CREATE UNIQUE INDEX "Inscripcion_asignacionId_key" ON "Inscripcion"("asignacionId");

-- CreateIndex
CREATE INDEX "Inscripcion_convocatoriaId_estado_idx" ON "Inscripcion"("convocatoriaId", "estado");

-- CreateIndex
CREATE INDEX "Inscripcion_postulanteId_idx" ON "Inscripcion"("postulanteId");

-- CreateIndex
CREATE INDEX "Inscripcion_tutorId_idx" ON "Inscripcion"("tutorId");

-- CreateIndex
CREATE INDEX "Inscripcion_programaId_idx" ON "Inscripcion"("programaId");

-- AddForeignKey
ALTER TABLE "PerfilPostulante" ADD CONSTRAINT "PerfilPostulante_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consentimiento" ADD CONSTRAINT "Consentimiento_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoordinadorPrograma" ADD CONSTRAINT "CoordinadorPrograma_programaId_fkey" FOREIGN KEY ("programaId") REFERENCES "Programa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoordinadorPrograma" ADD CONSTRAINT "CoordinadorPrograma_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Convocatoria" ADD CONSTRAINT "Convocatoria_programaId_fkey" FOREIGN KEY ("programaId") REFERENCES "Programa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Curso" ADD CONSTRAINT "Curso_convocatoriaId_fkey" FOREIGN KEY ("convocatoriaId") REFERENCES "Convocatoria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Actividad" ADD CONSTRAINT "Actividad_cursoId_fkey" FOREIGN KEY ("cursoId") REFERENCES "Curso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Postulacion" ADD CONSTRAINT "Postulacion_postulanteId_fkey" FOREIGN KEY ("postulanteId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Postulacion" ADD CONSTRAINT "Postulacion_programaId_fkey" FOREIGN KEY ("programaId") REFERENCES "Programa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asignacion" ADD CONSTRAINT "Asignacion_postulacionId_fkey" FOREIGN KEY ("postulacionId") REFERENCES "Postulacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asignacion" ADD CONSTRAINT "Asignacion_cursoId_fkey" FOREIGN KEY ("cursoId") REFERENCES "Curso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inscripcion" ADD CONSTRAINT "Inscripcion_asignacionId_fkey" FOREIGN KEY ("asignacionId") REFERENCES "Asignacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inscripcion" ADD CONSTRAINT "Inscripcion_cursoId_fkey" FOREIGN KEY ("cursoId") REFERENCES "Curso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prorroga" ADD CONSTRAINT "Prorroga_inscripcionId_fkey" FOREIGN KEY ("inscripcionId") REFERENCES "Inscripcion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

