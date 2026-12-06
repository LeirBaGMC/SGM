# Plantilla NestJS

No se edita aquí: se copia con `bash scripts/nuevo-servicio.sh <nombre-servicio> nest`.

Incluye: logs JSON (Pino, sin tokens), validación de DTOs, errores RFC 7807, Swagger en `/docs` (fuera de producción),
autenticación con Cognito (`@sgm/auth`: `@Public()`, `@Roles()`, `@Internal()`, `@CurrentUser()`), Prisma con las tablas
de outbox e inbox, `EventsService` (`publish(tx, evento)` dentro de la transacción y `subscribe(...)`), `/health` que revisa
base de datos y RabbitMQ, Dockerfile y una prueba de ejemplo.

## Publicar un evento
```ts
await this.prisma.$transaction(async (tx) => {
  const ev = await tx.evidencia.update({ ... });
  await this.events.publish(tx, {
    eventType: 'evidencia.aprobada.v1', aggregateId: ev.id, aggregateVersion: ev.version,
    actorId: user.sub, actorRoles: user.roles, data: { ... },
  });
});
```

## Consumir eventos
```ts
async onModuleInit() {
  await this.events.subscribe('avance', ['evidencia.aprobada.v1'], async (event, tx) => { ... });
}
```
El handler recibe `tx`: todo lo que guardes con él va en la misma transacción que el registro de inbox.
