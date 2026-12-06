# Evidence service

Gestiona documentos y versiones de evidencias, y mantiene proyecciones académicas mediante el inbox compartido. El estado PENDIENTE representa una actividad sin archivo. La primera carga crea una evidencia EN_REVISION.

Para probar desde la raíz:

```powershell
npm ci
npm run build:packages
npm run prisma:generate -w services/evidence-service
docker compose -p sgm-evidence-test -f services/evidence-service/compose.test.yml up -d --wait postgres minio rabbitmq
$env:TEST_DATABASE_URL='postgresql://evidence_test:evidence_test_only@127.0.0.1:55433/evidence_test'
npm test -w services/evidence-service -- --runInBand
docker compose -p sgm-evidence-test -f services/evidence-service/compose.test.yml --profile smoke up -d --wait --build
docker compose -p sgm-evidence-test -f services/evidence-service/compose.test.yml --profile smoke down -v
```

La suite HTTP instala las migraciones y genera datos sintéticos por eventos. No se siembran documentos personales ni proyecciones ficticias en el entorno de aplicación. Sin TEST_DATABASE_URL se omite la suite que requiere PostgreSQL y MinIO. La configuración de MinIO necesita un bucket privado existente. S3_PUBLIC_ENDPOINT debe ser un origen accesible por quien abre la URL firmada.

El máximo de cartas de recomendación se configura con MAX_CARTAS_RECOMENDACION (por defecto 3). La vista de pendientes omite nombres de curso y postulante porque no los aportan los eventos suscritos. Si el almacenamiento no está disponible al compensar una escritura abortada, se registra la clave generada para limpieza operativa.
