import {
  BarChart3,
  Bot,
  BookOpen,
  ClipboardCheck,
  FileText,
  FolderKanban,
  Gauge,
  HelpCircle,
  History,
  LayoutDashboard,
  ListChecks,
  MessageSquareWarning,
  Settings,
  UserCircle,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { ROLES, type Rol } from "@/shared/auth/roles";

export interface Pantalla {
  ruta: string;
  etiqueta: string;
  icono: LucideIcon;
  roles: readonly Rol[];
}

/** Pantallas del menú (docs/diseno/mapa-pantallas.md §4). */
export const PANTALLAS: Pantalla[] = [
  { ruta: "/dashboard", etiqueta: "Dashboard", icono: LayoutDashboard, roles: ["admin", "coordinador"] },
  { ruta: "/admin/programas", etiqueta: "Programas y coordinadores", icono: FolderKanban, roles: ["admin"] },
  { ruta: "/admin/usuarios", etiqueta: "Usuarios y roles", icono: UserCog, roles: ["admin"] },
  { ruta: "/admin/parametros", etiqueta: "Parámetros", icono: Settings, roles: ["admin"] },
  { ruta: "/admin/auditoria", etiqueta: "Bitácora de auditoría", icono: History, roles: ["admin", "coordinador"] },
  { ruta: "/coordinador/programas", etiqueta: "Mis programas", icono: FolderKanban, roles: ["coordinador"] },
  { ruta: "/coordinador/inscripciones", etiqueta: "Asignación de tutores", icono: Users, roles: ["coordinador"] },
  { ruta: "/coordinador/faq", etiqueta: "Preguntas frecuentes", icono: HelpCircle, roles: ["coordinador"] },
  { ruta: "/coordinador/consultas", etiqueta: "Consultas escaladas", icono: MessageSquareWarning, roles: ["coordinador"] },
  { ruta: "/reportes", etiqueta: "Reportes", icono: BarChart3, roles: ["admin", "coordinador"] },
  { ruta: "/tutor/postulantes", etiqueta: "Mis postulantes", icono: Users, roles: ["tutor"] },
  { ruta: "/tutor/evidencias", etiqueta: "Evidencias por revisar", icono: ClipboardCheck, roles: ["tutor"] },
  { ruta: "/postulante/avance", etiqueta: "Mi avance", icono: Gauge, roles: ["postulante"] },
  { ruta: "/postulante/inscripcion", etiqueta: "Inscripción", icono: BookOpen, roles: ["postulante"] },
  { ruta: "/postulante/actividades", etiqueta: "Mis actividades", icono: ListChecks, roles: ["postulante"] },
  { ruta: "/postulante/documentos", etiqueta: "Mis documentos", icono: FileText, roles: ["postulante"] },
  { ruta: "/postulante/perfil", etiqueta: "Perfil", icono: UserCircle, roles: ["postulante"] },
  {
    ruta: "/asistente",
    etiqueta: "Asistente virtual",
    icono: Bot,
    roles: ["admin", "coordinador", "tutor", "postulante"],
  },
];

export const TITULO_ROL: Record<Rol, string> = {
  admin: "Administración",
  coordinador: "Coordinación",
  tutor: "Tutoría",
  postulante: "Postulante",
};

export interface GrupoMenu {
  rol: Rol;
  titulo: string;
  items: Pantalla[];
}

/** Un grupo por rol; una pantalla compartida aparece solo en el primer grupo. */
export function menuPara(roles: readonly Rol[]): GrupoMenu[] {
  const vistas = new Set<string>();
  return ROLES.filter((r) => roles.includes(r))
    .map((rol) => {
      const items = PANTALLAS.filter((p) => p.roles.includes(rol) && !vistas.has(p.ruta));
      items.forEach((p) => vistas.add(p.ruta));
      return { rol, titulo: TITULO_ROL[rol], items };
    })
    .filter((g) => g.items.length > 0);
}

/** Subrutas que pertenecen a una pantalla del menú (para el título y el resaltado). */
const PADRES: [prefijo: string, ruta: string][] = [
  ["/coordinador/convocatorias/", "/coordinador/programas"],
  ["/coordinador/cursos/", "/coordinador/programas"],
];

/** Pantalla del menú a la que pertenece una ruta, incluidas las subrutas. */
export function pantallaDe(pathname: string): Pantalla | undefined {
  const ruta = PADRES.find(([prefijo]) => pathname.startsWith(prefijo))?.[1] ?? pathname;
  return PANTALLAS.find((p) => ruta === p.ruta || ruta.startsWith(`${p.ruta}/`));
}

export function rutaInicio(roles: readonly Rol[]): string {
  return menuPara(roles)[0]?.items[0]?.ruta ?? "/postulante/avance";
}
