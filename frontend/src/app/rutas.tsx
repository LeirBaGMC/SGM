import type { ReactNode } from "react";
import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom";
import { RequiereRol, RequiereSesion } from "@/shared/auth/Guardias";
import { useSesion } from "@/shared/auth/useSesion";
import { AppLayout } from "@/shared/layout/AppLayout";
import { PANTALLAS, rutaInicio } from "@/shared/layout/menu";
import { Usuarios } from "@/modules/academic/Usuarios";
import { Callback } from "./paginas/Callback";
import { Login } from "./paginas/Login";
import { NoEncontrada, Pendiente } from "./paginas/Pendiente";

/** Pantallas ya construidas; el resto muestra "Pendiente" hasta su entrega. */
const CONSTRUIDAS: Record<string, ReactNode> = {
  "/admin/usuarios": <Usuarios />,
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
        element: <RequiereRol roles={p.roles}>{CONSTRUIDAS[p.ruta] ?? <Pendiente titulo={p.etiqueta} />}</RequiereRol>,
      })),
      { path: "*", element: <NoEncontrada /> },
    ],
  },
];

export const crearRouter = () => createBrowserRouter(rutas);
