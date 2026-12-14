# Auditoría de entrega de SGM

## Flujos comprobados en AWS

- Se probó el acceso con los cuatro roles y se verificaron restricciones entre programas, tutores y postulantes.
- Se verificó la inscripción, la asignación de tutor, la carga y aprobación de evidencia, la descarga privada y el rechazo de un archivo inválido.
- Se probaron el seguimiento con respuesta del postulante, el historial de auditoría, el dashboard y los cinco formatos de reporte. Se abrieron los PDF y Excel.
- Llegaron a Gmail el recordatorio de tres días y el aviso de riesgo alto. Gmail los clasificó como spam. Repetir la revisión ese día no generó otro envío.
- El coordinador asignado respondió la consulta `PEND-000003` de Alex en **Auditoría AWS · Último cupo**. Alex obtuvo la respuesta al volver a preguntar. En la [versión desplegada desde main](https://github.com/LeirBaGMC/SGM/actions/runs/49202741675), el segundo coordinador no vio la consulta en **Pendientes** ni en **Respondidas** y no tuvo una acción para responderla. El rechazo `403` por acceso directo está cubierto por las pruebas del backend.
- En **Proyecto de concurrencia AWS**, coordinación rechazó la versión 1 con una observación que Alex pudo ver en la plataforma. Gmail recibió **Evidencia rechazada** a las 22:16 de Ecuador del 13 de diciembre de 2026 y la clasificó como spam. Alex cargó `sgm-auditoria-v2.pdf` a las 22:18. Coordinación mostró **versión 2** y el postulante vio **En revisión**.
- La captura de Gmail del equipo confirma en **Spam** el aviso **Evidencia recibida** de la V1 a las 22:16, el aviso de rechazo con la observación a las 22:16 y el aviso **Evidencia recibida** de la V2 a las 22:18.

## Paquete de entrega

| Entregable | Referencia |
|---|---|
| Aplicación funcional | [SGM en AWS](https://d1cfqwnxc7mjbv.cloudfront.net) y [despliegue verificado desde main](https://github.com/LeirBaGMC/SGM/actions/runs/49202741675) |
| Código fuente y ejecución local | [Repositorio GitHub](https://github.com/LeirBaGMC/SGM) y [README del proyecto](../README.md) |
| Bases, estructura y datos de prueba | [Modelo de datos](architecture/README.md#5-modelo-de-datos) y [despliegue, migraciones y semilla](../infrastructure/aws/README.md). Para cargar los datos de exposición en AWS, ver [guía de exposición](despliegue/dia-de-la-exposicion.md). |
| Documentación técnica | [Arquitectura, módulos, roles y decisiones](architecture/README.md) |
| Evidencias de validación | [Pruebas del proyecto](architecture/evidencias-validacion.md) y resultados de AWS en este informe. |
| Video y defensa | [Actividad 14. APP Maestrías en Canvas](https://uide.instructure.com/courses/36856/assignments/709504). El enunciado muestra un intento, archivo MP4 y fecha límite del 20 de diciembre de 2026 a las 23:59 de Ecuador. Queda pendiente grabar y confirmar la entrega del MP4. |

### Secuencia para el video y la defensa

1. Mostrar el tablero y explicar brevemente cómo se conectan autenticación, servicios, datos y eventos.
2. Con coordinación, mostrar el programa, la convocatoria, el curso y la asignación. Con el postulante, mostrar el perfil, la inscripción y el estado de la evidencia.
3. Mostrar la observación de rechazo, el aviso recibido y la nueva versión en revisión. Con el tutor, mostrar la ficha, el semáforo, el seguimiento y la respuesta.
4. Mostrar la bitácora y abrir un PDF y un Excel generados por la aplicación. Para las alertas, usar la evidencia de recepción en Gmail y la comprobación de AWS de este informe.
5. Explicar las contribuciones de cada integrante. Ocultar credenciales y mensajes ajenos a la prueba al grabar.

## Registro de cuentas

La Parte 2 de la consigna establece que el postulante debe poder «Crear una cuenta e iniciar sesión». El texto deja abierto el mecanismo de alta. En AWS, las cuentas nativas de Cognito requieren alta administrativa. Google y Microsoft están habilitados. La auditoría verificó el acceso, perfil y recuperación con una cuenta previamente habilitada.

Se comprobó el alta federada con la cuenta de Katty. Cognito registró su identidad de Google como `EXTERNAL_PROVIDER`, activa y creada el 13 de diciembre de 2026 a las 22:58 de Ecuador. La captura del equipo muestra que la misma cuenta ya aparece activa como **Postulante** en **Usuarios y roles** de SGM. La captura acredita el alta y el rol. Para esta cuenta queda sin verificar el estado de perfil completo.

## Revisión diaria en AWS

- El 14 de diciembre de 2026 a las **08:00 de Ecuador**, CloudWatch registró un disparo regular y SQS registró un mensaje enviado, recibido y eliminado por el consumidor. La cola de errores seguía con los dos mensajes históricos. Gmail recibió a las **08:00** el aviso automático de **5 días** para **Proyecto de concurrencia AWS** y lo clasificó como **Spam**.

- EventBridge Scheduler tiene `sgm-demo/daily-review` habilitado a las 08:00 de **America/Guayaquil** y entrega a la cola SQS `sgm-demo-daily-review`.
- CloudWatch registró un disparo de Scheduler y un mensaje enviado a SQS a las 08:00 los días 12 y 13 de diciembre de 2026. El consumidor reintentó los mensajes y la cola de errores subió de uno a dos mensajes el día 13. Después de esos disparos, a las 12:31 del 13, la programación quedó actualizada con el marcador literal `<aws.scheduler.scheduled-time>`.
- El 13 de diciembre a las 22:22 de Ecuador se ejecutó una programación de un solo uso que reutilizó el destino, el rol y el mensaje de la configuración corregida. CloudWatch registró un disparo y SQS registró un mensaje enviado, recibido y eliminado por el consumidor. La cola de errores conservó los dos mensajes históricos y la programación de prueba se eliminó automáticamente. Como el día ya había sido revisado, este ensayo valida la ruta automática y su confirmación por el consumidor. La recepción en Gmail está documentada para el disparo manual de tres días.

## Pendientes para la entrega

- Queda por observar en Gmail la recepción de los recordatorios de 15, 10 y 1 día. El aviso de 5 días está comprobado con el disparo regular y el de 3 días con el disparo manual.
- Comprobar el estado de perfil completo con la cuenta federada nueva.
- Grabar el video y confirmar la entrega del MP4 en Canvas.

## Número individual de seguimiento

El historial del tutor muestra el número individual, por ejemplo `SEG-2026-000123-02`. La API lo entrega en `numeroSeguimiento` y conserva `numeroCaso`. La migración recupera del outbox los números ya publicados y asigna los números libres de cada caso a registros antiguos sin un número publicado.

Validación local con PostgreSQL limpio: 42 pruebas de followup, incluida la migración con registros históricos, la numeración sucesiva y el acceso HTTP según permisos. En el frontend pasaron la verificación de tipos y 135 pruebas, incluida la visualización del número en la ficha.

El cambio está publicado en AWS desde el commit `0645ff0d`. CloudWatch confirmó la aplicación de la migración `0004_persistir_numero_seguimiento`. Pasaron las pruebas de humo de los siete servicios y el frontend. [Ejecución de despliegue](https://github.com/LeirBaGMC/SGM/actions/runs/49207084301)

Con la sesión del tutor asignado, se verificó en AWS **Mis postulantes → Alex Carrion → Curso de auditoría AWS → Seguimientos**. El caso figura como `SEG-2026-000001` y su único seguimiento visible muestra `SEG-2026-000001-01` junto a la fecha y el tipo de contacto. El registro previo al despliegue conserva también la respuesta de Alex.

## Asociación opcional de evidencia

En la ficha del tutor, abre **Seguimientos**, registra un seguimiento y selecciona **Evidencia vinculada** si la inscripción tiene evidencias. El formulario muestra la última versión disponible por actividad. También permite guardar sin selección.
