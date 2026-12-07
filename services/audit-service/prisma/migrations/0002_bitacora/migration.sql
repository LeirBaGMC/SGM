CREATE TABLE "RegistroAuditoria" (
    "id" UUID PRIMARY KEY,
    "tipoEvento" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRol" TEXT,
    "operacion" TEXT NOT NULL,
    "recurso" TEXT NOT NULL,
    "recursoId" UUID NOT NULL,
    "postulanteId" UUID,
    "resultado" TEXT NOT NULL,
    "ocurridoEn" TIMESTAMPTZ(6) NOT NULL,
    "correlationId" UUID NOT NULL,
    "inscripcionId" UUID,
    "tipoHistorial" TEXT,
    "descripcion" TEXT,
    "tipoContacto" TEXT
);

CREATE INDEX "RegistroAuditoria_ocurridoEn_id_idx" ON "RegistroAuditoria" ("ocurridoEn", "id");
CREATE INDEX "RegistroAuditoria_postulanteId_ocurridoEn_id_idx" ON "RegistroAuditoria" ("postulanteId", "ocurridoEn", "id");

CREATE FUNCTION impedir_cambio_bitacora() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'La bitácora solo permite inserciones' USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER bitacora_solo_anexado
BEFORE UPDATE OR DELETE OR TRUNCATE ON "RegistroAuditoria"
FOR EACH STATEMENT EXECUTE FUNCTION impedir_cambio_bitacora();

CREATE TABLE "PostulanteAuditoria" ("id" UUID PRIMARY KEY);
CREATE TABLE "InscripcionAuditoria" (
    "id" UUID PRIMARY KEY,
    "postulanteId" UUID NOT NULL,
    "programaId" UUID,
    "tutorId" UUID,
    "version" INTEGER NOT NULL
);
CREATE INDEX "InscripcionAuditoria_postulanteId_idx" ON "InscripcionAuditoria" ("postulanteId");
CREATE TABLE "ProgramaAuditoria" (
    "id" UUID PRIMARY KEY,
    "coordinadorIds" UUID[] NOT NULL,
    "version" INTEGER NOT NULL
);
