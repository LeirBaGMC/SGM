# Despliegue para la exposición (9 y 10 de diciembre de 2026)

Objetivo: que el día de la exposición desplegar sea un solo comando de unos 15 minutos, o mejor aún,
nada: dejar la demo del ensayo encendida hasta la exposición.

## Dónde se iba el tiempo y qué cambió

| Paso | Antes | Ahora | Cambio |
|---|---|---|---|
| Construir y subir 8 imágenes | 10-15 min el mismo día | 0 min el día (se hace la víspera) | ECR es permanente; `demo-revisar.sh` avisa si faltan |
| `terraform apply` | 15-20 min | 8-10 min | CloudFront con `wait_for_deployment = false`: el apply ya no espera la propagación global, solo a RDS |
| Arranque en la EC2 por SSM | 5-10 min, se consultaba cada 15 s | igual, consulta cada 5 s | Se ve antes el resultado de cada comando (6 comandos en `SOLO=datos`) |
| Compilar el frontend | después del arranque | en paralelo con el arranque | `demo-deploy.sh` lo compila en segundo plano |
| Propagación de CloudFront | dentro del apply | en paralelo con el arranque | `demo-deploy.sh` espera `Deployed` antes de la prueba de humo |
| `terraform init` en cada llamada | 10-20 s × 4 | solo cuando hace falta | `tf.sh` lo omite si ya está inicializado (`TF_INIT=1` lo fuerza) |
| Errores a mitad del despliegue | se descubrían tarde | antes de crear nada | `demo-revisar.sh`: credenciales, estado, imágenes, SES, cuota, Docker |

Total con imágenes listas: **unos 15 minutos** (antes 35-45). Cada paso imprime cuánto lleva.

## 9 de diciembre — ensayo (antes de las 12:00)

1. Que `main` tenga todo lo de la exposición (PR del frontend y de Codex fusionados).
2. Actualizar y revisar:
   ```sh
   git switch main && git pull
   (cd frontend && npm ci)
   bash scripts/demo-revisar.sh
   ```
3. Imágenes (si la revisión dice que faltan; 10-15 min):
   ```sh
   bash scripts/demo-images.sh
   ```
4. Despliegue completo (pide `yes` una vez; **desde aquí se cobra**):
   ```sh
   bash scripts/demo-todo.sh
   ```
5. Entrar una vez con admin, coordinador y tutor en la URL que imprime. Luego:
   ```sh
   SOLO=datos bash scripts/demo-deploy.sh
   ```
6. Recorrer el guion de la exposición. Etiquetar: `git tag demo-v1 && git push origin demo-v1`.

## Decisión: ¿destruir después del ensayo o dejarla encendida?

| Opción | Día 10 | Costo aproximado |
|---|---|---|
| **Dejarla encendida (recomendado)** | `SOLO=humo bash scripts/demo-deploy.sh` (1 min) y listo | EC2 t3.medium + RDS t4g.micro + IP pública ≈ 0,07 USD/h ≈ 2 USD por un día |
| Destruir y recrear | `demo-todo.sh` + logins + datos ≈ 20 min, con riesgo de un fallo a última hora | ~0 |

Si se deja encendida: **no detener la EC2** (su DNS público cambia y CloudFront deja de llegar; habría
que volver a aplicar Terraform). La revisión diaria del Scheduler corre a las 08:00 sin problema.

## 10 de diciembre — exposición

```sh
bash scripts/demo-revisar.sh               # debe decir "La demo YA está creada"
SOLO=humo bash scripts/demo-deploy.sh      # 7 /health, 401 sin token, frontend y ruta SPA
```

Si algo falla: `SOLO=api bash scripts/demo-deploy.sh` reinicia los servicios (idempotente, ~5 min).
Plan B si AWS no responde: `docker compose --profile apps --profile ai up -d` en local y
`bash scripts/demo-datos.sh`.

## Después de la exposición

```sh
bash scripts/demo-down.sh    # destruye la demo y verifica que no quede nada cobrando
```
