import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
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
  const conTexto = abierto || expandido;
  const textoClase = cn(
    "whitespace-nowrap transition-[opacity,transform] duration-200 ease-(--ease-salida)",
    !conTexto && "lg:pointer-events-none lg:-translate-x-1 lg:opacity-0",
  );

  return (
    <div className="flex min-h-full">
      <div
        className={cn(
          "fixed inset-0 z-30 bg-bosque/45 backdrop-blur-[2px] transition-opacity duration-300 lg:hidden",
          abierto ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={() => setAbierto(false)}
        aria-hidden
      />
      <aside
        id="barra-lateral"
        aria-label="Menú principal"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col overflow-hidden bg-bosque text-papel",
          "transition-[transform,width] duration-300 ease-(--ease-salida) lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
          abierto ? "translate-x-0 shadow-2xl" : "-translate-x-full",
          expandido ? "lg:w-64" : "lg:w-[4.5rem]",
        )}
      >
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-4">
          <div className="flex items-center gap-2.5">
            <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-papel text-sm font-bold text-bosque">
              S
            </span>
            <span className={cn("leading-tight", textoClase)}>
              <span className="block text-base font-bold tracking-wide">SGM</span>
              <span className="block text-[11px] text-papel/75">Cursos preparatorios</span>
            </span>
          </div>
          <Boton
            variante="fantasma"
            tam="icono"
            className="text-papel hover:bg-white/10 lg:hidden"
            onClick={() => setAbierto(false)}
            aria-label="Cerrar menú"
          >
            <X aria-hidden className="size-5" />
          </Boton>
        </div>
        <nav className="flex-1 overflow-x-hidden overflow-y-auto px-3 pt-2 pb-4">
          {grupos.map((g) => (
            <div key={g.rol} className="mb-5">
              <p className={cn("px-2.5 pb-1.5 text-[11px] font-semibold tracking-wider text-papel/70 uppercase", textoClase)}>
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
                          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-papel",
                          activo ? "bg-papel font-semibold text-bosque shadow-sm" : "text-papel/90 hover:bg-white/10 hover:text-papel",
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
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-bosque/10 bg-white/85 px-3 backdrop-blur-md sm:px-4">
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
          <Boton
            variante="fantasma"
            tam="icono"
            className="hidden lg:inline-flex"
            onClick={alternarMenu}
            aria-label={expandido ? "Ocultar menú lateral" : "Mostrar menú lateral"}
            aria-expanded={expandido}
            aria-controls="barra-lateral"
          >
            {expandido ? <PanelLeftClose aria-hidden className="size-5" /> : <PanelLeftOpen aria-hidden className="size-5" />}
          </Boton>
          <p className="truncate font-medium">{actual?.etiqueta ?? "Inicio"}</p>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right text-sm leading-tight sm:block">
              <p className="font-medium">{`${me.data?.usuario?.nombres ?? ""} ${me.data?.usuario?.apellidos ?? ""}`.trim() || sesion.nombre}</p>
              <p className="text-xs text-tinta/70">{sesion.roles.join(", ")}</p>
            </div>
            <Boton variante="secundario" tam="chico" onClick={() => void sesion.cerrarSesion()}>
              <LogOut aria-hidden className="size-4" />
              <span className="hidden sm:inline">Cerrar sesión</span>
            </Boton>
          </div>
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
