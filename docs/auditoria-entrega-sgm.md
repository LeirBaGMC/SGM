# Auditoría de entrega de SGM

## Flujos comprobados en AWS

- Se probó el acceso con los cuatro roles y se verificaron restricciones entre programas, tutores y postulantes.
- Se verificó la inscripción, la asignación de tutor, la carga y aprobación de evidencia, la descarga privada y el rechazo de un archivo inválido.
- Se probaron el seguimiento con respuesta del postulante, el historial de auditoría, el dashboard y los cinco formatos de reporte. Se abrieron los PDF y Excel.
- Llegaron a Gmail el recordatorio de tres días y el aviso de riesgo alto. Gmail los clasificó como spam. Repetir la revisión ese día no generó otro envío.

## Pendientes para la entrega

- El historial del tutor muestra el número del caso. El número individual del seguimiento ya aparece en trazabilidad. Para mostrarlo también en la ficha se necesita aprobar su exposición en el contrato de lectura de followup.
- En AWS, ejecutar el ciclo de rechazo con observación, comprobar el correo y volver a cargar un archivo para verificar la nueva versión en revisión.
- Documentar una ejecución automática de las 08:00 (America/Guayaquil) y la recepción de los recordatorios de 15, 10, 5 y 1 día. La recepción de tres días se observó con la revisión disparada manualmente.
- Confirmar si la rúbrica exige alta por autoservicio. Para la prueba se habilitó una cuenta en Cognito y se verificaron el acceso, el perfil y la recuperación de contraseña.
- Si el asistente se incluye en la defensa, publicar el [PR #54](https://github.com/LeirBaGMC/SGM/pull/54) y verificar que cada coordinador pueda ver y responder solo consultas de sus programas.
- Completar el paquete de entrega con enlace de la aplicación, repositorio, instrucciones de base de datos y semilla, documentación técnica, evidencias y video de Canvas.

## Asociación opcional de evidencia

En la ficha del tutor, abre **Seguimientos**, registra un seguimiento y selecciona **Evidencia vinculada** si la inscripción tiene evidencias. El formulario muestra la última versión disponible por actividad. También permite guardar sin selección.
