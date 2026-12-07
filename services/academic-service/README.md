# Academic service

Implementa las 49 operaciones de dominio del contrato, además de `/health`.
Las escrituras del catálogo y de inscripciones guardan eventos mediante el outbox
compartido, dentro de la transacción. No consume eventos según el catálogo v1.

## Preparación

Desde la raíz:

```sh
npm ci
npm run build:packages
npm run prisma:generate -w @sgm/academic-service
npm run migrate:deploy -w @sgm/academic-service
npm run seed -w @sgm/academic-service
npm run build -w @sgm/academic-service
```

Configura las variables de `.env.example` en el entorno del proceso. La semilla
crea un catálogo demo y parámetros; no inventa usuarios ni credenciales.
Las cuentas reales se registran en `/me` y el administrador asigna coordinadores
con `PUT /programas/{id}/coordinadores`.

El cliente Prisma se genera dentro del servicio para evitar que la generación de
otro microservicio sobrescriba sus modelos. El build lo copia a `dist/generated`.

## Pruebas

```sh
npm run lint:types -w @sgm/academic-service
npm test -w @sgm/academic-service -- --runInBand
docker compose -p sgm-academic-test -f services/academic-service/compose.test.yml up -d --wait postgres rabbitmq
# En PowerShell:
$env:TEST_DATABASE_URL='postgresql://academic_test:academic_test_only@127.0.0.1:55432/academic_test'
npm test -w @sgm/academic-service -- --runInBand
docker compose -p sgm-academic-test -f services/academic-service/compose.test.yml --profile smoke up -d --build --wait
docker compose -p sgm-academic-test -f services/academic-service/compose.test.yml --profile smoke down -v
```

La suite de base de datos aplica migraciones y añade datos aislados con UUIDs
aleatorios. Solo acepta una base local llamada `academic_test`. Sin
`TEST_DATABASE_URL`, Jest omite explícitamente esa suite. Los tests HTTP usan
`createTestAuth`; el proceso normal siempre valida tokens reales de Cognito.
Las llamadas externas a Cognito se sustituyen en las pruebas.

## Decisiones y límites

- Perfil completo: identificación válida y nombres/apellidos no vacíos. Los otros
  campos son opcionales en el contrato. Pasaporte: 5–20 caracteres alfanuméricos.
- El consentimiento demo está marcado como pendiente de revisión legal.
- El bloqueo de una convocatoria es permanente tras su primera inscripción,
  incluso si posteriormente se cancela, para conservar los requisitos históricos.
- Cada inscripción publica creación con versión 1 y asignación con versión 2.
  Los consumidores deben tolerar llegada fuera de orden y eventos parciales;
  no deben perder la creación si procesan antes la asignación.
- La sincronización de Cognito y PostgreSQL no es una transacción distribuida.
  Si falla una operación, devuelve error y permite reintentar la misma solicitud.
  Los tokens emitidos conservan sus claims hasta renovarse; se comprueba también
  el estado local del usuario.
- El perfil se consulta con `AdminGetUser` usando la identidad ya validada por
  la librería compartida. El rol AWS del proceso necesita esa acción y las acciones
  administrativas de grupos y de habilitación/deshabilitación sobre el pool.
- Los parámetros iniciales cubren aprobación, alertas y archivos. Las claves y
  umbrales adicionales de seguimiento deben acordarse con el módulo consumidor.

## Comprobar la actualizacion de nombres

En un entorno local con los servicios actualizados, el postulante abre su perfil
y guarda un cambio de nombres o apellidos. Para una cuenta de ejemplo, guarda
Alex como nombre y Carrion como apellido. El tutor asignado recarga su bandeja
o consulta con su sesion `GET /api/v1/followup/tutor/postulantes`. Tras procesar
el evento, la fila de la inscripcion muestra `"postulanteNombre": "Alex Carrion"`.

Si el perfil ya tiene ese valor y la proyeccion sigue vacia, primero guarda un
nombre diferente y luego restablece el nombre correcto. Guardar exactamente
los mismos nombres no publica un evento de contacto.
