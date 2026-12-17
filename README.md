# SGM · Sistema de Gestión de Cursos Preparatorios

SGM gestiona cursos preparatorios para programas de maestría. Coordinación organiza programas, convocatorias y cursos. Los postulantes se inscriben y entregan evidencias. Tutoría revisa el avance y registra el seguimiento. Administración consulta indicadores, bitácora y reportes PDF y Excel.

- [Arranque local](#arranque-local)
- [Despliegue en AWS](#despliegue-en-aws)
- [Arquitectura](#arquitectura)
- [Pruebas y desarrollo](#pruebas-y-desarrollo)
- [Instancia de demostración](https://d1cfqwnxc7mjbv.cloudfront.net/), disponible mientras esté desplegado el entorno de SGM.

## Arranque local

Necesitas **Git**, **Docker con Compose v2** y **Node.js 22 o posterior** con npm. En Windows, abre Docker Desktop y ejecuta los comandos en **Git Bash**. En macOS o Linux usa Bash. La interfaz corre en Vite y el backend con sus dependencias corre en Docker.

### 1. Clona y configura

```bash
git clone https://github.com/LeirBaGMC/SGM.git
cd SGM
cp .env.example .env
cp frontend/.env.example frontend/.env.local
```

En `.env`, cambia las contraseñas de ejemplo y el token interno. Los archivos de ejemplo incluyen identificadores del entorno del equipo. Para una instalación propia, reemplázalos por los de tu **User Pool y cliente local de Amazon Cognito**. Para provisionarlos con Terraform, sigue la [guía de la capa permanente](infrastructure/terraform/permanent/README.md). Si ya tienes un pool, puedes reutilizarlo con un cliente público que use OAuth 2.0 Authorization Code con PKCE.

| Archivo | Variables que debes revisar |
|---|---|
| `.env` | `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_IDS`, `AWS_PROFILE` y `AWS_DIR`. Academic usa las credenciales del perfil de AWS para consultar Cognito y administrar grupos cuando corresponda. |
| `frontend/.env.local` | `VITE_COGNITO_AUTHORITY`, `VITE_COGNITO_CLIENT_ID` y `VITE_COGNITO_DOMAIN`. Usa el mismo pool y cliente local que en el backend. |

En el cliente Cognito, registra `http://localhost:5173/auth/callback` como URL de retorno y `http://localhost:5173/` como URL de cierre de sesión. Usa `localhost` también al abrir Vite. Para probar roles, prepara cuentas en tu pool. Los grupos son `admin`, `coordinador`, `tutor` y `postulante`.

### 2. Inicia el backend y el frontend

Desde la raíz del repositorio, con Docker en ejecución:

```bash
docker compose --profile apps up -d --build
docker compose --profile apps ps
curl -fsS http://localhost:8080/health
curl -fsS --retry 15 --retry-all-errors --retry-delay 2 http://localhost:8080/api/v1/academic/health
npm ci --prefix frontend
npm run dev --prefix frontend
```

Abre **<http://localhost:5173>**. Vite reenvía `/api` a NGINX en el puerto `8080`. El perfil `apps` levanta los siete servicios junto con PostgreSQL, RabbitMQ, MinIO y Mailpit.

| Componente | Dirección local |
|---|---|
| Frontend | <http://localhost:5173> |
| Gateway NGINX | <http://localhost:8080/health> |
| Consola de RabbitMQ | <http://localhost:15672> |
| Consola de MinIO | <http://localhost:9001> |
| Bandeja de correos de Mailpit | <http://localhost:8025> |

### 3. Carga datos de demostración

Entra al menos una vez con una cuenta **administradora**, una **coordinadora** y una **tutora** del entorno. Después, en otra terminal, ejecuta:

```bash
bash scripts/demo-datos.sh
```

La semilla crea un programa, un curso y seis postulantes de prueba con distintos estados de avance y riesgo. Los postulantes de la semilla son registros sintéticos. Para probar el ingreso de un postulante, usa una cuenta de Cognito que hayas preparado para ese rol.

Si algo falla al iniciar, consulta `docker compose --profile apps ps` y `docker compose --profile apps logs --tail=80`. Si falla el login, comprueba que el pool, cliente y URL de retorno coincidan con los del navegador. Si un puerto está ocupado, revisa primero qué proceso lo usa. Para detener el entorno, usa `docker compose --profile apps down`.

## Despliegue en AWS

### Primera instalación en tu cuenta

1. Configura AWS CLI con un perfil autorizado, región `us-east-1`, Docker y Bash. Comprueba la cuenta con `aws sts get-caller-identity`.
2. Sigue la [guía de la capa permanente](infrastructure/terraform/permanent/README.md). Prepara el bucket de estado y los recursos compartidos, entre ellos Cognito, ECR y las identidades de SES. Completa los valores de tu cuenta y verifica en SES la identidad remitente.
3. Configura los parámetros de la capa de aplicación y publica desde la raíz del repositorio.

   ```bash
   cp infrastructure/terraform/demo/terraform.tfvars.example infrastructure/terraform/demo/terraform.tfvars
   # Edita terraform.tfvars con los valores de tu entorno.
   bash scripts/demo-up.sh
   bash scripts/demo-images.sh
   bash scripts/demo-deploy.sh
   ```

4. Abre la URL de CloudFront que imprime el despliegue, comprueba el inicio de sesión y, si quieres cargar la demostración, usa `SOLO=datos bash scripts/demo-deploy.sh` tras el primer ingreso de las cuentas de gestión. Consulta el [procedimiento completo de AWS](infrastructure/aws/README.md).

El aprovisionamiento crea recursos facturables. Cuando quieras retirar el entorno temporal y sus datos, usa `bash scripts/demo-down.sh` y revisa también los recursos de la capa permanente y la facturación.

### Publicar cambios en un entorno existente

Usa **GitHub → Actions → Desplegar SGM en AWS → Run workflow** desde `main`. El workflow requiere el entorno de aplicación ya levantado, un rol OIDC y las variables `SGM_AWS_DEPLOY_ROLE_ARN` y `SGM_AWS_DEPLOY_CONFIG`. En un fork, ajusta la confianza OIDC al repositorio y la comprobación de cuenta en el workflow a tu cuenta de AWS. Consulta la [configuración de GitHub Actions](docs/despliegue/github-actions.md).

## Arquitectura

```mermaid
flowchart LR
    Browser[Navegador] --> CDN[CloudFront]
    Browser --> Identity[Cognito]
    CDN --> Web[S3 frontend]
    CDN -->|/api/*| Gateway[NGINX en EC2]
    Gateway --> API[Siete servicios en Docker Compose]
    API <--> MQ[RabbitMQ en EC2]
    API --> DB[RDS PostgreSQL]
    API --> Files[S3 evidencias]
    Scheduler[EventBridge Scheduler] --> Queue[SQS revisión diaria]
    Queue --> API
    Queue -.-> DLQ[SQS cola de errores]
    API --> Mail[SES]
    API --> AI[Bedrock]
    API --> Logs[CloudWatch]
    GitHub[GitHub Actions] --> Registry[ECR]
    Registry --> API
```

En AWS, PostgreSQL está en RDS, los archivos están en S3 y los correos salen por SES. En local, Compose proporciona PostgreSQL, MinIO y Mailpit. Consulta el [diagrama completo, permisos y modelo de datos](docs/architecture/README.md) para ver la red, las bases por servicio y los flujos de eventos.

| Carpeta | Qué contiene |
|---|---|
| [`frontend/`](frontend) | Aplicación React y TypeScript |
| [`services/`](services) | Academic, Evidence, Followup, Notifications, Audit, Reports y Chatbot |
| [`packages/`](packages) | Bibliotecas compartidas de autenticación y eventos |
| [`contracts/`](contracts) | API, eventos y ejemplos |
| [`infrastructure/`](infrastructure) y [`scripts/`](scripts) | Compose, NGINX, Terraform, despliegue y datos de demostración |

## Pruebas y desarrollo

Desde la raíz, puedes ejecutar las pruebas de frontend sin iniciar los servicios:

```bash
npm ci --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend
```

Para los paquetes compartidos de Node:

```bash
npm ci
npm run build:packages
npm run test:packages
```

Las pruebas de integración de los servicios necesitan dependencias locales, como PostgreSQL, según el módulo. Las suites Python usan **Python 3.12** en CI. Consulta el [workflow de CI](.github/workflows/ci.yml) para repetir sus comandos y las [evidencias de validación](docs/architecture/evidencias-validacion.md) para ver qué cubren.

Más referencias: [índice de documentación](docs/README.md), [reglas de negocio](docs/business-rules.md), [auditoría de entrega](docs/auditoria-entrega-sgm.md) y [estado del proyecto](PROJECT_STATUS.md).
