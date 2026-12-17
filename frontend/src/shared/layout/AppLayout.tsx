import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { useSesion } from "@/shared/auth/useSesion";
import { useMe } from "@/shared/auth/useMe";
import { Cargando, ErrorEstado } from "@/shared/ui/Estados";
import { Boton } from "@/shared/ui/Boton";
import { cn } from "@/shared/ui/cn";
import { menuPara, pantallaDe } from "./menu";

/**
 * Barra lateral: oculta con hamburguesa (<1024), colapsable a íconos (1024–1365),
 * fija y expandida (≥1366). docs/diseno/mapa-pantallas.md §2.
 */
export function AppLayout() {
  const sesion = useSesion();
  const ubicacion = useLocation();
  const [abierto, setAbierto] = useState(false);
  const abrirMenu = useRef<HTMLButtonElement>(null);
  const contenido = useRef<HTMLElement>(null);
  const cerrarMenu = useRef<HTMLButtonElement>(null);
  const [expandido, setExpandido] = useState(false);
  const me = useMe(sesion.sub);
  const grupos = menuPara(sesion.roles);
  const actual = pantallaDe(ubicacion.pathname);

  useEffect(() => setAbierto(false), [ubicacion.pathname]);

  useEffect(() => {
    if (!abierto) return;
    cerrarMenu.current?.focus();
    const escritorio = window.matchMedia("(min-width: 1024px)");
    const ajustar = () => { if (escritorio.matches) setAbierto(false); };
    escritorio.addEventListener("change", ajustar);
    return () => escritorio.removeEventListener("change", ajustar);
  }, [abierto]);

  function cerrar() {
    setAbierto(false);
    requestAnimationFrame(() => abrirMenu.current?.focus());
  }

  function tecladoMenu(event: KeyboardEvent<HTMLElement>) {
    if (!abierto) return;
    if (event.key === "Escape") {
      event.preventDefault();
      cerrar();
    }
    if (event.key === "Tab") {
      const links = event.currentTarget.querySelectorAll("nav a");
      const primero = cerrarMenu.current;
      const ultimo = links[links.length - 1] ?? primero;
      if (event.shiftKey && document.activeElement === primero) {
        event.preventDefault();
        (ultimo as HTMLElement | null)?.focus();
      } else if (!event.shiftKey && document.activeElement === ultimo) {
        event.preventDefault();
        primero?.focus();
      }
    }
  }

  const conTexto = abierto || expandido;
  const textoClase = conTexto ? "inline" : "lg:sr-only laptop:not-sr-only laptop:inline";

  return (
    <div className="flex min-h-full">
      {abierto && <div className="fixed inset-0 z-30 bg-tinta/40 backdrop-blur-[3px] motion-safe:animate-[revelar_160ms_ease-out] lg:hidden" onClick={cerrar} aria-hidden />}
      <aside
        id="barra-lateral"
        aria-label="Menú principal"
        role={abierto ? "dialog" : undefined}
        aria-modal={abierto || undefined}
        onKeyDown={tecladoMenu}
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-denim text-tinta motion-safe:transition-transform motion-safe:duration-200 lg:visible lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
          abierto ? "visible translate-x-0 shadow-xl" : "invisible -translate-x-full",
          expandido ? "lg:w-64" : "lg:w-16 laptop:w-64",
        )}
      >
        <div className="flex h-14 items-center justify-between px-4">
          <span className={cn("text-lg font-bold", textoClase)}>SGM</span>
          <Boton variante="fantasma" tam="icono" ref={cerrarMenu} className="lg:hidden" onClick={cerrar} aria-label="Cerrar menú">
            <X aria-hidden className="size-5" />
          </Boton>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 pb-4">
          {grupos.map((g) => (
            <div key={g.rol} className="mb-4">
              <p className={cn("px-2 pb-1 text-xs font-semibold tracking-wide uppercase", textoClase)}>{g.titulo}</p>
              <ul className="space-y-1">
                {g.items.map((p) => (
                  <li key={p.ruta}>
                    <NavLink
                      to={p.ruta}
                      onClick={(event) => {
                        if (!abierto || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                        setAbierto(false);
                        requestAnimationFrame(() => contenido.current?.focus());
                      }}
                      title={p.etiqueta}
                      aria-label={p.etiqueta}
                      className={() =>
                        cn(
                          "flex items-center gap-3 rounded-lg border-l-4 px-2 py-2 text-sm",
                          actual?.ruta === p.ruta ? "border-laca bg-coco font-semibold" : "border-transparent hover:bg-coco/40",
                        )
                      }
                    >
                      <p.icono aria-hidden className="size-5 shrink-0" />
                      <span className={textoClase}>{p.etiqueta}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="hidden border-t border-tinta/15 p-2 lg:block laptop:hidden">
          <Boton
            variante="fantasma"
            tam="icono"
            onClick={() => setExpandido((v) => !v)}
            aria-label={expandido ? "Contraer menú" : "Expandir menú"}
            aria-expanded={expandido}
            aria-controls="barra-lateral"
          >
            {expandido ? <PanelLeftClose aria-hidden className="size-5" /> : <PanelLeftOpen aria-hidden className="size-5" />}
          </Boton>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col" inert={abierto}>
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-tinta/10 bg-white/95 px-4 shadow-sm backdrop-blur-sm">
          <Boton
            variante="fantasma"
            tam="icono"
            className="lg:hidden"
            ref={abrirMenu}
            onClick={() => setAbierto(true)}
            aria-label="Abrir menú"
            aria-expanded={abierto}
            aria-haspopup="dialog"
            aria-controls="barra-lateral"
          >
            <Menu aria-hidden className="size-5" />
          </Boton>
          <p className="truncate font-medium">{actual?.etiqueta ?? "Inicio"}</p>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right text-sm leading-tight sm:block">
              <p className="font-medium">{`${me.data?.usuario?.nombres ?? ""} ${me.data?.usuario?.apellidos ?? ""}`.trim() || sesion.nombre}</p>
              <p className="text-xs text-tinta/70">{sesion.roles.join(", ")}</p>
            </div>
            <Boton variante="secundario" tam="chico" aria-label="Cerrar sesión" onClick={() => void sesion.cerrarSesion()}>
              <LogOut aria-hidden className="size-4" />
              <span className="hidden sm:inline">Cerrar sesión</span>
            </Boton>
          </div>
        </header>
        <main ref={contenido} tabIndex={-1} className="mx-auto w-full max-w-screen-2xl flex-1 p-4 sm:p-6">
          {me.isSuccess ? (
            <Outlet />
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
