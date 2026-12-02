/* Autora: Katty Yautibug
   Proyecto: Sistema de Gestión de Cursos Preparatorios
   Motor: PostgreSQL 16 (Amazon RDS) con pgvector */

CREATE EXTENSION IF NOT EXISTS vector;

/* ===== 1. CATÁLOGOS ===== */
CREATE TABLE rol                (id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL);
CREATE TABLE tipo_documento     (id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL);
CREATE TABLE tipo_actividad     (id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL);
CREATE TABLE estado_inscripcion (id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL);
CREATE TABLE estado_evidencia   (id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL);
CREATE TABLE tipo_contacto      (id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL);
CREATE TABLE estado_caso        (id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL);
CREATE TABLE nivel_riesgo       (id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL);
CREATE TABLE tipo_notificacion  (id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL);

INSERT INTO rol VALUES (1,'ADMIN','Administrador'),(2,'COORDINADOR','Coordinador de Programa'),(3,'TUTOR','Tutor'),(4,'POSTULANTE','Postulante');
INSERT INTO tipo_actividad VALUES (1,'CERTIFICADO','Certificado PDF'),(2,'PROYECTO','Proyecto');
INSERT INTO estado_inscripcion VALUES (1,'ACTIVA','Activa'),(2,'APROBADA','Aprobada'),(3,'REPROBADA','Reprobada'),(4,'RETIRADA','Retirada');
INSERT INTO estado_evidencia VALUES (1,'EN_REVISION','En revisión'),(2,'APROBADA','Aprobada'),(3,'RECHAZADA','Rechazada');
INSERT INTO tipo_contacto VALUES (1,'LLAMADA','Llamada telefónica'),(2,'CORREO','Correo electrónico'),(3,'WHATSAPP','WhatsApp'),(4,'VIDEO','Videoconferencia'),(5,'PRESENCIAL','Reunión presencial');
INSERT INTO estado_caso VALUES (1,'ABIERTO','Abierto'),(2,'EN_PROCESO','En proceso'),(3,'SIN_RESPUESTA','Sin respuesta'),(4,'CERRADO','Cerrado');
INSERT INTO nivel_riesgo VALUES (1,'BAJO','Bajo'),(2,'MEDIO','Medio'),(3,'ALTO','Alto');
INSERT INTO tipo_notificacion VALUES (1,'REGISTRO','Registro exitoso'),(2,'INSCRIPCION','Inscripción'),(3,'CARGA','Carga de documentación'),(4,'REVISION','Evidencia revisada'),(5,'VENCIMIENTO','Alerta de vencimiento');

/* ===== 2. USUARIOS Y ARCHIVOS ===== */
CREATE TABLE usuario (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cognito_sub VARCHAR(64)  UNIQUE NOT NULL,
  email       VARCHAR(150) UNIQUE NOT NULL,
  nombres     VARCHAR(80)  NOT NULL,
  apellidos   VARCHAR(80)  NOT NULL,
  telefono    VARCHAR(20),
  activo      BOOLEAN      NOT NULL DEFAULT TRUE,
  creado_en   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE usuario_rol (
  usuario_id BIGINT   REFERENCES usuario(id),
  rol_id     SMALLINT REFERENCES rol(id),
  PRIMARY KEY (usuario_id, rol_id)
);

CREATE TABLE perfil_postulante (
  usuario_id          BIGINT PRIMARY KEY REFERENCES usuario(id),
  cedula              VARCHAR(13) UNIQUE NOT NULL,
  fecha_nacimiento    DATE,
  titulo_tercer_nivel VARCHAR(150),
  institucion_titulo  VARCHAR(150),
  anios_experiencia   SMALLINT CHECK (anios_experiencia >= 0),
  ciudad              VARCHAR(80)
);

/* Todo archivo en S3 se registra aquí una sola vez */
CREATE TABLE archivo (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  s3_key          VARCHAR(500) UNIQUE NOT NULL,
  nombre_original VARCHAR(255) NOT NULL,
  tipo_mime       VARCHAR(100) NOT NULL,
  tamanio_bytes   BIGINT       NOT NULL CHECK (tamanio_bytes > 0),
  sha256          CHAR(64)     NOT NULL,
  subido_por      BIGINT       NOT NULL REFERENCES usuario(id),
  subido_en       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE documento_personal (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  postulante_id     BIGINT   NOT NULL REFERENCES perfil_postulante(usuario_id),
  tipo_documento_id SMALLINT NOT NULL REFERENCES tipo_documento(id),
  archivo_id        BIGINT   NOT NULL UNIQUE REFERENCES archivo(id),
  UNIQUE (postulante_id, tipo_documento_id)
);

/* ===== 3. ESTRUCTURA ACADÉMICA ===== */
CREATE TABLE programa (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre      VARCHAR(150) UNIQUE NOT NULL,
  descripcion TEXT,
  activo      BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE programa_coordinador (
  programa_id    BIGINT REFERENCES programa(id),
  coordinador_id BIGINT REFERENCES usuario(id),
  PRIMARY KEY (programa_id, coordinador_id)
);

CREATE TABLE convocatoria (
  id                       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  programa_id              BIGINT       NOT NULL REFERENCES programa(id),
  nombre                   VARCHAR(100) NOT NULL,
  fecha_inicio             DATE         NOT NULL,
  fecha_cierre             DATE         NOT NULL,
  avance_minimo_aprobacion NUMERIC(5,2) NOT NULL DEFAULT 70 CHECK (avance_minimo_aprobacion BETWEEN 0 AND 100),
  CHECK (fecha_cierre > fecha_inicio),
  UNIQUE (programa_id, nombre)
);

CREATE TABLE curso (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  convocatoria_id BIGINT       NOT NULL REFERENCES convocatoria(id),
  nombre          VARCHAR(150) NOT NULL,
  descripcion     TEXT,
  fecha_limite    DATE         NOT NULL,
  UNIQUE (convocatoria_id, nombre)
);

CREATE TABLE actividad (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  curso_id          BIGINT       NOT NULL REFERENCES curso(id),
  tipo_actividad_id SMALLINT     NOT NULL REFERENCES tipo_actividad(id),
  nombre            VARCHAR(150) NOT NULL,
  descripcion       TEXT,
  ponderacion       NUMERIC(5,2) NOT NULL CHECK (ponderacion > 0 AND ponderacion <= 100),
  fecha_limite      DATE         NOT NULL,
  obligatoria       BOOLEAN      NOT NULL DEFAULT TRUE,
  orden             SMALLINT     NOT NULL DEFAULT 1,
  UNIQUE (curso_id, nombre),
  UNIQUE (id, curso_id)  /* permite la FK compuesta desde evidencia */
);

/* ===== 4. INSCRIPCIÓN Y EVIDENCIAS ===== */
CREATE TABLE inscripcion (
  id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  postulante_id         BIGINT      NOT NULL REFERENCES perfil_postulante(usuario_id),
  curso_id              BIGINT      NOT NULL REFERENCES curso(id),
  estado_inscripcion_id SMALLINT    NOT NULL DEFAULT 1 REFERENCES estado_inscripcion(id),
  fecha_inscripcion     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (postulante_id, curso_id),
  UNIQUE (id, curso_id)
);

CREATE TABLE historial_estado_inscripcion (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  inscripcion_id     BIGINT      NOT NULL REFERENCES inscripcion(id),
  estado_anterior_id SMALLINT    REFERENCES estado_inscripcion(id),
  estado_nuevo_id    SMALLINT    NOT NULL REFERENCES estado_inscripcion(id),
  motivo             TEXT,
  cambiado_por       BIGINT      REFERENCES usuario(id),
  cambiado_en        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE asignacion_tutor (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  inscripcion_id BIGINT      NOT NULL REFERENCES inscripcion(id),
  tutor_id       BIGINT      NOT NULL REFERENCES usuario(id),
  asignado_por   BIGINT      NOT NULL REFERENCES usuario(id),
  desde          TIMESTAMPTZ NOT NULL DEFAULT now(),
  hasta          TIMESTAMPTZ,
  CHECK (hasta IS NULL OR hasta > desde)
);
/* Solo un tutor activo por inscripción */
CREATE UNIQUE INDEX ux_tutor_activo ON asignacion_tutor(inscripcion_id) WHERE hasta IS NULL;

CREATE TABLE evidencia (
  id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  inscripcion_id        BIGINT   NOT NULL,
  actividad_id          BIGINT   NOT NULL,
  curso_id              BIGINT   NOT NULL,
  version               SMALLINT NOT NULL DEFAULT 1 CHECK (version >= 1),
  archivo_id            BIGINT   NOT NULL UNIQUE REFERENCES archivo(id),
  estado_evidencia_id   SMALLINT NOT NULL DEFAULT 1 REFERENCES estado_evidencia(id),
  comentario_postulante TEXT,
  UNIQUE (inscripcion_id, actividad_id, version),
  /* Garantiza que la actividad sea del mismo curso de la inscripción */
  FOREIGN KEY (inscripcion_id, curso_id) REFERENCES inscripcion(id, curso_id),
  FOREIGN KEY (actividad_id, curso_id)   REFERENCES actividad(id, curso_id)
);

CREATE TABLE revision_evidencia (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  evidencia_id        BIGINT      NOT NULL REFERENCES evidencia(id),
  revisor_id          BIGINT      NOT NULL REFERENCES usuario(id),
  estado_evidencia_id SMALLINT    NOT NULL REFERENCES estado_evidencia(id),
  observacion         TEXT,
  revisado_en         TIMESTAMPTZ NOT NULL DEFAULT now()
);

/* ===== 5. SEGUIMIENTO ===== */
CREATE TABLE seguimiento (
  id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  inscripcion_id       BIGINT      NOT NULL REFERENCES inscripcion(id),
  numero               INT         NOT NULL,
  tutor_id             BIGINT      NOT NULL REFERENCES usuario(id),
  tipo_contacto_id     SMALLINT    NOT NULL REFERENCES tipo_contacto(id),
  fecha_hora           TIMESTAMPTZ NOT NULL,
  accion_realizada     TEXT        NOT NULL,
  resultado            TEXT,
  observaciones        TEXT,
  recomendaciones      TEXT,
  proxima_accion       TEXT,
  fecha_proxima_accion DATE,
  respuesta_postulante TEXT,
  fecha_respuesta      TIMESTAMPTZ,
  estado_caso_id       SMALLINT    NOT NULL DEFAULT 1 REFERENCES estado_caso(id),
  registrado_en        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (inscripcion_id, numero)
);

CREATE TABLE compromiso (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  seguimiento_id BIGINT  NOT NULL REFERENCES seguimiento(id),
  descripcion    TEXT    NOT NULL,
  fecha_limite   DATE,
  cumplido       BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE seguimiento_adjunto (
  seguimiento_id BIGINT REFERENCES seguimiento(id),
  archivo_id     BIGINT REFERENCES archivo(id),
  PRIMARY KEY (seguimiento_id, archivo_id)
);

/* ===== 6. RIESGO Y NOTIFICACIONES ===== */
/* Foto diaria del riesgo, sirve para ver la evolución */
CREATE TABLE evaluacion_riesgo (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  inscripcion_id  BIGINT       NOT NULL REFERENCES inscripcion(id),
  nivel_riesgo_id SMALLINT     NOT NULL REFERENCES nivel_riesgo(id),
  avance_real     NUMERIC(5,2) NOT NULL,
  avance_esperado NUMERIC(5,2) NOT NULL,
  motivo          TEXT         NOT NULL,
  evaluado_en     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE notificacion (
  id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  destinatario_id      BIGINT       NOT NULL REFERENCES usuario(id),
  inscripcion_id       BIGINT       REFERENCES inscripcion(id),
  tipo_notificacion_id SMALLINT     NOT NULL REFERENCES tipo_notificacion(id),
  asunto               VARCHAR(200) NOT NULL,
  clave_idempotencia   VARCHAR(150) UNIQUE NOT NULL,  /* ej: VENC-insc12-act5-d3 */
  estado               VARCHAR(10)  NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE','ENVIADA','FALLIDA')),
  ses_message_id       VARCHAR(100),
  creada_en            TIMESTAMPTZ  NOT NULL DEFAULT now(),
  enviada_en           TIMESTAMPTZ
);

/* ===== 7. PARÁMETROS, AUDITORÍA Y REPORTES ===== */
CREATE TABLE parametro (
  clave           VARCHAR(50) PRIMARY KEY,
  valor           VARCHAR(100) NOT NULL,
  tipo_dato       VARCHAR(10)  NOT NULL CHECK (tipo_dato IN ('INT','DECIMAL','TEXT','BOOL')),
  descripcion     TEXT,
  actualizado_por BIGINT REFERENCES usuario(id),
  actualizado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO parametro (clave, valor, tipo_dato, descripcion) VALUES
('DIAS_INACTIVIDAD_RIESGO_ALTO','7','INT','Días sin actividad para riesgo alto'),
('SEGUIMIENTOS_SIN_RESPUESTA_ALTO','2','INT','Seguimientos sin respuesta para riesgo alto'),
('BRECHA_AVANCE_RIESGO_MEDIO','20','DECIMAL','Puntos bajo el avance esperado'),
('TAMANIO_MAX_ARCHIVO_MB','10','INT','Tamaño máximo por archivo');

CREATE TABLE bitacora_auditoria (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id     BIGINT REFERENCES usuario(id),
  accion         VARCHAR(10) NOT NULL CHECK (accion IN ('INSERT','UPDATE','DELETE','LOGIN','EXPORT')),
  entidad        VARCHAR(60) NOT NULL,
  entidad_id     BIGINT,
  valor_anterior JSONB,
  valor_nuevo    JSONB,
  ip             INET,
  ocurrido_en    TIMESTAMPTZ NOT NULL DEFAULT now()
);

/* La bitácora no se puede editar ni borrar */
CREATE FUNCTION fn_bloquear_cambios() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'La bitácora de auditoría es inmutable';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_bitacora_inmutable BEFORE UPDATE OR DELETE ON bitacora_auditoria FOR EACH ROW EXECUTE FUNCTION fn_bloquear_cambios();

CREATE TABLE reporte_generado (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tipo           VARCHAR(20) NOT NULL CHECK (tipo IN ('INDIVIDUAL','MATRIZ','TRAZABILIDAD')),
  formato        VARCHAR(4)  NOT NULL CHECK (formato IN ('PDF','XLSX')),
  filtros        JSONB,
  estado         VARCHAR(10) NOT NULL DEFAULT 'EN_COLA' CHECK (estado IN ('EN_COLA','LISTO','ERROR')),
  archivo_id     BIGINT REFERENCES archivo(id),
  solicitado_por BIGINT NOT NULL REFERENCES usuario(id),
  solicitado_en  TIMESTAMPTZ NOT NULL DEFAULT now(),
  terminado_en   TIMESTAMPTZ
);

/* ===== 8. FAQ, CONOCIMIENTO Y CHATBOT ===== */
CREATE TABLE categoria_faq (
  id     SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre VARCHAR(80) UNIQUE NOT NULL
);

CREATE TABLE faq (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  categoria_id   SMALLINT    NOT NULL REFERENCES categoria_faq(id),
  programa_id    BIGINT      REFERENCES programa(id),  /* NULL = aplica a todos */
  pregunta       TEXT        NOT NULL,
  respuesta      TEXT        NOT NULL,
  publicada      BOOLEAN     NOT NULL DEFAULT FALSE,  /* FALSE = borrador, el bot igual la usa */
  creado_por     BIGINT      NOT NULL REFERENCES usuario(id),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

/* Lo que el bot puede leer: una FAQ, una sección del manual o reglamento, o un curso */
CREATE TABLE fuente_conocimiento (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  faq_id         BIGINT REFERENCES faq(id),
  archivo_id     BIGINT REFERENCES archivo(id),
  curso_id       BIGINT REFERENCES curso(id),
  titulo         VARCHAR(200) NOT NULL,
  actualizado_en TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(faq_id, archivo_id, curso_id) = 1)  /* exactamente un origen */
);

CREATE TABLE fragmento_conocimiento (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fuente_id BIGINT      NOT NULL REFERENCES fuente_conocimiento(id) ON DELETE CASCADE,
  orden     INT         NOT NULL,
  contenido TEXT        NOT NULL,
  embedding vector(768) NOT NULL,  /* tamaño de EmbeddingGemma */
  UNIQUE (fuente_id, orden)
);

CREATE TABLE chat_conversacion (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id  BIGINT      NOT NULL REFERENCES usuario(id),
  iniciada_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE chat_mensaje (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversacion_id BIGINT      NOT NULL REFERENCES chat_conversacion(id),
  emisor          VARCHAR(10) NOT NULL CHECK (emisor IN ('USUARIO','BOT')),
  contenido       TEXT        NOT NULL,
  util            BOOLEAN,  /* TRUE útil, FALSE no útil, NULL sin calificar */
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE chat_mensaje_fuente (
  mensaje_id   BIGINT REFERENCES chat_mensaje(id),
  fragmento_id BIGINT REFERENCES fragmento_conocimiento(id),
  PRIMARY KEY (mensaje_id, fragmento_id)
);

/* Pregunta que el bot no supo, escalada por correo al coordinador */
CREATE TABLE consulta_escalada (
  id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo                  VARCHAR(20) UNIQUE NOT NULL,  /* ej: CONS-000128, va en el asunto */
  pregunta_representativa TEXT        NOT NULL,
  embedding               vector(768) NOT NULL,  /* agrupa preguntas similares */
  programa_id             BIGINT      REFERENCES programa(id),
  coordinador_id          BIGINT      NOT NULL REFERENCES usuario(id),
  estado                  VARCHAR(12) NOT NULL DEFAULT 'ENVIADA' CHECK (estado IN ('ENVIADA','RESPONDIDA','DESCARTADA')),
  respuesta               TEXT,
  faq_generada_id         BIGINT      REFERENCES faq(id),
  enviada_en              TIMESTAMPTZ NOT NULL DEFAULT now(),
  respondida_en           TIMESTAMPTZ
);

/* Mensajes de distintos postulantes agrupados en una misma consulta */
CREATE TABLE consulta_escalada_mensaje (
  consulta_id BIGINT NOT NULL REFERENCES consulta_escalada(id),
  mensaje_id  BIGINT NOT NULL UNIQUE REFERENCES chat_mensaje(id),
  PRIMARY KEY (consulta_id, mensaje_id)
);

/* ===== 9. ÍNDICES ===== */
CREATE INDEX ix_inscripcion_curso   ON inscripcion(curso_id);
CREATE INDEX ix_evidencia_insc      ON evidencia(inscripcion_id, actividad_id);
CREATE INDEX ix_seguimiento_insc    ON seguimiento(inscripcion_id, fecha_hora);
CREATE INDEX ix_riesgo_insc         ON evaluacion_riesgo(inscripcion_id, evaluado_en DESC);
CREATE INDEX ix_notif_destinatario  ON notificacion(destinatario_id);
CREATE INDEX ix_bitacora_entidad    ON bitacora_auditoria(entidad, entidad_id);
CREATE INDEX ix_fragmento_embedding ON fragmento_conocimiento USING hnsw (embedding vector_cosine_ops);
CREATE INDEX ix_consulta_embedding  ON consulta_escalada USING hnsw (embedding vector_cosine_ops);

/* ===== 10. VISTAS ===== */
/* Avance = suma de ponderaciones cuya última versión está aprobada */
CREATE VIEW v_avance_inscripcion AS
SELECT i.id AS inscripcion_id, COALESCE(SUM(a.ponderacion) FILTER (WHERE ee.codigo = 'APROBADA'), 0) AS avance, COUNT(a.id) FILTER (WHERE ee.codigo IS DISTINCT FROM 'APROBADA') AS actividades_pendientes
FROM inscripcion i
JOIN actividad a ON a.curso_id = i.curso_id
LEFT JOIN LATERAL (SELECT e.estado_evidencia_id FROM evidencia e WHERE e.inscripcion_id = i.id AND e.actividad_id = a.id ORDER BY e.version DESC LIMIT 1) ult ON TRUE
LEFT JOIN estado_evidencia ee ON ee.id = ult.estado_evidencia_id
GROUP BY i.id;

/* Línea de tiempo cronológica, sin duplicar datos */
CREATE VIEW v_historial AS
SELECT s.inscripcion_id, s.fecha_hora AS fecha, 'SEGUIMIENTO' AS tipo, tc.nombre || ': ' || s.accion_realizada AS descripcion, s.tutor_id AS actor_id
FROM seguimiento s JOIN tipo_contacto tc ON tc.id = s.tipo_contacto_id
UNION ALL
SELECT e.inscripcion_id, ar.subido_en, 'ENTREGA', a.nombre || ' v' || e.version, ar.subido_por
FROM evidencia e JOIN archivo ar ON ar.id = e.archivo_id JOIN actividad a ON a.id = e.actividad_id
UNION ALL
SELECT e.inscripcion_id, r.revisado_en, 'REVISION', ee.nombre || COALESCE(': ' || r.observacion, ''), r.revisor_id
FROM revision_evidencia r JOIN evidencia e ON e.id = r.evidencia_id JOIN estado_evidencia ee ON ee.id = r.estado_evidencia_id
UNION ALL
SELECT n.inscripcion_id, n.enviada_en, 'CORREO', n.asunto, NULL
FROM notificacion n WHERE n.inscripcion_id IS NOT NULL AND n.estado = 'ENVIADA'
UNION ALL
SELECT h.inscripcion_id, h.cambiado_en, 'CAMBIO_ESTADO', ei.nombre, h.cambiado_por
FROM historial_estado_inscripcion h JOIN estado_inscripcion ei ON ei.id = h.estado_nuevo_id;
