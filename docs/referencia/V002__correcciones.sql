/* Autora: Katty Yautibug
   Proyecto: Sistema de Gestión de Cursos Preparatorios
   Migración V002: correcciones a V001 (docs/especificacion.md, sección 9).
   Motor: PostgreSQL 16 con pgvector.

   Reglas de esta migración:
   - Se aplica UNA sola vez, después de V001 y en una base ya creada por V001.
   - No abre ni cierra transacciones (igual que V001): el runner envuelve el archivo
     y su registro en una sola transacción, y eso garantiza que, si algo falla,
     no quede nada a medias. Nada aquí exige estar fuera de una transacción.
   - V001 no se edita jamás; todo cambio vive aquí.
   - Los ids de los catálogos nuevos son fijos (igual que en V001) y se usan
     en algunos CHECK y disparadores; por eso los catálogos no se renumeran. */


/* ===================================================================
   1. ZONA HORARIA (RNF-09)
   La base completa trabaja en America/Guayaquil. Afecta a las conexiones
   NUEVAS (las ya abiertas conservan su zona). Los TIMESTAMPTZ se guardan
   siempre en UTC internamente; esto solo cambia cómo se muestran/truncan.
   =================================================================== */
DO $$
BEGIN
  EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'America/Guayaquil');
END
$$;

/* ===================================================================
   2. VISTAS: se eliminan primero porque dependen de columnas que cambian.
   Se vuelven a crear al final de la migración (sección 21).
   =================================================================== */
DROP VIEW v_historial;
DROP VIEW v_avance_inscripcion;

/* ===================================================================
   3. CATÁLOGOS NUEVOS Y SEMILLAS
   Regla de buenas prácticas: los estados y tipos viven en tablas catálogo.
   =================================================================== */
CREATE TABLE estado_curso (id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL);
CREATE TABLE estado_antivirus (
    id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL
);
CREATE TABLE estado_notificacion (
    id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL
);
CREATE TABLE estado_reporte (id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL);
CREATE TABLE estado_consulta (id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL);
CREATE TABLE origen_faq (id SMALLINT PRIMARY KEY, codigo VARCHAR(30) UNIQUE NOT NULL, nombre VARCHAR(80) NOT NULL);

INSERT INTO estado_curso VALUES (1, 'BORRADOR', 'Borrador'),
(2, 'PUBLICADO', 'Publicado'),
(3, 'ARCHIVADO', 'Archivado');
INSERT INTO estado_antivirus VALUES (1, 'PENDIENTE', 'Pendiente de análisis'),
(2, 'LIMPIO', 'Limpio'),
(3, 'INFECTADO', 'Infectado');
INSERT INTO estado_notificacion VALUES (1, 'PENDIENTE', 'Pendiente'),
(2, 'ENVIADA', 'Enviada'),
(3, 'FALLIDA', 'Fallida');
INSERT INTO estado_reporte VALUES (1, 'EN_COLA', 'En cola'), (2, 'LISTO', 'Listo'), (3, 'ERROR', 'Con error');
/* PENDIENTE_ENVIO es nuevo: sirve para el límite de un correo al día por coordinador (D-12) */
INSERT INTO estado_consulta VALUES (1, 'PENDIENTE_ENVIO', 'Pendiente de envío'),
(2, 'ENVIADA', 'Enviada'),
(3, 'RESPONDIDA', 'Respondida'),
(4, 'DESCARTADA', 'Descartada');
INSERT INTO origen_faq VALUES (1, 'MANUAL', 'Creada a mano'),
(2, 'CONSULTA_ESCALADA', 'Creada desde un correo del coordinador');

/* tipo_documento estaba vacío: sin estas filas nadie podía subir documentos */
INSERT INTO tipo_documento VALUES
(1, 'CEDULA_PASAPORTE', 'Cédula o pasaporte'),
(2, 'TITULO_GRADO', 'Título de grado'),
(3, 'RECORD_ACADEMICO', 'Récord académico'),
(4, 'HOJA_VIDA', 'Hoja de vida'),
(5, 'CERTIFICADO_IDIOMA', 'Certificado de idioma'),
(6, 'CARTA_MOTIVACION', 'Carta de motivación'),
(7, 'CARTA_RECOMENDACION', 'Carta de recomendación'),
(8, 'CERTIFICADO_CURSO', 'Certificado del curso');

/* Nuevos tipos de correo del flujo de consultas escaladas */
INSERT INTO tipo_notificacion VALUES (6, 'CONSULTA_ESCALADA', 'Consulta escalada al coordinador'),
(7, 'RESPUESTA_CONSULTA', 'Respuesta a una consulta');

/* ===================================================================
   4. USUARIO: correo único sin distinguir mayúsculas
   "Ana@x.com" y "ana@x.com" eran dos cuentas distintas. Ahora son la misma.
   (El backend debe guardar el correo en minúsculas; el índice es la red de seguridad.)
   =================================================================== */
ALTER TABLE usuario DROP CONSTRAINT usuario_email_key;
CREATE UNIQUE INDEX ux_usuario_email_lower ON usuario (lower(email));

/* ===================================================================
   5. PERFIL_POSTULANTE: última actividad
   Actividad = subir archivo, actualizar avance o responder un seguimiento.
   Iniciar sesión NO cuenta. Dos disparadores la mantienen (secciones 8 y 9);
   el backend la actualiza en las demás acciones de "actualizar avance".
   =================================================================== */
ALTER TABLE perfil_postulante ADD COLUMN ultima_actividad_en TIMESTAMPTZ;

/* ===================================================================
   6. ARCHIVO: resultado del antivirus (RNF-03)
   Un archivo nace PENDIENTE y solo se descarga cuando está LIMPIO.
   La forma de saberlo es la vista v_archivo_descargable (sección 21):
   el backend debe consultar SOLO esa vista para generar URLs de descarga.
   =================================================================== */
ALTER TABLE archivo
ADD COLUMN estado_antivirus_id SMALLINT NOT NULL DEFAULT 1 REFERENCES estado_antivirus (id),
ADD COLUMN analizado_en TIMESTAMPTZ;
/* id 1 = PENDIENTE: solo un archivo pendiente puede carecer de fecha de análisis */
ALTER TABLE archivo ADD CONSTRAINT ck_archivo_analisis_coherente
CHECK ((estado_antivirus_id = 1) = (analizado_en IS NULL));

/* ===================================================================
   7. CURSO: estado de publicación
   Al publicar, la suma de ponderaciones debe ser 100 (el backend también
   lo valida para dar un mensaje claro; aquí queda la red de seguridad).
   =================================================================== */
ALTER TABLE curso ADD COLUMN estado_curso_id SMALLINT NOT NULL DEFAULT 1 REFERENCES estado_curso (id);

CREATE FUNCTION fn_validar_publicacion_curso() RETURNS TRIGGER AS $$
DECLARE
  v_suma NUMERIC;
BEGIN
  IF NEW.estado_curso_id <> 2 THEN  /* 2 = PUBLICADO */
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.estado_curso_id = NEW.estado_curso_id THEN
      RETURN NEW;  /* ya estaba publicado: no se revalida */
    END IF;
  END IF;
  SELECT COALESCE(SUM(ponderacion), 0) INTO v_suma FROM actividad WHERE curso_id = NEW.id;
  IF v_suma <> 100 THEN
    RAISE EXCEPTION 'No se puede publicar el curso %: las ponderaciones suman % y deben sumar 100', NEW.id, v_suma
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_curso_publicacion BEFORE INSERT OR UPDATE OF estado_curso_id ON curso
FOR EACH ROW EXECUTE FUNCTION fn_validar_publicacion_curso();

/* ===================================================================
   8. EVIDENCIA: fecha propia de carga (RF-14) y disparador de actividad
   Antes la fecha solo existía en archivo.subido_en (otra tabla y otro concepto).
   =================================================================== */
ALTER TABLE evidencia ADD COLUMN cargada_en TIMESTAMPTZ;
UPDATE evidencia e SET cargada_en = a.subido_en FROM archivo AS a WHERE a.id = e.archivo_id;
ALTER TABLE evidencia ALTER COLUMN cargada_en SET NOT NULL, ALTER COLUMN cargada_en SET DEFAULT now();

/* Subir una evidencia cuenta como actividad del postulante */
CREATE FUNCTION fn_actividad_por_evidencia() RETURNS TRIGGER AS $$
BEGIN
  UPDATE perfil_postulante p
     SET ultima_actividad_en = GREATEST(COALESCE(p.ultima_actividad_en, '-infinity'::timestamptz), NEW.cargada_en)
    FROM inscripcion i
   WHERE i.id = NEW.inscripcion_id AND p.usuario_id = i.postulante_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_evidencia_actividad AFTER INSERT ON evidencia
FOR EACH ROW EXECUTE FUNCTION fn_actividad_por_evidencia();

/* ===================================================================
   9. SEGUIMIENTO: numeración por POSTULANTE (RF-23), no por inscripción
   - postulante_id con clave foránea compuesta: no puede contradecir a la inscripción.
   - numero lo asigna la base (el backend no lo envía; si lo envía, se ignora).
   - El candado asesor (advisory) por postulante evita números repetidos
     cuando dos tutores registran seguimientos a la vez.
   =================================================================== */
ALTER TABLE inscripcion ADD CONSTRAINT uq_inscripcion_id_postulante UNIQUE (id, postulante_id);

ALTER TABLE seguimiento ADD COLUMN postulante_id BIGINT;
UPDATE seguimiento s SET postulante_id = i.postulante_id FROM inscripcion AS i WHERE i.id = s.inscripcion_id;
ALTER TABLE seguimiento ALTER COLUMN postulante_id SET NOT NULL;

ALTER TABLE seguimiento DROP CONSTRAINT seguimiento_inscripcion_id_numero_key;
/* Renumera lo que ya existiera (en una base nueva no hay filas) */
WITH n AS (
    SELECT
        id,
        row_number() OVER (PARTITION BY postulante_id ORDER BY fecha_hora, id) AS rn
    FROM seguimiento
)

UPDATE seguimiento s SET numero = n.rn FROM n WHERE n.id = s.id;

/* La clave compuesta reemplaza a la simple: así el postulante siempre coincide con la inscripción */
ALTER TABLE seguimiento DROP CONSTRAINT seguimiento_inscripcion_id_fkey;
ALTER TABLE seguimiento ADD CONSTRAINT fk_seguimiento_inscripcion_postulante
FOREIGN KEY (inscripcion_id, postulante_id) REFERENCES inscripcion (id, postulante_id);
ALTER TABLE seguimiento ADD CONSTRAINT uq_seguimiento_postulante_numero UNIQUE (postulante_id, numero);

CREATE FUNCTION fn_numerar_seguimiento() RETURNS TRIGGER AS $$
BEGIN
  /* Si no viene el postulante, se toma de la inscripción */
  IF NEW.postulante_id IS NULL THEN
    SELECT postulante_id INTO NEW.postulante_id FROM inscripcion WHERE id = NEW.inscripcion_id;
  END IF;
  IF NEW.postulante_id IS NULL THEN
    RAISE EXCEPTION 'La inscripción % no existe', NEW.inscripcion_id USING ERRCODE = 'foreign_key_violation';
  END IF;
  /* Candado por postulante, se libera solo al terminar la transacción */
  PERFORM pg_advisory_xact_lock(hashtextextended('seguimiento.numero:' || NEW.postulante_id::text, 0));
  SELECT COALESCE(MAX(numero), 0) + 1 INTO NEW.numero FROM seguimiento WHERE postulante_id = NEW.postulante_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_seguimiento_numerar BEFORE INSERT ON seguimiento
FOR EACH ROW EXECUTE FUNCTION fn_numerar_seguimiento();

/* El número, el postulante y la inscripción de un seguimiento no se cambian después */
CREATE FUNCTION fn_proteger_numero_seguimiento() RETURNS TRIGGER AS $$
BEGIN
  IF NEW.numero IS DISTINCT FROM OLD.numero
     OR NEW.postulante_id IS DISTINCT FROM OLD.postulante_id
     OR NEW.inscripcion_id IS DISTINCT FROM OLD.inscripcion_id THEN
    RAISE EXCEPTION 'No se puede cambiar el número, el postulante ni la inscripción de un seguimiento';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_seguimiento_proteger BEFORE UPDATE ON seguimiento
FOR EACH ROW EXECUTE FUNCTION fn_proteger_numero_seguimiento();

/* Responder un seguimiento cuenta como actividad del postulante */
CREATE FUNCTION fn_actividad_por_respuesta() RETURNS TRIGGER AS $$
BEGIN
  UPDATE perfil_postulante p
     SET ultima_actividad_en = GREATEST(COALESCE(p.ultima_actividad_en, '-infinity'::timestamptz), NEW.fecha_respuesta)
   WHERE p.usuario_id = NEW.postulante_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_seguimiento_actividad AFTER INSERT OR UPDATE OF fecha_respuesta ON seguimiento
FOR EACH ROW WHEN (new.fecha_respuesta IS NOT NULL) EXECUTE FUNCTION fn_actividad_por_respuesta();

/* Rellena la última actividad con lo que ya existiera (en una base nueva no hace nada) */
UPDATE perfil_postulante p SET ultima_actividad_en = x.t
FROM (
    SELECT
        postulante_id,
        max(t) AS t
    FROM (
        SELECT
            i.postulante_id,
            e.cargada_en AS t
        FROM evidencia AS e
        INNER JOIN inscripcion AS i ON e.inscripcion_id = i.id
        UNION ALL
        SELECT
            s.postulante_id,
            s.fecha_respuesta
        FROM seguimiento AS s WHERE s.fecha_respuesta IS NOT NULL
    ) AS u GROUP BY postulante_id
) AS x
WHERE x.postulante_id = p.usuario_id;

/* ===================================================================
   10. ESTADOS COMO CATÁLOGO (notificacion, reporte_generado, consulta_escalada)
   Decisión: se pasan de CHECK a catálogo porque la regla de buenas prácticas
   dice "tablas catálogo para estados y tipos", porque agregar un estado
   con CHECK exige reescribir la restricción, y porque consulta_escalada
   necesita un estado nuevo (PENDIENTE_ENVIO). Es el momento más barato:
   aún no hay backend ni datos. Se dejan como CHECK los conjuntos cerrados
   que no son estados de proceso: reporte_generado.tipo/formato,
   chat_mensaje.emisor, bitacora_auditoria.accion y parametro.tipo_dato.
   =================================================================== */
ALTER TABLE notificacion ADD COLUMN estado_notificacion_id SMALLINT NOT NULL DEFAULT 1 REFERENCES estado_notificacion (
    id
);
UPDATE notificacion n SET estado_notificacion_id = en.id FROM estado_notificacion AS en WHERE en.codigo = n.estado;
ALTER TABLE notificacion DROP COLUMN estado;

ALTER TABLE reporte_generado ADD COLUMN estado_reporte_id SMALLINT NOT NULL DEFAULT 1 REFERENCES estado_reporte (id);
UPDATE reporte_generado r SET estado_reporte_id = er.id FROM estado_reporte AS er WHERE er.codigo = r.estado;
ALTER TABLE reporte_generado DROP COLUMN estado;

ALTER TABLE consulta_escalada ADD COLUMN estado_consulta_id SMALLINT NOT NULL DEFAULT 1 REFERENCES estado_consulta (id);
UPDATE consulta_escalada c SET estado_consulta_id = ec.id FROM estado_consulta AS ec WHERE ec.codigo = c.estado;
ALTER TABLE consulta_escalada DROP COLUMN estado;

/* ===================================================================
   11. PARÁMETROS (umbrales) en la tabla parametro (CLAUDE.md, regla 8)
   - La brecha de 20 puntos es el umbral de riesgo ALTO (sección 3), no MEDIO.
   - Se agregan los umbrales que faltaban y se valida que el valor
     corresponda al tipo declarado (antes se podía guardar 'abc' como INT).
   =================================================================== */
ALTER TABLE parametro DROP CONSTRAINT parametro_tipo_dato_check;
/* V001 la dejó en VARCHAR(10) y 'LISTA_TEXTO' tiene 11 caracteres */
ALTER TABLE parametro ALTER COLUMN tipo_dato TYPE VARCHAR(20);
ALTER TABLE parametro ADD CONSTRAINT ck_parametro_tipo
CHECK (tipo_dato IN ('INT', 'DECIMAL', 'TEXT', 'BOOL', 'LISTA_INT', 'LISTA_TEXTO'));
ALTER TABLE parametro ADD CONSTRAINT ck_parametro_valor_segun_tipo CHECK (
    CASE tipo_dato
        WHEN 'INT' THEN valor ~ '^-?[0-9]+$'
        WHEN 'DECIMAL' THEN valor ~ '^-?[0-9]+(\.[0-9]+)?$'
        WHEN 'BOOL' THEN valor IN ('true', 'false')
        WHEN 'LISTA_INT' THEN valor ~ '^[0-9]+(,[0-9]+)*$'
        WHEN 'LISTA_TEXTO' THEN valor ~ '^[A-Za-z0-9_]+(,[A-Za-z0-9_]+)*$'
        ELSE TRUE
    END
);

UPDATE parametro
SET
    clave = 'BRECHA_AVANCE_RIESGO_ALTO',
    descripcion = 'Brecha (avance esperado menos avance real, en puntos) por encima de la cual el riesgo es ALTO'
WHERE clave = 'BRECHA_AVANCE_RIESGO_MEDIO';
UPDATE parametro SET
    descripcion = 'Días sin actividad (subir archivo, actualizar avance o responder seguimiento) para riesgo ALTO'
WHERE clave = 'DIAS_INACTIVIDAD_RIESGO_ALTO';
UPDATE parametro SET descripcion = 'Cantidad de seguimientos sin respuesta, por postulante, para riesgo ALTO'
WHERE clave = 'SEGUIMIENTOS_SIN_RESPUESTA_ALTO';
UPDATE parametro SET descripcion = 'Tamaño máximo por archivo, en megabytes'
WHERE clave = 'TAMANIO_MAX_ARCHIVO_MB';

INSERT INTO parametro (clave, valor, tipo_dato, descripcion) VALUES
(
    'HORAS_SEGUIMIENTO_SIN_RESPUESTA',
    '72',
    'INT',
    'Horas sin respuesta del postulante para considerar un seguimiento como sin respuesta'
),
(
    'PORCENTAJE_PLAZO_SIN_EVIDENCIA',
    '50',
    'INT',
    'Porcentaje del plazo (desde la inscripción hasta la fecha límite) pasado el cual '
    'no tener ninguna evidencia es riesgo ALTO (50 = mitad del plazo)'
),
(
    'DIAS_ALERTA_VENCIMIENTO',
    '15,10,5,3,1',
    'LISTA_INT',
    'Días antes del vencimiento en que se envía una alerta, separados por coma'
),
('MINUTOS_URL_PREFIRMADA', '5', 'INT', 'Minutos de validez de las URL prefirmadas de S3 (subida y descarga)'),
('TIPOS_ARCHIVO_PERMITIDOS', 'PDF,ZIP', 'LISTA_TEXTO', 'Tipos de archivo aceptados, separados por coma'),
(
    'MAX_CORREOS_CONSULTAS_POR_COORDINADOR_DIA',
    '1',
    'INT',
    'Máximo de correos de consultas escaladas por coordinador al día (D-12)'
),
(
    'UMBRAL_SIMILITUD_CONSULTAS',
    '0.85',
    'DECIMAL',
    'Similitud coseno mínima (0 a 1) para agrupar preguntas en una misma consulta escalada'
),
(
    'MAX_CARTAS_RECOMENDACION',
    '2',
    'INT',
    'Cantidad máxima de cartas de recomendación por postulante (P-13)'
);

CREATE INDEX ix_parametro_actualizado_por ON parametro (actualizado_por);

/* ===================================================================
   12. BITÁCORA DE AUDITORÍA (RNF-04)
   - entidad_id pasa a TEXT (parámetros y claves compuestas no son números).
   - También se bloquea TRUNCATE (el disparador de V001 solo cubría UPDATE y DELETE).
   Cambiar el tipo de una columna no activa los disparadores de fila.
   =================================================================== */
DROP INDEX ix_bitacora_entidad;
ALTER TABLE bitacora_auditoria ALTER COLUMN entidad_id TYPE TEXT USING entidad_id::TEXT;
CREATE INDEX ix_bitacora_entidad ON bitacora_auditoria (entidad, entidad_id);

CREATE TRIGGER trg_bitacora_sin_truncate BEFORE TRUNCATE ON bitacora_auditoria
FOR EACH STATEMENT EXECUTE FUNCTION fn_bloquear_cambios();

/* Función genérica para otros historiales que tampoco se pueden editar ni borrar */
CREATE FUNCTION fn_bloquear_historial() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'La tabla % es un historial inmutable: solo se agregan filas', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

/* ===================================================================
   13. FAQ: categorías con código y orden, origen y revisión
   =================================================================== */
ALTER TABLE categoria_faq ADD COLUMN codigo VARCHAR(30), ADD COLUMN orden SMALLINT;
INSERT INTO categoria_faq (codigo, nombre, orden) VALUES
('ADMISION', 'Admisión', 1),
('CURSOS', 'Cursos', 2),
('DOCUMENTOS', 'Documentos', 3),
('PLAZOS_CERTIFICADOS', 'Plazos y certificados', 4),
('CUENTA_PLATAFORMA', 'Cuenta y plataforma', 5),
('OTROS', 'Otros', 6);
UPDATE categoria_faq SET codigo = 'CAT_' || id, orden = id WHERE codigo IS NULL;  /* red de seguridad */
ALTER TABLE categoria_faq ALTER COLUMN codigo SET NOT NULL, ALTER COLUMN orden SET NOT NULL;
ALTER TABLE categoria_faq ADD CONSTRAINT uq_categoria_faq_codigo UNIQUE (codigo);

/* Origen y revisión: una FAQ creada desde un correo queda sin revisar hasta
   PATCH /faq/{id}/revisar. creado_por, en ese caso, es el coordinador que respondió. */
ALTER TABLE faq
ADD COLUMN creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
ADD COLUMN origen_faq_id SMALLINT NOT NULL DEFAULT 1 REFERENCES origen_faq (id),
ADD COLUMN revisado_por BIGINT REFERENCES usuario (id),
ADD COLUMN revisado_en TIMESTAMPTZ;
ALTER TABLE faq ADD CONSTRAINT ck_faq_revision_completa CHECK ((revisado_por IS NULL) = (revisado_en IS NULL));
/* Una FAQ que nació de un correo (origen 2) no se publica sin revisión */
ALTER TABLE faq ADD CONSTRAINT ck_faq_publicada_revisada CHECK (
    NOT publicada OR origen_faq_id = 1 OR revisado_en IS NOT NULL
);

/* ===================================================================
   14. MANUAL DEL POSTULANTE (RF-40) con historial de versiones
   =================================================================== */
CREATE TABLE manual_seccion (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo VARCHAR(50) UNIQUE NOT NULL,
    titulo VARCHAR(200) NOT NULL,
    contenido TEXT NOT NULL,
    orden SMALLINT NOT NULL,
    version INT NOT NULL DEFAULT 1 CHECK (version >= 1),
    publicada BOOLEAN NOT NULL DEFAULT FALSE,
    actualizado_por BIGINT REFERENCES usuario (id),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

/* Cada versión de cada sección queda guardada y no se puede alterar */
CREATE TABLE manual_seccion_version (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    manual_seccion_id BIGINT NOT NULL REFERENCES manual_seccion (id),
    version INT NOT NULL CHECK (version >= 1),
    titulo VARCHAR(200) NOT NULL,
    contenido TEXT NOT NULL,
    creado_por BIGINT REFERENCES usuario (id),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (manual_seccion_id, version)
);

/* La versión sube sola cuando cambia el título o el contenido (el cliente no la controla) */
CREATE FUNCTION fn_manual_controlar_version() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.version := 1;
  ELSIF NEW.titulo IS DISTINCT FROM OLD.titulo OR NEW.contenido IS DISTINCT FROM OLD.contenido THEN
    NEW.version := OLD.version + 1;
  ELSE
    NEW.version := OLD.version;
  END IF;
  NEW.actualizado_en := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_manual_version_antes BEFORE INSERT OR UPDATE ON manual_seccion
FOR EACH ROW EXECUTE FUNCTION fn_manual_controlar_version();

CREATE FUNCTION fn_manual_guardar_version() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.version = OLD.version THEN
      RETURN NULL;  /* no cambió el texto: no hay versión nueva */
    END IF;
  END IF;
  INSERT INTO manual_seccion_version (manual_seccion_id, version, titulo, contenido, creado_por)
  VALUES (NEW.id, NEW.version, NEW.titulo, NEW.contenido, NEW.actualizado_por);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_manual_version_despues AFTER INSERT OR UPDATE ON manual_seccion
FOR EACH ROW EXECUTE FUNCTION fn_manual_guardar_version();

CREATE TRIGGER trg_manual_version_inmutable BEFORE UPDATE OR DELETE ON manual_seccion_version
FOR EACH ROW EXECUTE FUNCTION fn_bloquear_historial();
CREATE TRIGGER trg_manual_version_sin_truncate BEFORE TRUNCATE ON manual_seccion_version
FOR EACH STATEMENT EXECUTE FUNCTION fn_bloquear_historial();

/* Las 11 secciones del manual (especificación, sección 8). El texto real lo
   redacta la autora (pendiente de la etapa 3); quedan sin publicar. */
INSERT INTO manual_seccion (codigo, titulo, contenido, orden) VALUES
('PROCESO_ADMISION', 'Proceso de admisión', 'Pendiente de redactar.', 1),
('PROGRAMAS', 'Programas', 'Pendiente de redactar.', 2),
('CURSOS_PREPARATORIOS', 'Cursos preparatorios', 'Pendiente de redactar.', 3),
('REQUISITOS_APROBACION', 'Requisitos de aprobación', 'Pendiente de redactar.', 4),
('PLAZOS_ALERTAS', 'Plazos y alertas', 'Pendiente de redactar.', 5),
('SUBIR_EVIDENCIAS', 'Cómo subir evidencias', 'Pendiente de redactar.', 6),
('ESTADOS_EVIDENCIA', 'Estados de una evidencia', 'Pendiente de redactar.', 7),
('SEMAFORO_RIESGO', 'Semáforo de riesgo', 'Pendiente de redactar.', 8),
('CONTACTO_TUTOR', 'Contacto con el tutor', 'Pendiente de redactar.', 9),
('USO_PLATAFORMA', 'Uso de la plataforma', 'Pendiente de redactar.', 10),
('PROBLEMAS_COMUNES', 'Problemas comunes', 'Pendiente de redactar.', 11);

/* ===================================================================
   15. FUENTES DE CONOCIMIENTO: la sección del manual como origen
   Se reemplaza el CHECK de "exactamente un origen" por uno de cuatro columnas
   y se evita duplicar una fuente por cada origen.
   Decisión P-14: el bot solo indexa secciones del manual PUBLICADAS
   (manual_seccion.publicada = TRUE). Es una regla del proceso de indexado
   (backend e IA); no cambia el esquema.
   =================================================================== */
ALTER TABLE fuente_conocimiento ADD COLUMN manual_seccion_id BIGINT REFERENCES manual_seccion (id);
DO $$
DECLARE
  v_nombre TEXT;
BEGIN
  /* El CHECK de V001 no tiene nombre propio; se busca por su contenido */
  SELECT conname INTO v_nombre FROM pg_constraint
   WHERE conrelid = 'fuente_conocimiento'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ILIKE '%num_nonnulls%';
  IF v_nombre IS NULL THEN
    RAISE EXCEPTION 'No se encontró el CHECK de un solo origen en fuente_conocimiento';
  END IF;
  EXECUTE format('ALTER TABLE fuente_conocimiento DROP CONSTRAINT %I', v_nombre);
END
$$;
ALTER TABLE fuente_conocimiento ADD CONSTRAINT ck_fuente_un_origen
CHECK (num_nonnulls(faq_id, archivo_id, curso_id, manual_seccion_id) = 1);
CREATE UNIQUE INDEX ux_fuente_faq ON fuente_conocimiento (faq_id);
CREATE UNIQUE INDEX ux_fuente_archivo ON fuente_conocimiento (archivo_id);
CREATE UNIQUE INDEX ux_fuente_curso ON fuente_conocimiento (curso_id);
CREATE UNIQUE INDEX ux_fuente_manual ON fuente_conocimiento (manual_seccion_id);

/* ===================================================================
   16. CHAT: las fuentes mostradas sobreviven al reindexado
   Reindexar borra y recrea los fragmentos. Antes eso fallaba (clave foránea)
   o habría perdido las fuentes que se le mostraron al usuario.
   Ahora: id propio, copia del título, referencia a la fuente y el fragmento
   es opcional (ON DELETE SET NULL).
   =================================================================== */
ALTER TABLE chat_mensaje_fuente DROP CONSTRAINT chat_mensaje_fuente_pkey;
ALTER TABLE chat_mensaje_fuente DROP CONSTRAINT chat_mensaje_fuente_fragmento_id_fkey;
ALTER TABLE chat_mensaje_fuente
ADD COLUMN id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
ADD COLUMN fuente_id BIGINT REFERENCES fuente_conocimiento (id) ON DELETE SET NULL,
ADD COLUMN titulo_fuente VARCHAR(200);
ALTER TABLE chat_mensaje_fuente ALTER COLUMN fragmento_id DROP NOT NULL;
ALTER TABLE chat_mensaje_fuente ADD CONSTRAINT fk_chat_fuente_fragmento
FOREIGN KEY (fragmento_id) REFERENCES fragmento_conocimiento (id) ON DELETE SET NULL;
UPDATE chat_mensaje_fuente cmf SET fuente_id = fc.id, titulo_fuente = fc.titulo
FROM fragmento_conocimiento AS fr INNER JOIN fuente_conocimiento AS fc ON fr.fuente_id = fc.id
WHERE fr.id = cmf.fragmento_id;
ALTER TABLE chat_mensaje_fuente ALTER COLUMN titulo_fuente SET NOT NULL;

/* ===================================================================
   17. CONSULTA ESCALADA: código CONS-000128 (D-11) y límite diario (D-12)
   - codigo se calcula solo a partir del id (columna generada): el backend
     nunca lo envía y siempre coincide con el id.
   - Una consulta nace PENDIENTE_ENVIO; enviada_en se llena cuando sale el
     correo. Así las que no caben hoy esperan a mañana.
   - Un disparador impide pasar del máximo de correos por coordinador y por
     día (parámetro MAX_CORREOS_CONSULTAS_POR_COORDINADOR_DIA), contando el
     día en America/Guayaquil.
   =================================================================== */
ALTER TABLE consulta_escalada DROP COLUMN codigo;
ALTER TABLE consulta_escalada
ADD COLUMN codigo VARCHAR(20) GENERATED ALWAYS AS ('CONS-' || lpad(id::TEXT, 6, '0')) STORED UNIQUE NOT NULL;
ALTER TABLE consulta_escalada ALTER COLUMN enviada_en DROP NOT NULL, ALTER COLUMN enviada_en DROP DEFAULT;
/* ids: 2 ENVIADA, 3 RESPONDIDA */
ALTER TABLE consulta_escalada ADD CONSTRAINT ck_consulta_enviada_con_fecha
CHECK (estado_consulta_id NOT IN (2, 3) OR enviada_en IS NOT NULL);
ALTER TABLE consulta_escalada ADD CONSTRAINT ck_consulta_respondida_completa
CHECK (estado_consulta_id <> 3 OR (respuesta IS NOT NULL AND respondida_en IS NOT NULL));
/* Una FAQ nace de una sola consulta */
CREATE UNIQUE INDEX ux_consulta_faq_generada ON consulta_escalada (faq_generada_id);

/* Cuántos correos de consulta recibió un coordinador en un día de Ecuador */
CREATE FUNCTION fn_consultas_enviadas_dia(p_coordinador BIGINT, p_dia DATE, p_excluir BIGINT DEFAULT NULL)
RETURNS INT AS $$
  SELECT COUNT(*)::INT FROM consulta_escalada
   WHERE coordinador_id = p_coordinador
     AND enviada_en >= (p_dia::timestamp AT TIME ZONE 'America/Guayaquil')
     AND enviada_en <  ((p_dia + 1)::timestamp AT TIME ZONE 'America/Guayaquil')
     AND (p_excluir IS NULL OR id <> p_excluir);
$$ LANGUAGE sql STABLE;

/* El backend la usa para decidir si envía hoy o deja la consulta PENDIENTE_ENVIO */
CREATE FUNCTION fn_puede_enviar_consulta(p_coordinador BIGINT) RETURNS BOOLEAN AS $$
  SELECT fn_consultas_enviadas_dia(p_coordinador, (now() AT TIME ZONE 'America/Guayaquil')::date)
         < (SELECT valor::INT FROM parametro WHERE clave = 'MAX_CORREOS_CONSULTAS_POR_COORDINADOR_DIA');
$$ LANGUAGE sql STABLE;

CREATE FUNCTION fn_limitar_correos_consulta() RETURNS TRIGGER AS $$
DECLARE
  v_max   INT;
  v_dia   DATE;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.enviada_en IS NOT DISTINCT FROM NEW.enviada_en AND OLD.coordinador_id = NEW.coordinador_id THEN
      RETURN NEW;  /* no cambió nada que afecte al límite */
    END IF;
  END IF;
  /* Candado por coordinador: dos envíos simultáneos no pueden saltarse el límite */
  PERFORM pg_advisory_xact_lock(hashtextextended('consulta.correo:' || NEW.coordinador_id::text, 0));
  SELECT valor::INT INTO v_max FROM parametro WHERE clave = 'MAX_CORREOS_CONSULTAS_POR_COORDINADOR_DIA';
  IF v_max IS NULL THEN
    RAISE EXCEPTION 'Falta el parámetro MAX_CORREOS_CONSULTAS_POR_COORDINADOR_DIA';
  END IF;
  v_dia := (NEW.enviada_en AT TIME ZONE 'America/Guayaquil')::date;
  IF fn_consultas_enviadas_dia(NEW.coordinador_id, v_dia, NEW.id) >= v_max THEN
    RAISE EXCEPTION 'El coordinador % ya recibió el máximo de % correo(s) de consultas el %', NEW.coordinador_id, v_max, v_dia
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_consulta_limite_diario BEFORE INSERT OR UPDATE OF enviada_en, coordinador_id ON consulta_escalada
FOR EACH ROW WHEN (new.enviada_en IS NOT NULL) EXECUTE FUNCTION fn_limitar_correos_consulta();

/* ===================================================================
   18. CONSENTIMIENTO DE DATOS PERSONALES (D-10, P-15, LOPDP)
   - consentimiento_version: cada texto del consentimiento, con su versión.
     Un texto publicado no se edita: se crea una versión nueva.
     pendiente_revision_legal = TRUE indica que la universidad aún no revisó
     ese texto; cuando lo apruebe se crea una versión nueva con FALSE.
   - consentimiento_aceptacion: quién aceptó qué versión, cuándo y desde qué IP.
   - consentimiento_revocacion: el usuario retira su consentimiento (el texto
     dice que puede hacerlo). Una aceptación se revoca una sola vez.
   Las tres son solo de agregar (no se editan ni se borran).
   Un usuario tiene consentimiento VIGENTE si su ÚLTIMA aceptación es de la
   versión vigente (la más reciente) y no tiene revocación: ver v_consentimiento_usuario.
   =================================================================== */
CREATE TABLE consentimiento_version (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    version VARCHAR(20) UNIQUE NOT NULL,
    texto TEXT NOT NULL,
    pendiente_revision_legal BOOLEAN NOT NULL DEFAULT TRUE,
    vigente_desde TIMESTAMPTZ NOT NULL DEFAULT now(),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

/* Sin UNIQUE (usuario, versión): quien revocó debe poder volver a aceptar la misma
   versión (queda otra fila). La regla "no aceptar dos veces mientras siga vigente"
   la aplica el disparador de más abajo. */
CREATE TABLE consentimiento_aceptacion (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id BIGINT NOT NULL REFERENCES usuario (id),
    consentimiento_version_id BIGINT NOT NULL REFERENCES consentimiento_version (id),
    aceptado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    ip INET NOT NULL
);

CREATE TABLE consentimiento_revocacion (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    consentimiento_aceptacion_id BIGINT NOT NULL UNIQUE REFERENCES consentimiento_aceptacion (id),
    revocado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    ip INET NOT NULL
);

CREATE TRIGGER trg_consent_version_inmutable BEFORE UPDATE OR DELETE ON consentimiento_version
FOR EACH ROW EXECUTE FUNCTION fn_bloquear_historial();
CREATE TRIGGER trg_consent_version_sin_truncate BEFORE TRUNCATE ON consentimiento_version
FOR EACH STATEMENT EXECUTE FUNCTION fn_bloquear_historial();
CREATE TRIGGER trg_consent_aceptacion_inmutable BEFORE UPDATE OR DELETE ON consentimiento_aceptacion
FOR EACH ROW EXECUTE FUNCTION fn_bloquear_historial();
CREATE TRIGGER trg_consent_aceptacion_sin_truncate BEFORE TRUNCATE ON consentimiento_aceptacion
FOR EACH STATEMENT EXECUTE FUNCTION fn_bloquear_historial();
CREATE TRIGGER trg_consent_revocacion_inmutable BEFORE UPDATE OR DELETE ON consentimiento_revocacion
FOR EACH ROW EXECUTE FUNCTION fn_bloquear_historial();
CREATE TRIGGER trg_consent_revocacion_sin_truncate BEFORE TRUNCATE ON consentimiento_revocacion
FOR EACH STATEMENT EXECUTE FUNCTION fn_bloquear_historial();

/* No se acepta dos veces la misma versión mientras la aceptación anterior siga sin revocar.
   Candado por usuario para que dos peticiones simultáneas no dupliquen la aceptación. */
CREATE FUNCTION fn_validar_aceptacion_consentimiento() RETURNS TRIGGER AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('consentimiento.aceptacion:' || NEW.usuario_id::text, 0));
  IF EXISTS (
    SELECT 1 FROM consentimiento_aceptacion a
     WHERE a.usuario_id = NEW.usuario_id
       AND a.consentimiento_version_id = NEW.consentimiento_version_id
       AND NOT EXISTS (SELECT 1 FROM consentimiento_revocacion r WHERE r.consentimiento_aceptacion_id = a.id)
  ) THEN
    RAISE EXCEPTION 'El usuario % ya aceptó la versión % y no la ha revocado', NEW.usuario_id, NEW.consentimiento_version_id
      USING ERRCODE = 'unique_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_consent_aceptacion_validar BEFORE INSERT ON consentimiento_aceptacion
FOR EACH ROW EXECUTE FUNCTION fn_validar_aceptacion_consentimiento();

/* Texto de la autora (P-15), versión 0.1. Queda pendiente de revisión legal de la
   universidad: al aprobarse, entra como versión nueva con pendiente_revision_legal = FALSE. */
INSERT INTO consentimiento_version (version, texto, pendiente_revision_legal) VALUES
(
    '0.1',
    'Autorizo el tratamiento de mis datos personales (identificación, contacto, información académica y '
    'documentos) para gestionar mi participación en los cursos preparatorios del programa de maestría. '
    'Los datos serán usados solo para este fin, se conservarán el tiempo necesario y no se compartirán '
    'con terceros ajenos al proceso. Puedo acceder, rectificar, actualizar o eliminar mis datos, y retirar '
    'este consentimiento, conforme a la Ley Orgánica de Protección de Datos Personales del Ecuador.',
    TRUE
);

/* ===================================================================
   19. REGLAS DE DATOS ADICIONALES DETECTADAS AL REVISAR V001
   =================================================================== */
/* Tanto el avance real como el esperado van de 0 a 100. Decisión de la directora: el esperado se
   limita a 100 (cuando vence el plazo, lo esperado es 100, no más). */
ALTER TABLE evaluacion_riesgo ADD CONSTRAINT ck_riesgo_avance_real CHECK (avance_real BETWEEN 0 AND 100);
ALTER TABLE evaluacion_riesgo ADD CONSTRAINT ck_riesgo_avance_esperado CHECK (avance_esperado BETWEEN 0 AND 100);

/* ===================================================================
   19B. FLUJO DE INSCRIPCIÓN (P-02, RF-12)
   El postulante elige el programa al que aspira (postulacion_programa); el
   coordinador le asigna un curso (asignacion_curso); el postulante crea su
   inscripción sobre ese curso. En casos especiales el coordinador inscribe en
   su nombre (el backend crea la asignación y la inscripción en una misma
   transacción) y queda el motivo en la inscripción y el registro en la bitácora.
   =================================================================== */
CREATE TABLE postulacion_programa (
    postulante_id BIGINT NOT NULL REFERENCES perfil_postulante (usuario_id),
    programa_id BIGINT NOT NULL REFERENCES programa (id),
    creada_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (postulante_id, programa_id)
);

CREATE TABLE asignacion_curso (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    postulante_id BIGINT NOT NULL REFERENCES perfil_postulante (usuario_id),
    curso_id BIGINT NOT NULL REFERENCES curso (id),
    asignado_por BIGINT NOT NULL REFERENCES usuario (id),
    asignado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (postulante_id, curso_id)
);

/* La inscripción solo puede existir sobre un curso asignado. La clave foránea compuesta
   usa la acción por defecto (NO ACTION): borrar una asignación que ya tiene inscripción
   falla con 23503; solo se puede quitar una asignación antes de que exista la inscripción.
   La tabla está vacía, por eso las columnas nuevas pueden ser NOT NULL directamente. */
ALTER TABLE inscripcion
ADD COLUMN inscrito_por BIGINT NOT NULL REFERENCES usuario (id),
ADD COLUMN motivo_inscripcion TEXT;
ALTER TABLE inscripcion ADD CONSTRAINT fk_inscripcion_asignacion
FOREIGN KEY (postulante_id, curso_id) REFERENCES asignacion_curso (postulante_id, curso_id);
/* Si inscribe otra persona (el coordinador), el motivo es obligatorio y no puede estar vacío */
ALTER TABLE inscripcion ADD CONSTRAINT ck_inscripcion_motivo_si_otro CHECK (
    inscrito_por = postulante_id OR (motivo_inscripcion IS NOT NULL AND btrim(motivo_inscripcion) <> '')
);

/* ===================================================================
   19C. DOCUMENTOS PERSONALES: VARIAS CARTAS DE RECOMENDACIÓN (P-13)
   Se permiten varias cartas de recomendación (máximo en el parámetro
   MAX_CARTAS_RECOMENDACION); los demás tipos admiten un solo documento.
   Reemplazar un documento = actualizar archivo_id en la misma fila: el archivo
   anterior se conserva en la tabla archivo (por eso ya no hace falta DELETE).
   =================================================================== */
ALTER TABLE documento_personal ADD COLUMN numero SMALLINT NOT NULL DEFAULT 1;
ALTER TABLE documento_personal ADD CONSTRAINT ck_documento_numero_positivo CHECK (numero >= 1);
ALTER TABLE documento_personal DROP CONSTRAINT documento_personal_postulante_id_tipo_documento_id_key;
ALTER TABLE documento_personal ADD CONSTRAINT uq_documento_postulante_tipo_numero
UNIQUE (postulante_id, tipo_documento_id, numero);

CREATE FUNCTION fn_validar_numero_documento() RETURNS TRIGGER AS $$
DECLARE
  v_max INT;
BEGIN
  IF NEW.tipo_documento_id <> 7 THEN  /* 7 = CARTA_RECOMENDACION */
    IF NEW.numero <> 1 THEN
      RAISE EXCEPTION 'Solo las cartas de recomendación admiten más de un documento (numero debe ser 1)'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  SELECT valor::INT INTO v_max FROM parametro WHERE clave = 'MAX_CARTAS_RECOMENDACION';
  IF v_max IS NULL THEN
    RAISE EXCEPTION 'Falta el parámetro MAX_CARTAS_RECOMENDACION';
  END IF;
  IF NEW.numero > v_max THEN
    RAISE EXCEPTION 'Se permiten como máximo % cartas de recomendación (numero % excede el máximo)', v_max, NEW.numero
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_documento_numero BEFORE INSERT OR UPDATE ON documento_personal
FOR EACH ROW EXECUTE FUNCTION fn_validar_numero_documento();

/* ===================================================================
   20. ÍNDICES
   Un índice por cada clave foránea que no tenga ya uno que la cubra, más los
   de columnas de filtro de los endpoints (programa, convocatoria, tutor,
   riesgo, fechas, estado). Las claves únicas ya sirven de índice.
   =================================================================== */
/* Usuarios, archivos, documentos */
CREATE INDEX ix_usuario_rol_rol ON usuario_rol (rol_id);
CREATE INDEX ix_perfil_ultima_actividad ON perfil_postulante (ultima_actividad_en);
CREATE INDEX ix_archivo_subido_por ON archivo (subido_por);
CREATE INDEX ix_archivo_antivirus ON archivo (estado_antivirus_id);
CREATE INDEX ix_documento_tipo ON documento_personal (tipo_documento_id);
/* Académico */
CREATE INDEX ix_programa_coord_coordinador ON programa_coordinador (coordinador_id);
CREATE INDEX ix_convocatoria_fechas ON convocatoria (fecha_inicio, fecha_cierre);
CREATE INDEX ix_curso_estado ON curso (estado_curso_id);
CREATE INDEX ix_curso_fecha_limite ON curso (fecha_limite);
CREATE INDEX ix_actividad_tipo ON actividad (tipo_actividad_id);
CREATE INDEX ix_actividad_fecha_limite ON actividad (fecha_limite);
/* Inscripción y evidencias */
CREATE INDEX ix_inscripcion_estado ON inscripcion (estado_inscripcion_id);
CREATE INDEX ix_inscripcion_fecha ON inscripcion (fecha_inscripcion);
CREATE INDEX ix_hist_insc_inscripcion ON historial_estado_inscripcion (inscripcion_id, cambiado_en);
CREATE INDEX ix_hist_insc_estado_anterior ON historial_estado_inscripcion (estado_anterior_id);
CREATE INDEX ix_hist_insc_estado_nuevo ON historial_estado_inscripcion (estado_nuevo_id);
CREATE INDEX ix_hist_insc_cambiado_por ON historial_estado_inscripcion (cambiado_por);
CREATE INDEX ix_asignacion_inscripcion ON asignacion_tutor (inscripcion_id, desde);
CREATE INDEX ix_asignacion_tutor ON asignacion_tutor (tutor_id);
CREATE INDEX ix_asignacion_asignado_por ON asignacion_tutor (asignado_por);
CREATE INDEX ix_evidencia_insc_curso ON evidencia (inscripcion_id, curso_id);
CREATE INDEX ix_evidencia_actividad_curso ON evidencia (actividad_id, curso_id);
CREATE INDEX ix_evidencia_estado ON evidencia (estado_evidencia_id);
CREATE INDEX ix_evidencia_cargada ON evidencia (cargada_en);
CREATE INDEX ix_revision_evidencia ON revision_evidencia (evidencia_id, revisado_en);
CREATE INDEX ix_revision_revisor ON revision_evidencia (revisor_id);
CREATE INDEX ix_revision_estado ON revision_evidencia (estado_evidencia_id);
/* Seguimiento */
CREATE INDEX ix_seguimiento_insc_postulante ON seguimiento (inscripcion_id, postulante_id);
CREATE INDEX ix_seguimiento_tutor ON seguimiento (tutor_id, fecha_hora);
CREATE INDEX ix_seguimiento_tipo_contacto ON seguimiento (tipo_contacto_id);
CREATE INDEX ix_seguimiento_estado_caso ON seguimiento (estado_caso_id, postulante_id);
CREATE INDEX ix_compromiso_seguimiento ON compromiso (seguimiento_id);
CREATE INDEX ix_seg_adjunto_archivo ON seguimiento_adjunto (archivo_id);
/* Riesgo y notificaciones */
CREATE INDEX ix_riesgo_nivel ON evaluacion_riesgo (nivel_riesgo_id, evaluado_en DESC);
CREATE INDEX ix_riesgo_fecha ON evaluacion_riesgo (evaluado_en);
CREATE INDEX ix_notif_inscripcion ON notificacion (inscripcion_id);
CREATE INDEX ix_notif_tipo ON notificacion (tipo_notificacion_id);
CREATE INDEX ix_notif_estado ON notificacion (estado_notificacion_id, creada_en);
/* Control */
CREATE INDEX ix_bitacora_usuario ON bitacora_auditoria (usuario_id, ocurrido_en DESC);
CREATE INDEX ix_bitacora_fecha ON bitacora_auditoria (ocurrido_en);
CREATE INDEX ix_reporte_archivo ON reporte_generado (archivo_id);
CREATE INDEX ix_reporte_solicitante ON reporte_generado (solicitado_por, solicitado_en DESC);
CREATE INDEX ix_reporte_estado ON reporte_generado (estado_reporte_id);
/* FAQ, manual, conocimiento y chat */
CREATE INDEX ix_faq_categoria ON faq (categoria_id);
CREATE INDEX ix_faq_programa ON faq (programa_id);
CREATE INDEX ix_faq_creado_por ON faq (creado_por);
CREATE INDEX ix_faq_origen ON faq (origen_faq_id);
CREATE INDEX ix_faq_revisado_por ON faq (revisado_por);
/* FAQ nacidas de un correo y todavía sin revisar */
CREATE INDEX ix_faq_por_revisar ON faq (creado_en) WHERE revisado_en IS NULL AND origen_faq_id = 2;
/* Búsqueda por texto (GET /faq?q=): la consulta debe usar EXACTAMENTE esta expresión */
CREATE INDEX ix_faq_busqueda ON faq USING gin (to_tsvector('spanish', pregunta || ' ' || respuesta));
CREATE INDEX ix_manual_actualizado_por ON manual_seccion (actualizado_por);
CREATE INDEX ix_manual_version_creado_por ON manual_seccion_version (creado_por);
CREATE INDEX ix_chat_conversacion_usuario ON chat_conversacion (usuario_id, iniciada_en DESC);
CREATE INDEX ix_chat_mensaje_conversacion ON chat_mensaje (conversacion_id, creado_en);
CREATE INDEX ix_chat_fuente_mensaje ON chat_mensaje_fuente (mensaje_id);
CREATE INDEX ix_chat_fuente_fragmento ON chat_mensaje_fuente (fragmento_id);
CREATE INDEX ix_chat_fuente_fuente ON chat_mensaje_fuente (fuente_id);
CREATE INDEX ix_consulta_programa ON consulta_escalada (programa_id);
CREATE INDEX ix_consulta_coordinador ON consulta_escalada (coordinador_id, enviada_en);
CREATE INDEX ix_consulta_estado ON consulta_escalada (estado_consulta_id);
CREATE INDEX ix_consent_aceptacion_version ON consentimiento_aceptacion (consentimiento_version_id);
CREATE INDEX ix_consent_aceptacion_usuario ON consentimiento_aceptacion (usuario_id, consentimiento_version_id);
/* Inscripción, postulación y asignación de curso (las claves foráneas compuestas (postulante, curso)
   y (postulante, programa) ya las cubren la UNIQUE y la PRIMARY KEY) */
CREATE INDEX ix_postulacion_programa ON postulacion_programa (programa_id);
CREATE INDEX ix_asignacion_curso_curso ON asignacion_curso (curso_id);
CREATE INDEX ix_asignacion_curso_asignado_por ON asignacion_curso (asignado_por);
CREATE INDEX ix_inscripcion_inscrito_por ON inscripcion (inscrito_por);

/* ===================================================================
   21. VISTAS
   =================================================================== */
/* Avance = suma de ponderaciones cuya ÚLTIMA versión de evidencia está aprobada.
   Ahora incluye cursos sin actividades (avance 0, nada pendiente) e indica
   cuántas actividades y cuántas obligatorias faltan. */
CREATE VIEW v_avance_inscripcion AS
SELECT
    i.id AS inscripcion_id,
    coalesce(sum(a.ponderacion) FILTER (WHERE ee.codigo = 'APROBADA'), 0)::NUMERIC(5, 2) AS avance,
    count(a.id)::INT AS actividades_total,
    (count(a.id) FILTER (WHERE ee.codigo IS DISTINCT FROM 'APROBADA'))::INT AS actividades_pendientes,
    (
        count(a.id) FILTER (WHERE a.obligatoria AND ee.codigo IS DISTINCT FROM 'APROBADA')
    )::INT AS obligatorias_pendientes,
    (count(a.id) FILTER (WHERE a.obligatoria AND ee.codigo IS DISTINCT FROM 'APROBADA'))
    > 0 AS tiene_obligatorias_pendientes
FROM inscripcion AS i
LEFT JOIN actividad AS a ON i.curso_id = a.curso_id
LEFT JOIN LATERAL (
    SELECT e.estado_evidencia_id FROM evidencia AS e
    WHERE e.inscripcion_id = i.id AND e.actividad_id = a.id
    ORDER BY e.version DESC LIMIT 1
) AS ult ON TRUE
LEFT JOIN estado_evidencia AS ee ON ult.estado_evidencia_id = ee.id
GROUP BY i.id;

/* Línea de tiempo cronológica, sin duplicar datos. Cambios respecto a V001:
   usa el estado de notificación del catálogo y la fecha propia de la evidencia. */
CREATE VIEW v_historial AS
SELECT
    s.inscripcion_id,
    s.fecha_hora AS fecha,
    'SEGUIMIENTO' AS tipo,
    tc.nombre || ': ' || s.accion_realizada AS descripcion,
    s.tutor_id AS actor_id
FROM seguimiento AS s INNER JOIN tipo_contacto AS tc ON s.tipo_contacto_id = tc.id
UNION ALL
SELECT
    e.inscripcion_id,
    e.cargada_en,
    'ENTREGA' AS tipo,
    a.nombre || ' v' || e.version AS descripcion,
    ar.subido_por AS actor_id
FROM evidencia AS e INNER JOIN archivo AS ar ON e.archivo_id = ar.id INNER JOIN actividad AS a ON e.actividad_id = a.id
UNION ALL
SELECT
    e.inscripcion_id,
    r.revisado_en,
    'REVISION' AS tipo,
    ee.nombre || coalesce(': ' || r.observacion, '') AS descripcion,
    r.revisor_id AS actor_id
FROM revision_evidencia AS r
INNER JOIN evidencia AS e ON r.evidencia_id = e.id
INNER JOIN estado_evidencia AS ee ON r.estado_evidencia_id = ee.id
UNION ALL
SELECT
    n.inscripcion_id,
    n.enviada_en,
    'CORREO' AS tipo,
    n.asunto AS descripcion,
    NULL AS actor_id
FROM notificacion AS n INNER JOIN estado_notificacion AS en ON n.estado_notificacion_id = en.id
WHERE n.inscripcion_id IS NOT NULL AND en.codigo = 'ENVIADA'
UNION ALL
SELECT
    h.inscripcion_id,
    h.cambiado_en,
    'CAMBIO_ESTADO' AS tipo,
    ei.nombre AS descripcion,
    h.cambiado_por AS actor_id
FROM historial_estado_inscripcion AS h INNER JOIN estado_inscripcion AS ei ON h.estado_nuevo_id = ei.id;

/* Único camino para descargar: solo archivos que el antivirus declaró LIMPIOS.
   El backend NO debe generar URL de descarga para un archivo que no salga aquí. */
CREATE VIEW v_archivo_descargable AS
SELECT
    a.id AS archivo_id,
    a.s3_key,
    a.nombre_original,
    a.tipo_mime,
    a.tamanio_bytes,
    a.sha256
FROM archivo AS a INNER JOIN estado_antivirus AS ea ON a.estado_antivirus_id = ea.id
WHERE ea.codigo = 'LIMPIO';

/* Estado del consentimiento de CADA usuario, para que el backend sepa si debe pedir aceptar.
   Toma la ÚLTIMA aceptación del usuario; vigente = es de la versión más reciente ya en vigor
   y no tiene revocación. Un usuario sin aceptaciones aparece con vigente = FALSE. */
CREATE VIEW v_consentimiento_usuario AS
SELECT
    u.id AS usuario_id,
    ult.consentimiento_version_id,
    ult.version,
    ult.aceptado_en,
    ult.revocado_en,
    coalesce(
        ult.consentimiento_version_id = (
            SELECT cv.id FROM consentimiento_version AS cv
            WHERE cv.vigente_desde <= now()
            ORDER BY cv.vigente_desde DESC, cv.id DESC LIMIT 1
        )
        AND ult.revocado_en IS NULL,
        FALSE
    ) AS vigente
FROM usuario AS u
LEFT JOIN LATERAL (
    SELECT
        a.consentimiento_version_id,
        cv.version,
        a.aceptado_en,
        r.revocado_en
    FROM consentimiento_aceptacion AS a
    INNER JOIN consentimiento_version AS cv ON a.consentimiento_version_id = cv.id
    LEFT JOIN consentimiento_revocacion AS r ON a.id = r.consentimiento_aceptacion_id
    WHERE a.usuario_id = u.id
    ORDER BY a.aceptado_en DESC, a.id DESC LIMIT 1
) AS ult ON TRUE;

/* ===================================================================
   22. MÍNIMO PRIVILEGIO (buenas-practicas.md, "Seguridad y datos")
   rol_aplicacion es un rol de GRUPO sin inicio de sesión. El usuario de base
   de datos que usa el backend debe ser miembro (GRANT rol_aplicacion TO ...;
   lo hace infra/despliegue). Como no es dueño de las tablas, no puede
   borrarlas ni alterarlas (DROP/ALTER) ni hacer TRUNCATE.
   Reglas, de menos a más permiso:
   - Catálogos: solo SELECT.
   - Historiales y fotos de un momento: SELECT e INSERT (nunca se corrigen).
   - Todo lo demás: SELECT, INSERT y UPDATE. Sin DELETE: "desactivar no borra".
   - DELETE solo donde el contrato (docs/openapi.yaml) borra o reemplaza datos.
   =================================================================== */
DO $$
DECLARE
  t RECORD;
  v_solo_lectura TEXT[] := ARRAY['rol','tipo_documento','tipo_actividad','estado_inscripcion','estado_evidencia',
    'tipo_contacto','estado_caso','nivel_riesgo','tipo_notificacion','estado_curso','estado_antivirus',
    'estado_notificacion','estado_reporte','estado_consulta','origen_faq','categoria_faq'];
  v_solo_agregar TEXT[] := ARRAY['bitacora_auditoria','historial_estado_inscripcion','revision_evidencia',
    'manual_seccion_version','consentimiento_version','consentimiento_aceptacion','consentimiento_revocacion',
    'postulacion_programa',   /* el programa elegido no se cambia: se agrega una postulación nueva */
    'evaluacion_riesgo',      /* cada evaluación de riesgo es una foto: se agrega otra, no se corrige */
    'chat_mensaje_fuente'];   /* fuentes que se mostraron en una respuesta: registro histórico */
  /* Tablas donde la aplicación SÍ necesita DELETE, con la razón de cada una */
  v_con_borrado TEXT[] := ARRAY[
    'actividad',                 /* el coordinador quita actividades de un curso en borrador */
    'faq',                       /* el coordinador elimina preguntas frecuentes */
    'fuente_conocimiento',       /* se retira una fuente de conocimiento del bot */
    'fragmento_conocimiento',    /* al reindexar una fuente se reemplazan sus fragmentos */
    'programa_coordinador',      /* la lista de coordinadores de un programa se reemplaza completa */
    'usuario_rol',               /* la lista de roles de un usuario se reemplaza completa */
    'seguimiento_adjunto'];      /* el tutor quita un adjunto agregado por error al seguimiento */
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rol_aplicacion') THEN
    CREATE ROLE rol_aplicacion NOLOGIN;
  END IF;

  EXECUTE format('GRANT CONNECT ON DATABASE %I TO rol_aplicacion', current_database());
  GRANT USAGE ON SCHEMA public TO rol_aplicacion;
  REVOKE ALL ON ALL TABLES IN SCHEMA public FROM rol_aplicacion;

  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    IF t.tablename = 'migracion_aplicada' THEN
      /* Control interno del runner de migraciones: la aplicación no la toca.
         ALTER DEFAULT PRIVILEGES no la afecta porque ya existía antes de V002. */
      CONTINUE;
    ELSIF t.tablename = 'asignacion_tutor' THEN
      /* Se abren asignaciones nuevas y solo se cierra la vigente poniendo "hasta"; nada más cambia */
      GRANT SELECT, INSERT ON TABLE asignacion_tutor TO rol_aplicacion;
      GRANT UPDATE (hasta) ON TABLE asignacion_tutor TO rol_aplicacion;
    ELSIF t.tablename = 'asignacion_curso' THEN
      /* Se asigna y se puede quitar una asignación (DELETE) mientras no exista la inscripción:
         la clave foránea de inscripcion lo impide después. Nunca se edita (sin UPDATE). */
      GRANT SELECT, INSERT, DELETE ON TABLE asignacion_curso TO rol_aplicacion;
    ELSIF t.tablename = 'documento_personal' THEN
      /* Reemplazar un documento = cambiar archivo_id en la misma fila; sin DELETE (el archivo anterior se conserva) */
      GRANT SELECT, INSERT ON TABLE documento_personal TO rol_aplicacion;
      GRANT UPDATE (archivo_id) ON TABLE documento_personal TO rol_aplicacion;
    ELSIF t.tablename = ANY (v_solo_lectura) THEN
      EXECUTE format('GRANT SELECT ON TABLE %I TO rol_aplicacion', t.tablename);
    ELSIF t.tablename = ANY (v_solo_agregar) THEN
      EXECUTE format('GRANT SELECT, INSERT ON TABLE %I TO rol_aplicacion', t.tablename);
    ELSIF t.tablename = ANY (v_con_borrado) THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I TO rol_aplicacion', t.tablename);
    ELSE
      /* Incluye notificacion (cambia de estado, no se borra) y consulta_escalada_mensaje (hilo que solo crece) */
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON TABLE %I TO rol_aplicacion', t.tablename);
    END IF;
  END LOOP;

  GRANT SELECT ON v_avance_inscripcion, v_historial, v_archivo_descargable, v_consentimiento_usuario TO rol_aplicacion;
  GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO rol_aplicacion;
END
$$;

/* Tablas futuras: solo SELECT, INSERT y UPDATE (sin DELETE). Una migración futura que cree una tabla
   donde la aplicación deba borrar agrega su GRANT DELETE de forma explícita y comentada; las que creen
   un catálogo o un historial deben quitar lo que sobre (la sección 22 es el ejemplo). */
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE ON TABLES TO rol_aplicacion;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO rol_aplicacion;
