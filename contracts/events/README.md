# Catálogo de eventos v1

Exchange `cursos.events` (topic). Routing key = `eventType`. Esquemas en `contracts/events/`, ejemplos en `contracts/examples/`. Sobre común: `envelope.schema.json`.

| Evento | Productor | aggregateId |
|---|---|---|
| `usuario.registrado.v1` | academic-service | `usuarioId` |
| `usuario.actualizado.v1` | academic-service | `usuarioId` |
| `postulante.registrado.v1` | academic-service | `postulanteId` |
| `inscripcion.creada.v1` | academic-service | `inscripcionId` |
| `inscripcion.cancelada.v1` | academic-service | `inscripcionId` |
| `tutor.asignado.v1` | academic-service | `inscripcionId` |
| `tutor.reasignado.v1` | academic-service | `inscripcionId` |
| `convocatoria.publicada.v1` | academic-service | `convocatoriaId` |
| `curso.actualizado.v1` | academic-service | `cursoId` |
| `actividad.actualizada.v1` | academic-service | `actividadId` |
| `plazo.prorrogado.v1` | academic-service | `inscripcionId` |
| `programa.coordinadores.actualizados.v1` | academic-service | `programaId` |
| `documento.cargado.v1` | evidence-service | `documentoId` |
| `evidencia.cargada.v1` | evidence-service | `evidenciaId` |
| `evidencia.aprobada.v1` | evidence-service | `evidenciaId` |
| `evidencia.rechazada.v1` | evidence-service | `evidenciaId` |
| `seguimiento.registrado.v1` | followup-service | `seguimientoId` |
| `seguimiento.respondido.v1` | followup-service | `seguimientoId` |
| `caso.actualizado.v1` | followup-service | `casoId` |
| `compromiso.actualizado.v1` | followup-service | `seguimientoId` |
| `avance.actualizado.v1` | followup-service | `inscripcionId` |
| `riesgo.cambiado.v1` | followup-service | `inscripcionId` |
| `revision.diaria.solicitada.v1` | notifications-service | `fecha` |
| `correo.enviado.v1` | notifications-service | `notificacionId` |
| `correo.fallido.v1` | notifications-service | `notificacionId` |
| `pregunta.pendiente.creada.v1` | chatbot-service | `preguntaId` |
| `faq.aprobada.v1` | chatbot-service | `faqId` |

## Suscripciones (binding keys por servicio)

| Servicio | Escucha |
|---|---|
| academic-service | — |
| evidence-service | `tutor.*`, `inscripcion.*`, `actividad.actualizada.v1`, `programa.coordinadores.actualizados.v1` |
| followup-service | `usuario.registrado.v1`, `usuario.actualizado.v1`, `inscripcion.*`, `tutor.*`, `actividad.actualizada.v1`, `curso.actualizado.v1`, `plazo.prorrogado.v1`, `evidencia.*`, `revision.diaria.solicitada.v1`, `programa.coordinadores.actualizados.v1` |
| notifications-service | `usuario.registrado.v1`, `usuario.actualizado.v1`, `programa.coordinadores.actualizados.v1`, `postulante.registrado.v1`, `inscripcion.creada.v1`, `documento.cargado.v1`, `evidencia.cargada.v1`, `evidencia.aprobada.v1`, `evidencia.rechazada.v1`, `riesgo.cambiado.v1`, `revision.diaria.solicitada.v1`, `inscripcion.*`, `tutor.*`, `actividad.actualizada.v1`, `plazo.prorrogado.v1`, `avance.actualizado.v1`, `faq.aprobada.v1` |
| audit-service | `#` |
| reports-service | `plazo.prorrogado.v1`, `usuario.registrado.v1`, `usuario.actualizado.v1`, `postulante.registrado.v1`, `inscripcion.*`, `tutor.*`, `curso.actualizado.v1`, `convocatoria.publicada.v1`, `actividad.actualizada.v1`, `evidencia.*`, `seguimiento.*`, `caso.actualizado.v1`, `avance.actualizado.v1`, `riesgo.cambiado.v1`, `programa.coordinadores.actualizados.v1` |
| chatbot-service | `convocatoria.publicada.v1`, `curso.actualizado.v1`, `actividad.actualizada.v1` |

`programa.coordinadores.actualizados.v1` lleva la lista **completa** de coordinadores del programa: la proyección reemplaza la lista anterior, no la combina. Agregado el 2026-12-06 para que los servicios apliquen el permiso "coordinador: solo sus programas" sin llamadas síncronas a academic.

`usuario.registrado.v1` se publica en el primer ingreso de **cualquier** usuario, junto con `postulante.registrado.v1` si es postulante (ambos con `aggregateVersion` 1 del mismo usuario: describen el mismo cambio). La proyección de contacto (correo y nombres) se alimenta de `usuario.registrado.v1` y `usuario.actualizado.v1`; `postulante.registrado.v1` sigue sirviendo para el correo de bienvenida y los indicadores. Agregado el 2026-12-06 para el correo al tutor por riesgo alto.

`usuario.actualizado.v1` lleva el contacto y los roles completos tras un cambio. Usa `Usuario.version` después de la escritura (mayor que 1) y comparte la proyección de usuario con el registro. Si llega primero, un registro tardío no lo sobrescribe. Aprobado por Katty el 2026-12-07.

Reglas: `aggregateVersion` sube en 1 por cada cambio de la entidad (MASTER_PLAN §6). Un cambio de contrato crea `.v2`; `.v1` se mantiene hasta que nadie lo consuma.
