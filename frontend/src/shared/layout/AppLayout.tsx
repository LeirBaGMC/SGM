import { useEffect, useRef, useState, type KeyboardEvent } from "react";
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
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(min-width: 1280px)").matches
  );
}

const ROLES: Record<string, string> = {
  admin: "Administrador",
  coordinador: "Coordinador",
  tutor: "Tutor",
  postulante: "Postulante",
};

/** "Katty Minda" → "KM"; un correo usa sus dos primeras letras. */
export const iniciales = (nombre: string) => {
  const partes = nombre.split(/[\s@.+]+/).filter(Boolean);
  return (
    (
      (partes[0]?.[0] ?? "") +
      (partes.length > 1 && !nombre.includes("@")
        ? partes[1][0]
        : (partes[0]?.[1] ?? ""))
    ).toUpperCase() || "?"
  );
};

export function AppLayout() {
  const sesion = useSesion();
  const ubicacion = useLocation();
  const [abierto, setAbierto] = useState(false);
  const [expandido, setExpandido] = useState(menuExpandidoInicial);
  const me = useMe(sesion.sub);
  const grupos = menuPara(sesion.roles);
  const actual = pantallaDe(ubicacion.pathname);

  const abrirMenu = useRef<HTMLButtonElement>(null);
  const cerrarMenu = useRef<HTMLButtonElement>(null);
  const contenido = useRef<HTMLElement>(null);

  useEffect(() => setAbierto(false), [ubicacion.pathname]);

  // Menú móvil como diálogo: foco al botón de cerrar y se cierra solo si la ventana pasa a escritorio.
  useEffect(() => {
    if (!abierto) return;
    cerrarMenu.current?.focus();
    const escritorio = window.matchMedia?.("(min-width: 1024px)");
    if (!escritorio) return;
    const ajustar = () => {
      if (escritorio.matches) setAbierto(false);
    };
    escritorio.addEventListener("change", ajustar);
    return () => escritorio.removeEventListener("change", ajustar);
  }, [abierto]);

  const cerrar = () => {
    setAbierto(false);
    requestAnimationFrame(() => abrirMenu.current?.focus());
  };

  /** Esc cierra; Tab y Shift+Tab quedan dentro del panel mientras está abierto en celular. */
  const tecladoMenu = (e: KeyboardEvent<HTMLElement>) => {
    if (!abierto) return;
    if (e.key === "Escape") {
      e.preventDefault();
      cerrar();
      return;
    }
    if (e.key !== "Tab") return;
    const focos = e.currentTarget.querySelectorAll<HTMLElement>(
      "a[href], button:not([disabled])",
    );
    const visibles = [...focos].filter((el) => el.offsetParent !== null);
    const primero = visibles[0];
    const ultimo = visibles[visibles.length - 1];
    if (e.shiftKey && document.activeElement === primero) {
      e.preventDefault();
      ultimo?.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primero?.focus();
    }
  };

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
    `${me.data?.usuario?.nombres ?? ""} ${me.data?.usuario?.apellidos ?? ""}`.trim() ||
    sesion.nombre ||
    "Usuario";

  /** Solo en escritorio con el menú reducido a íconos. */
  const rail = !expandido;
  const textoClase = cn(
    "overflow-hidden whitespace-nowrap transition-[opacity,max-width,transform] duration-200 ease-(--ease-salida) max-w-52",
    rail && "lg:pointer-events-none lg:max-w-0 lg:-translate-x-1 lg:opacity-0",
  );
  const [pista, setPista] = useState<{ texto: string; y: number } | null>(null);
  /** Etiqueta flotante a la derecha del ícono cuando el menú está reducido (el panel recorta lo que sale de él). */
  const conPista = (texto: string) =>
    rail
      ? {
          onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
            const r = e.currentTarget.getBoundingClientRect();
            setPista({ texto, y: r.top + r.height / 2 });
          },
          onMouseLeave: () => setPista(null),
          onFocus: (e: React.FocusEvent<HTMLElement>) => {
            const r = e.currentTarget.getBoundingClientRect();
            setPista({ texto, y: r.top + r.height / 2 });
          },
          onBlur: () => setPista(null),
        }
      : {};
  useEffect(() => setPista(null), [expandido, ubicacion.pathname]);

  return (
    <div className="flex min-h-full">
      <div
        className={cn(
          "fixed inset-0 z-30 bg-tinta/45 backdrop-blur-[2px] transition-opacity duration-300 lg:hidden",
          abierto ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={cerrar}
        aria-hidden
      />
      <aside
        id="barra-lateral"
        aria-label="Menú principal"
        role={abierto ? "dialog" : undefined}
        aria-modal={abierto || undefined}
        onKeyDown={tecladoMenu}
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 transition-[transform,width] duration-300 ease-(--ease-salida)",
          "lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:p-3 lg:pr-0",
          abierto
            ? "visible translate-x-0"
            : "invisible -translate-x-full lg:visible",
          expandido ? "lg:w-[17rem]" : "lg:w-[5.25rem]",
        )}
      >
        {/* Panel flotante: separado del borde y con esquinas redondeadas desde 1024 px. */}
        <div
          className={cn(
            "flex w-full flex-col overflow-hidden border-tinta/10 bg-white text-tinta lg:rounded-2xl lg:border",
            "lg:shadow-[0_1px_2px_rgb(27_58_92/0.05),0_12px_32px_-18px_rgb(27_58_92/0.25)]",
            abierto && "shadow-2xl",
          )}
        >
          <div
            className={cn(
              "flex h-16 shrink-0 items-center justify-between gap-2 px-4",
              rail && "lg:justify-center lg:px-0",
            )}
          >
            <div
              className={cn("flex items-center gap-2.5", rail && "lg:gap-0")}
            >
              <span
                aria-hidden
                className="relative grid size-9 shrink-0 place-items-center rounded-xl bg-marca text-sm font-bold text-white"
              >
                S
                <span className="absolute right-1 bottom-1 size-1.5 rounded-full bg-oro" />
              </span>
              <span className={cn("leading-tight", textoClase)}>
                <span className="block text-base font-bold tracking-wide">
                  SGM
                </span>
                <span className="block text-[11px] text-tinta/70">
                  Cursos preparatorios
                </span>
              </span>
            </div>
            <Boton
              variante="fantasma"
              tam="icono"
              ref={cerrarMenu}
              className="lg:hidden"
              onClick={cerrar}
              aria-label="Cerrar menú"
            >
              <X aria-hidden className="size-5" />
            </Boton>
          </div>

          <div
            className={cn(
              "mx-3 mb-3 flex items-center gap-3 rounded-xl bg-fondo p-2.5 transition-[background-color,padding] duration-200",
              rail && "lg:justify-center lg:gap-0 lg:bg-transparent lg:p-0",
            )}
            {...conPista(nombreUsuario)}
          >
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-full bg-realce text-xs font-semibold tracking-wide text-marca"
            >
              {iniciales(nombreUsuario)}
            </span>
            <span className={cn("min-w-0 leading-tight", textoClase)}>
              <span className="block truncate text-sm font-medium">
                {nombreUsuario}
              </span>
              <span className="block truncate text-xs text-tinta/70">
                {sesion.roles.map((r) => ROLES[r] ?? r).join(", ")}
              </span>
            </span>
          </div>

          <nav className="flex-1 overflow-x-hidden overflow-y-auto px-3 pt-1 pb-4">
            {grupos.map((g) => (
              <div key={g.rol} className={cn("mb-5", rail && "lg:mb-3")}>
                <p
                  className={cn(
                    "px-2.5 pb-1.5 text-[11px] font-semibold tracking-wider text-tinta/70 uppercase",
                    rail && "lg:hidden",
                  )}
                >
                  {g.titulo}
                </p>
                {rail && (
                  <hr
                    aria-hidden
                    className="mx-auto mb-2 hidden w-6 border-tinta/15 lg:block"
                  />
                )}
                <ul className="space-y-0.5">
                  {g.items.map((p) => {
                    const activo = actual?.ruta === p.ruta;
                    return (
                      <li key={p.ruta}>
                        <NavLink
                          to={p.ruta}
                          aria-label={p.etiqueta}
                          onClick={(e) => {
                            if (
                              !abierto ||
                              e.ctrlKey ||
                              e.metaKey ||
                              e.shiftKey ||
                              e.altKey
                            )
                              return;
                            setAbierto(false);
                            requestAnimationFrame(() =>
                              contenido.current?.focus(),
                            );
                          }}
                          {...conPista(p.etiqueta)}
                          aria-current={activo ? "page" : undefined}
                          className={cn(
                            "flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm transition-[background-color,color,transform] duration-150 active:scale-[0.97]",
                            rail &&
                              "lg:justify-center lg:gap-0 lg:px-0 lg:py-2.5",
                            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accion",
                            activo
                              ? "bg-realce font-semibold text-marca"
                              : "text-tinta/80 hover:bg-fondo hover:text-tinta",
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

          <div className="border-t border-tinta/10 p-3">
            <button
              type="button"
              onClick={() => void sesion.cerrarSesion()}
              aria-label="Cerrar sesión"
              {...conPista("Cerrar sesión")}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-sm text-tinta/80 transition-colors duration-150",
                "hover:bg-fondo hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accion",
                rail && "lg:justify-center lg:gap-0 lg:px-0",
              )}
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
          aria-label={
            expandido ? "Ocultar menú lateral" : "Mostrar menú lateral"
          }
          aria-expanded={expandido}
          aria-controls="barra-lateral"
          title={expandido ? "Ocultar menú" : "Mostrar menú"}
          className={cn(
            "absolute top-[3.15rem] -right-3 z-10 hidden size-7 place-items-center rounded-full border border-tinta/15 bg-white text-marca shadow-md lg:grid",
            "transition-[transform,background-color] duration-200 hover:scale-110 hover:bg-fondo",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accion",
          )}
        >
          <ChevronLeft
            aria-hidden
            className={cn(
              "size-4 transition-transform duration-300",
              !expandido && "rotate-180",
            )}
          />
        </button>
      </aside>

      {pista && (
        <div
          role="tooltip"
          className="pointer-events-none fixed left-[5.75rem] z-50 hidden -translate-y-1/2 animate-aparecer rounded-lg bg-tinta px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-white shadow-lg lg:block"
          style={{ top: pista.y }}
        >
          {pista.texto}
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col" inert={abierto}>
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-tinta/10 bg-fondo/85 px-3 backdrop-blur-md sm:px-6 lg:h-16">
          <Boton
            variante="fantasma"
            tam="icono"
            ref={abrirMenu}
            className="lg:hidden"
            onClick={() => setAbierto(true)}
            aria-label="Abrir menú"
            aria-expanded={abierto}
            aria-haspopup="dialog"
            aria-controls="barra-lateral"
          >
            <Menu aria-hidden className="size-5" />
          </Boton>
          <p className="truncate font-medium">{actual?.etiqueta ?? "Inicio"}</p>
        </header>
        <main
          ref={contenido}
          tabIndex={-1}
          className="mx-auto w-full max-w-screen-2xl flex-1 p-4 outline-none sm:p-6"
        >
          {me.isSuccess ? (
            // La clave reinicia la animación de entrada en cada pantalla.
            <div key={ubicacion.pathname} className="animate-entrar">
              <Outlet />
            </div>
          ) : me.isError ? (
            <ErrorEstado
              mensaje={me.error.message}
              reintentar={() => void me.refetch()}
            />
          ) : (
            <Cargando texto="Preparando tu cuenta…" />
          )}
        </main>
      </div>
    </div>
  );
}
