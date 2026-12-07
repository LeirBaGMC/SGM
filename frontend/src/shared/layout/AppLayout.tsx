import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { ChevronLeft, LogOut, Menu, X } from "lucide-react";
import { useSesion } from "@/shared/auth/useSesion";
import { useMe } from "@/shared/auth/useMe";
import { Cargando, ErrorEstado } from "@/shared/ui/Estados";
import { Boton } from "@/shared/ui/Boton";
import { cn } from "@/shared/ui/cn";
import { menuPara, pantallaDe } from "./menu";

/**
 * Barra lateral: en celular y tablet (<1024) es un panel que entra desde la izquierda con la hamburguesa.
 * Desde 1024 px se puede ocultar a una franja de íconos con el botón del encabezado (animado);
 * arranca abierta desde 1280 px y recuerda la elección del usuario. docs/diseno/mapa-pantallas.md §2.
 */
const CLAVE_MENU = "sgm.menu.expandido";

function menuExpandidoInicial(): boolean {
  try {
    const guardado = window.localStorage.getItem(CLAVE_MENU);
    if (guardado !== null) return guardado === "1";
  } catch {
    // Sin almacenamiento local (modo privado estricto): se usa el ancho.
  }
  return typeof window.matchMedia === "function" && window.matchMedia("(min-width: 1280px)").matches;
}

const ROLES: Record<string, string> = { admin: "Administrador", coordinador: "Coordinador", tutor: "Tutor", postulante: "Postulante" };

/** "Katty Minda" → "KM"; un correo usa sus dos primeras letras. */
export const iniciales = (nombre: string) => {
  const partes = nombre.split(/[\s@.+]+/).filter(Boolean);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 && !nombre.includes("@") ? partes[1][0] : (partes[0]?.[1] ?? ""))).toUpperCase() || "?";
};

export function AppLayout() {
  const sesion = useSesion();
  const ubicacion = useLocation();
  const [abierto, setAbierto] = useState(false);
  const [expandido, setExpandido] = useState(menuExpandidoInicial);
  const me = useMe(sesion.sub);
  const grupos = menuPara(sesion.roles);
  const actual = pantallaDe(ubicacion.pathname);

  useEffect(() => setAbierto(false), [ubicacion.pathname]);

  const alternarMenu = () => {
    const siguiente = !expandido;
    setExpandido(siguiente);
    try {
      window.localStorage.setItem(CLAVE_MENU, siguiente ? "1" : "0");
    } catch {
      // La elección dura solo esta visita.
    }
  };

  // En celular el panel siempre muestra texto; en escritorio depende de "expandido".
  const nombreUsuario =
    `${me.data?.usuario?.nombres ?? ""} ${me.data?.usuario?.apellidos ?? ""}`.trim() || sesion.nombre || "Usuario";

  const conTexto = abierto || expandido;
  const textoClase = cn(
    "whitespace-nowrap transition-[opacity,transform] duration-200 ease-(--ease-salida)",
    !conTexto && "lg:pointer-events-none lg:-translate-x-1 lg:opacity-0",
  );

  return (
    <div className="flex min-h-full">
      <div
        className={cn(
          "fixed inset-0 z-30 bg-marca/45 backdrop-blur-[2px] transition-opacity duration-300 lg:hidden",
          abierto ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={() => setAbierto(false)}
        aria-hidden
      />
      <aside
        id="barra-lateral"
        aria-label="Menú principal"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 transition-[transform,width] duration-300 ease-(--ease-salida)",
          "lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:p-3 lg:pr-0",
          abierto ? "translate-x-0" : "-translate-x-full",
          expandido ? "lg:w-[17rem]" : "lg:w-[5.25rem]",
        )}
      >
        {/* Panel flotante: separado del borde y con esquinas redondeadas desde 1024 px. */}
        <div
          className={cn(
            "flex w-full flex-col overflow-hidden bg-marca text-fondo lg:rounded-2xl",
            "lg:shadow-[0_1px_2px_rgb(38_46_54/0.08),0_12px_32px_-16px_rgb(38_46_54/0.45)]",
            abierto && "shadow-2xl",
          )}
        >
          <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-4">
            <div className="flex items-center gap-2.5">
              <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-fondo text-sm font-bold text-marca">
                S
              </span>
              <span className={cn("leading-tight", textoClase)}>
                <span className="block text-base font-bold tracking-wide">SGM</span>
                <span className="block text-[11px] text-fondo/75">Cursos preparatorios</span>
              </span>
            </div>
            <Boton
              variante="fantasma"
              tam="icono"
              className="text-fondo hover:bg-white/10 lg:hidden"
              onClick={() => setAbierto(false)}
              aria-label="Cerrar menú"
            >
              <X aria-hidden className="size-5" />
            </Boton>
          </div>

          <div className="mx-3 mb-3 flex items-center gap-3 rounded-xl bg-white/[0.06] p-2.5">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-full bg-fondo/15 text-xs font-semibold tracking-wide text-fondo ring-1 ring-fondo/20"
            >
              {iniciales(nombreUsuario)}
            </span>
            <span className={cn("min-w-0 leading-tight", textoClase)}>
              <span className="block truncate text-sm font-medium">{nombreUsuario}</span>
              <span className="block truncate text-xs text-fondo/70">{sesion.roles.map((r) => ROLES[r] ?? r).join(", ")}</span>
            </span>
          </div>

          <nav className="flex-1 overflow-x-hidden overflow-y-auto px-3 pt-1 pb-4">
            {grupos.map((g) => (
              <div key={g.rol} className="mb-5">
                <p className={cn("px-2.5 pb-1.5 text-[11px] font-semibold tracking-wider text-fondo/70 uppercase", textoClase)}>
                  {g.titulo}
                </p>
                <ul className="space-y-0.5">
                  {g.items.map((p) => {
                    const activo = actual?.ruta === p.ruta;
                    return (
                      <li key={p.ruta}>
                        <NavLink
                          to={p.ruta}
                          title={conTexto ? undefined : p.etiqueta}
                          aria-label={p.etiqueta}
                          aria-current={activo ? "page" : undefined}
                          className={cn(
                            "flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm transition-colors duration-150",
                            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fondo",
                            activo ? "bg-fondo font-semibold text-marca shadow-sm" : "text-fondo/90 hover:bg-white/10 hover:text-fondo",
                          )}
                        >
                          <p.icono aria-hidden className="size-5 shrink-0" />
                          <span className={textoClase}>{p.etiqueta}</span>
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          <div className="border-t border-fondo/10 p-3">
            <button
              type="button"
              onClick={() => void sesion.cerrarSesion()}
              title={conTexto ? undefined : "Cerrar sesión"}
              aria-label="Cerrar sesión"
              className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-sm text-fondo/90 transition-colors duration-150 hover:bg-white/10 hover:text-fondo focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fondo"
            >
              <LogOut aria-hidden className="size-5 shrink-0" />
              <span className={textoClase}>Cerrar sesión</span>
            </button>
          </div>
        </div>

        {/* Botón redondo en el borde del panel para ocultarlo o mostrarlo (solo escritorio). */}
        <button
          type="button"
          onClick={alternarMenu}
          aria-label={expandido ? "Ocultar menú lateral" : "Mostrar menú lateral"}
          aria-expanded={expandido}
          aria-controls="barra-lateral"
          title={expandido ? "Ocultar menú" : "Mostrar menú"}
          className={cn(
            "absolute top-[3.15rem] -right-3 z-10 hidden size-7 place-items-center rounded-full border border-marca/15 bg-white text-marca shadow-md lg:grid",
            "transition-[transform,background-color] duration-200 hover:scale-110 hover:bg-fondo",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accion",
          )}
        >
          <ChevronLeft aria-hidden className={cn("size-4 transition-transform duration-300", !expandido && "rotate-180")} />
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-marca/10 bg-fondo/85 px-3 backdrop-blur-md sm:px-6 lg:h-16">
          <Boton
            variante="fantasma"
            tam="icono"
            className="lg:hidden"
            onClick={() => setAbierto(true)}
            aria-label="Abrir menú"
            aria-expanded={abierto}
            aria-controls="barra-lateral"
          >
            <Menu aria-hidden className="size-5" />
          </Boton>
          <p className="truncate font-medium">{actual?.etiqueta ?? "Inicio"}</p>
        </header>
        <main className="mx-auto w-full max-w-screen-2xl flex-1 p-4 sm:p-6">
          {me.isSuccess ? (
            // La clave reinicia la animación de entrada en cada pantalla.
            <div key={ubicacion.pathname} className="animate-entrar">
              <Outlet />
            </div>
          ) : me.isError ? (
            <ErrorEstado mensaje={me.error.message} reintentar={() => void me.refetch()} />
          ) : (
            <Cargando texto="Preparando tu cuenta…" />
          )}
        </main>
      </div>
    </div>
  );
}
