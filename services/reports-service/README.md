# Reports service

Los cuatro endpoints de negocio usan una proyección local de PostgreSQL que se actualiza por inbox. Las versiones se comparan dentro de cada entidad y sus fragmentos, por ejemplo registro y respuesta de un seguimiento. Un evento tardío puede completar un fragmento ausente sin sobrescribir el vigente.

El dashboard calcula los ocho indicadores sobre las inscripciones visibles. El intervalo desde/hasta se aplica a los seguimientos. El umbral de horas sin respuesta se consulta por HTTP a academic y se conserva en memoria durante PARAMETERS_TTL_SECONDS, incluso si una actualización posterior falla. El valor inicial es 72 horas.

La trazabilidad usa el número propio para los seguimientos nuevos y el identificador para los registros anteriores. El PDF individual incluye las observaciones de seguimiento cuando están disponibles. El PDF individual muestra la observación de revisión de evidencia cuando el evento la trae y los datos personales disponibles en la proyección. Los ejemplos de prueba usan datos sintéticos.

En PowerShell desde la raíz:

```powershell
python -m pip install -e packages/py-common -r services/reports-service/requirements-dev.txt
docker compose -p sgm-reports-test -f services/reports-service/compose.test.yml up -d --wait postgres rabbitmq
$env:TEST_DATABASE_URL='postgresql+psycopg://reports_test:reports_test_only@127.0.0.1:55436/reports_test'
Push-Location services/reports-service
python -m pytest -q
Pop-Location
docker compose -p sgm-reports-test -f services/reports-service/compose.test.yml --profile smoke up -d --build --wait
```

La suite HTTP integra Postgres real, JWT de prueba y descargas PDF/Excel. Si está instalado Poppler, también extrae texto del PDF de forma automática.
