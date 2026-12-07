# Frontend SGM

React + TypeScript + Vite, Tailwind, React Router, TanStack Query, React Hook Form + Zod, Sonner y react-oidc-context (MASTER_PLAN §2).

## Correr en local

```bash
cd frontend
cp .env.example .env.local   # valores del User Pool, cliente local y dominio de Cognito
npm install
npm run dev                  # http://localhost:5173
```

- El login es el managed login de Cognito con Authorization Code + PKCE, también en local. El callback es `http://localhost:5173/auth/callback`.
- Vite reenvía `/api/*` a NGINX en `http://localhost:8080` (levanta antes `docker compose --profile apps up`).
- Las APIs reciben el **Access Token**. Los roles salen de `cognito:groups`; sin grupo = postulante.

## Estructura

| Carpeta | Contenido |
|---|---|
| `src/app` | Rutas, login, callback y páginas genéricas |
| `src/shared/auth` | Configuración OIDC, roles, `useSesion`, guardias de sesión y de rol |
| `src/shared/api` | Cliente HTTP (`/api/v1/<servicio>`, errores RFC 7807) y `QueryClient` |
| `src/shared/layout` | Barra lateral por rol, barra superior y menú (`menu.ts`) |
| `src/shared/ui` | `Boton`, `Tarjeta`, `TablaPaginada`, `Formulario` y campos, `Semaforo`, estados |
| `src/modules/<servicio>` | Pantallas de cada módulo |

## Agregar una pantalla

1. Crea el componente en `src/modules/<servicio>/`.
2. Si es nueva en el menú, agrégala a `PANTALLAS` en `src/shared/layout/menu.ts` con sus roles.
3. Regístrala en `CONSTRUIDAS` de `src/app/rutas.tsx`. Las rutas sin componente muestran "Pendiente".
4. Usa `useApi()` + `useQuery` para leer, `TablaPaginada` para listas y `Formulario` con un esquema Zod para formularios.

## Comandos

`npm run typecheck`, `npm test`, `npm run build`.
