# Auditoría general antes de la exposición (7 de diciembre de 2026)

Sobre `main` en c7980b6 (después de #38). Revisado: Terraform (demo y permanent), scripts de despliegue,
compose de AWS, NGINX, Dockerfiles, CI, dependencias y secretos en el repositorio.

## Resumen

El proyecto está en condiciones de exponerse. Hoy no hay ningún bloqueo. Lo único pendiente para desplegar
es construir las imágenes de la etiqueta actual (`c7980b61ee47`), porque #38 cambió dependencias de los servicios.

## Bien resuelto (para mencionar en la exposición)

- **Secretos.**
  - Ninguno está en el repositorio; se escaneó en busca de claves AWS, secretos OAuth y claves privadas.
  - `*.tfvars`, `.env` y el estado de Terraform están ignorados.
  - La EC2 lee las contraseñas de Secrets Manager con su rol, y nada sensible pasa por SSM ni por user data.
- **Red.**
  - RDS es privado y solo acepta conexiones de la EC2.
  - La EC2 no tiene SSH y solo recibe tráfico de CloudFront por el puerto 80, mediante la prefix list administrada.
  - IMDSv2 es obligatorio y los discos y buckets están cifrados.
  - S3 es privado y se accede por OAC.
- **Gateway.**
  - NGINX rechaza todo lo que no traiga la cabecera secreta de CloudFront.
  - Bloquea las rutas `/internal/`, limita a 20 peticiones por segundo por IP y añade cabeceras de seguridad.
- **Contenedores.**
  - Usan un usuario no root, tienen healthcheck y la imagen final no incluye npm.
  - Cada servicio tiene su propia base y su propio usuario.
- **Despliegue repetible.**
  - Todo está como código, con pasos idempotentes y una prueba de humo.
  - `demo-down.sh` verifica que no quede nada cobrando.
  - Ya se probó en AWS real el 7 de diciembre.

## Corregido en esta rama (`feature/despliegue-rapido`)

| # | Hallazgo | Riesgo | Corrección |
|---|---|---|---|
| 1 | Desplegar tomaba 35-45 min y los errores aparecían a mitad del proceso | Quedarse sin demo el día | Ruta rápida con revisión previa; ver [dia-de-la-exposicion.md](dia-de-la-exposicion.md) |
| 2 | El frontend en CloudFront no enviaba HSTS, nosniff, X-Frame-Options ni Referrer-Policy | Clickjacking y degradación a HTTP | Política administrada `Managed-SecurityHeadersPolicy` en el comportamiento del frontend |
| 3 | `*.tfplan` no estaba en `.gitignore` (un plan puede contener valores sensibles) | Subir un plan por accidente | Añadido. Hay un `demo.tfplan` suelto en `SGM-coord` que conviene borrar |
| 4 | La CI no ejecutaba `terraform test` ni las pruebas de los scripts | Romper el despliegue sin enterarse | Nuevos pasos en `terraform.yml`, que también se dispara con cambios en `scripts/` |

## Limitaciones conocidas (decir con honestidad si preguntan)

| Tema | Estado | Por qué se acepta para la demo |
|---|---|---|
| CloudFront → EC2 viaja por HTTP | El navegador → CloudFront sí es HTTPS | Haría falta un dominio propio y un certificado en la EC2; el tramo va por la red de AWS y lo protege la cabecera secreta |
| Revocar el token tarda hasta 60 min | Así está configurada la vida del access token en Cognito | Es lo estándar con JWT; se puede bajar a 15 min |
| RDS sin respaldos y una sola EC2 | Es intencional: la demo es desechable | En producción: backups, Multi-AZ y un ASG o ECS |
| `npm audit`: 4 *high* en la cadena de Prisma (CLI) y 1 en el frontend (Zod 3) | Prisma CLI solo corre `migrate deploy` al arrancar y no recibe datos de usuarios | La corrección de Zod exige migrar a Zod 4: después de la exposición |
| SES en sandbox | Solo llegan correos a direcciones verificadas | Basta para la demo |
| La IP de la EC2 cambia si se detiene | El origen de CloudFront usa su DNS público | No detenerla; si ocurre, volver a correr `demo-up.sh` |

## Recomendaciones para después de la exposición

1. Publicar las imágenes desde GitHub Actions con OIDC, sin claves, para no depender de una máquina local.
2. Usar un dominio propio con un certificado de ACM y HTTPS hasta el origen (ALB o certificado en NGINX).
3. Migrar a Zod 4 y actualizar Prisma.
4. Reducir la vida del access token a 15 min.
