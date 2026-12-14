# Auditoría de entrega de SGM

## Flujos comprobados en AWS

- Se probó el acceso con los cuatro roles y se verificaron restricciones entre programas, tutores y postulantes.
- Se verificó la inscripción, la asignación de tutor, la carga y aprobación de evidencia, la descarga privada y el rechazo de un archivo inválido.
- Se probaron el seguimiento con respuesta del postulante, el historial de auditoría, el dashboard y los cinco formatos de reporte. Se abrieron los PDF y Excel.
- Llegaron a Gmail el recordatorio de tres días y el aviso de riesgo alto. Gmail los clasificó como spam. Repetir la revisión ese día no generó otro envío.
- El coordinador asignado respondió la consulta `PEND-000003` de Alex en **Auditoría AWS · Último cupo**. Alex obtuvo la respuesta al volver a preguntar. En la [versión desplegada desde main](https://github.com/LeirBaGMC/SGM/actions/runs/49202741675), el segundo coordinador no vio la consulta en **Pendientes** ni en **Respondidas** y no tuvo una acción para responderla. El rechazo `403` por acceso directo está cubierto por las pruebas del backend.
- En **Proyecto de concurrencia AWS**, coordinación rechazó la versión 1 con una observación que Alex pudo ver en la plataforma. Gmail recibió **Evidencia rechazada** a las 22:16 de Ecuador del 13 de diciembre de 2026 y la clasificó como spam. Alex cargó `sgm-auditoria-v2.pdf` a las 22:18. Coordinación mostró **versión 2** y el postulante vio **En revisión**.

## Revisión diaria en AWS

- EventBridge Scheduler tiene `sgm-demo/daily-review` habilitado a las 08:00 de **America/Guayaquil** y entrega a la cola SQS `sgm-demo-daily-review`.
- CloudWatch registró un disparo de Scheduler y un mensaje enviado a SQS a las 08:00 los días 12 y 13 de diciembre de 2026. El consumidor reintentó los mensajes y la cola de errores subió de uno a dos mensajes el día 13. Después de esos disparos, a las 12:31 del 13, la programación quedó actualizada con el marcador literal `<aws.scheduler.scheduled-time>`.
- El 13 de diciembre a las 22:22 de Ecuador se ejecutó una programación de un solo uso que reutilizó el destino, el rol y el mensaje de la configuración corregida. CloudWatch registró un disparo y SQS registró un mensaje enviado, recibido y eliminado por el consumidor. La cola de errores conservó los dos mensajes históricos y la programación de prueba se eliminó automáticamente. Como el día ya había sido revisado, este ensayo valida la ruta automática y su confirmación por el consumidor. La recepción en Gmail está documentada para el disparo manual de tres días.

## Pendientes para la entrega

- El historial del tutor muestra el número del caso. El número individual del seguimiento ya aparece en trazabilidad. Para mostrarlo también en la ficha se necesita aprobar su exposición en el contrato de lectura de followup.
- Documentar el procesamiento del disparo regular de las 08:00 con la configuración corregida y la recepción de los recordatorios de 15, 10, 5 y 1 día. El correo de tres días se observó con la revisión disparada manualmente.
- Confirmar si la rúbrica exige alta por autoservicio. Para la prueba se habilitó una cuenta en Cognito y se verificaron el acceso, el perfil y la recuperación de contraseña.
- Completar el paquete de entrega con enlace de la aplicación, repositorio, instrucciones de base de datos y semilla, documentación técnica, evidencias y video de Canvas.

## Asociación opcional de evidencia

En la ficha del tutor, abre **Seguimientos**, registra un seguimiento y selecciona **Evidencia vinculada** si la inscripción tiene evidencias. El formulario muestra la última versión disponible por actividad. También permite guardar sin selección.
