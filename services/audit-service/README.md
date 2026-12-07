# Auditoría

La cola durable `audit-service.bitacora` se suscribe a `#` en `cursos.events`. El inbox y la inserción se confirman juntos. La primera suscripción recibe los eventos a partir de la creación de la cola. La base bloquea `UPDATE`, `DELETE` y `TRUNCATE` sobre la bitácora.

La bitácora guarda metadatos y genera las descripciones del historial sin copiar texto del payload. Cuando el agregado del evento usa una fecha (revisión diaria), el ID del evento identifica el recurso en la API. Correos y documentos sin ID de inscripción son visibles para un tutor o coordinador si puede consultar todas las inscripciones conocidas del postulante. Un filtro explícito de inscripción exige un vínculo con esa inscripción.

## Prueba local

Desde la raíz, con Docker, Node.js y las dependencias del workspace instaladas:

```powershell
docker compose -p sgm-audit-test -f services/audit-service/compose.test.yml up -d --wait postgres rabbitmq
$env:DATABASE_URL = 'postgresql://audit_test:audit_test_only@127.0.0.1:55437/audit_test'
$env:TEST_AUDIT_RABBITMQ_URL = 'amqp://audit_test:audit_test_only@127.0.0.1:56737'
npm run build:packages
npm run prisma:generate -w @sgm/audit-service
npm run migrate:deploy -w @sgm/audit-service
npm test -w @sgm/audit-service -- --runInBand
docker compose -p sgm-audit-test -f services/audit-service/compose.test.yml --profile smoke up --build -d --wait audit-service
docker compose -p sgm-audit-test -f services/audit-service/compose.test.yml exec audit-service curl -fsS http://localhost:3000/health
```
