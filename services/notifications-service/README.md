# Notifications service

Mantiene proyecciones locales a partir del inbox compartido. Las notificaciones y los correos pendientes se crean juntos. Un worker reserva cada correo antes de contactar SMTP o SES y registra el resultado junto al outbox. Se aplican tres intentos totales según el máximo del contrato HTTP. Si el proceso se interrumpe durante un envío, marca el resultado incierto como fallido tras cinco minutos para evitar repetir un correo que pudo haber sido aceptado.

En local configura SMTP con Mailpit y usa el endpoint protegido de revisión diaria desde cron. En AWS configura MAIL_PROVIDER=ses, MAIL_FROM, SCHEDULER_SOURCE=sqs y SQS_DAILY_REVIEW_URL. El proceso intenta recuperar la revisión de hoy al arrancar. Las fechas de revisión se interpretan en America/Guayaquil. Los usuarios y demás datos de aplicación se proyectan desde eventos. La suite crea datos sintéticos como semilla de prueba.

FAQ aprobada no contiene el ID del usuario que hizo la pregunta. El servicio no inventa un destinatario para ese evento ni emite avisos adicionales para avance o una evidencia recién cargada, según los disparadores de §5. Los correos pendientes esperan si aún falta la proyección del contacto.

Desde la raíz, en PowerShell:

```powershell
npm ci
npm run build:packages
npm run prisma:generate -w services/notifications-service
docker compose -p sgm-notifications-test -f services/notifications-service/compose.test.yml up -d --wait postgres mailpit rabbitmq
$env:TEST_DATABASE_URL='postgresql://notifications_test:notifications_test_only@127.0.0.1:55434/notifications_test'
npm test -w services/notifications-service -- --runInBand
docker compose -p sgm-notifications-test -f services/notifications-service/compose.test.yml --profile smoke up -d --build --wait
```

Sin TEST_DATABASE_URL se omite la suite de integración. AWS SES, SQS y Cognito reales se verifican aparte del entorno local.
`docker compose -f docker-compose.yml -f services/notifications-service/compose.cron.yml --profile apps up -d notifications-cron` agrega el disparador local a las 08:00.
