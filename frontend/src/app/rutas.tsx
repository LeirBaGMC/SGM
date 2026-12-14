import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom";
import { RequiereRol, RequiereSesion } from "@/shared/auth/Guardias";
import type { Rol } from "@/shared/auth/roles";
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
const coord = () => import("@/modules/academic/coordinador");
const MisProgramas = lazy(() => coord().then((m) => ({ default: m.MisProgramas })));
const Convocatorias = lazy(() => coord().then((m) => ({ default: m.Convocatorias })));
const Cursos = lazy(() => coord().then((m) => ({ default: m.Cursos })));
const Actividades = lazy(() => coord().then((m) => ({ default: m.Actividades })));
const AsignacionTutores = lazy(() => coord().then((m) => ({ default: m.AsignacionTutores })));
const post = () => import("@/modules/academic/postulante");
const Inscripcion = lazy(() => post().then((m) => ({ default: m.Inscripcion })));
const Perfil = lazy(() => post().then((m) => ({ default: m.Perfil })));
const MiAvance = lazy(() => import("@/modules/followup/MiAvance").then((m) => ({ default: m.MiAvance })));
const MisActividades = lazy(() => import("@/modules/evidence/MisActividades").then((m) => ({ default: m.MisActividades })));
const MisDocumentos = lazy(() => import("@/modules/evidence/MisDocumentos").then((m) => ({ default: m.MisDocumentos })));
const Bitacora = lazy(() => import("@/modules/audit/Bitacora").then((m) => ({ default: m.Bitacora })));
const Dashboard = lazy(() => import("@/modules/reports/Dashboard").then((m) => ({ default: m.Dashboard })));
const Reportes = lazy(() => import("@/modules/reports/Reportes").then((m) => ({ default: m.Reportes })));
const chatbot = () => import("@/modules/chatbot");
const Asistente = lazy(() => chatbot().then((m) => ({ default: m.Asistente })));
const GestionFaq = lazy(() => chatbot().then((m) => ({ default: m.GestionFaq })));
const ConsultasEscaladas = lazy(() => chatbot().then((m) => ({ default: m.ConsultasEscaladas })));
const tutor = () => import("@/modules/followup/tutor");
const MisPostulantes = lazy(() => tutor().then((m) => ({ default: m.MisPostulantes })));
const FichaPostulante = lazy(() => tutor().then((m) => ({ default: m.FichaPostulante })));
const EvidenciasPorRevisar = lazy(() =>
  import("@/modules/evidence/EvidenciasPorRevisar").then((m) => ({ default: m.EvidenciasPorRevisar })),
);

/** Pantallas ya construidas; el resto muestra "Pendiente" hasta su entrega. */
const CONSTRUIDAS: Record<string, ReactNode> = {
  "/admin/usuarios": <Usuarios />,
  "/admin/programas": <Programas />,
  "/admin/parametros": <Parametros />,
  "/admin/auditoria": <Bitacora />,
  "/coordinador/programas": <MisProgramas />,
  "/coordinador/inscripciones": <AsignacionTutores />,
  "/postulante/inscripcion": <Inscripcion />,
  "/postulante/perfil": <Perfil />,
  "/postulante/avance": <MiAvance />,
  "/postulante/actividades": <MisActividades />,
  "/postulante/documentos": <MisDocumentos />,
  "/tutor/evidencias": <EvidenciasPorRevisar />,
  "/coordinador/evidencias": <EvidenciasPorRevisar />,
  "/tutor/postulantes": <MisPostulantes />,
  "/dashboard": <Dashboard />,
  "/reportes": <Reportes />,
  "/asistente": <Asistente />,
  "/coordinador/faq": <GestionFaq />,
};

/** Pantallas internas accesibles desde otras vistas. */
const ROLES_GESTION = ["admin", "coordinador"] as const;
const SUBRUTAS: { ruta: string; elemento: ReactNode; roles: readonly Rol[] }[] = [
  { ruta: "/coordinador/programas/:programaId/convocatorias", elemento: <Convocatorias />, roles: ROLES_GESTION },
  { ruta: "/coordinador/convocatorias/:convocatoriaId/cursos", elemento: <Cursos />, roles: ROLES_GESTION },
  { ruta: "/coordinador/cursos/:cursoId/actividades", elemento: <Actividades />, roles: ROLES_GESTION },
  { ruta: "/coordinador/consultas", elemento: <ConsultasEscaladas />, roles: ["coordinador"] },
  { ruta: "/tutor/postulantes/:inscripcionId", elemento: <FichaPostulante />, roles: ["tutor"] },
];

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
      ...SUBRUTAS.map((r) => ({
        path: r.ruta.slice(1),
        element: (
          <RequiereRol roles={r.roles}>
            <Suspense fallback={<Cargando />}>{r.elemento}</Suspense>
          </RequiereRol>
        ),
      })),
      { path: "*", element: <NoEncontrada /> },
    ],
  },
];

export const crearRouter = () => createBrowserRouter(rutas);
