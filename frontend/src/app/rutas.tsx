import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom";
import { RequiereRol, RequiereSesion } from "@/shared/auth/Guardias";
import { useSesion } from "@/shared/auth/useSesion";
import { AppLayout } from "@/shared/layout/AppLayout";
import { PANTALLAS, rutaInicio } from "@/shared/layout/menu";
import { Cargando } from "@/shared/ui/Estados";
import { Callback } from "./paginas/Callback";
import { Login } from "./paginas/Login";
import { NoEncontrada, Pendiente } from "./paginas/Pendiente";

// Cada pantalla se descarga al abrirla (code splitting).
const Usuarios = lazy(() => import("@/modules/academic/Usuarios").then((m) => ({ default: m.Usuarios })));
const Programas = lazy(() => import("@/modules/academic/Programas").then((m) => ({ default: m.Programas })));
const Parametros = lazy(() => import("@/modules/academic/Parametros").then((m) => ({ default: m.Parametros })));

/** Pantallas ya construidas; el resto muestra "Pendiente" hasta su entrega. */
const CONSTRUIDAS: Record<string, ReactNode> = {
  "/admin/usuarios": <Usuarios />,
  "/admin/programas": <Programas />,
  "/admin/parametros": <Parametros />,
};

function Inicio() {
  return <Navigate to={rutaInicio(useSesion().roles)} replace />;
}

export const rutas: RouteObject[] = [
  { path: "/login", element: <Login /> },
  { path: "/auth/callback", element: <Callback /> },
  {
    path: "/",
    element: (
      <RequiereSesion>
        <AppLayout />
      </RequiereSesion>
    ),
    children: [
      { index: true, element: <Inicio /> },
      ...PANTALLAS.map((p) => ({
        path: p.ruta.slice(1),
        element: <RequiereRol roles={p.roles}>
            <Suspense fallback={<Cargando />}>{CONSTRUIDAS[p.ruta] ?? <Pendiente titulo={p.etiqueta} />}</Suspense>
          </RequiereRol>,
      })),
      { path: "*", element: <NoEncontrada /> },
    ],
  },
];

export const crearRouter = () => createBrowserRouter(rutas);
