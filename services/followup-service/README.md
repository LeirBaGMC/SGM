# Followup service

El inbox proyecta los eventos académicos y de evidencias. El avance y el semáforo se recalculan por inscripción y sus cambios se guardan con el outbox. La revisión diaria vuelve a calcular las inscripciones activas. Los últimos parámetros válidos de academic se conservan en PostgreSQL; en una instalación nueva hay valores iniciales. El historial del postulante excluye el semáforo.

Los datos de demostración para este servicio se reciben por eventos. Las suites de integración inicializan sus propios casos de prueba.

Desde la raíz:

```powershell
npm ci
npm run build:packages
npm run prisma:generate -w services/followup-service
docker compose -p sgm-followup-test -f services/followup-service/compose.test.yml up -d --wait postgres rabbitmq
$env:TEST_DATABASE_URL='postgresql://followup_test:followup_test_only@127.0.0.1:55435/followup_test'
npm test -w services/followup-service -- --runInBand
docker compose -p sgm-followup-test -f services/followup-service/compose.test.yml --profile smoke up -d --build --wait
```

Las pruebas de integración usan PostgreSQL real, tokens de createTestAuth y un academic HTTP de prueba. En producción se configura ACADEMIC_URL y el mismo INTERNAL_TOKEN en ambos servicios.
