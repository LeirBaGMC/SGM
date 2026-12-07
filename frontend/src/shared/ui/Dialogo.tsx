import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { Boton } from "./Boton";
import { cn } from "./cn";

interface DialogoProps {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  children: ReactNode;
  ancho?: "normal" | "amplio";
}

/** Diálogo modal nativo: foco atrapado, Escape y fondo inerte los da el navegador. */
export function Dialogo({ abierto, alCerrar, titulo, children, ancho = "normal" }: DialogoProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="dialogo-titulo"
      onCancel={(e) => {
        e.preventDefault();
        alCerrar();
      }}
      className={cn(
        "m-auto w-[calc(100%-2rem)] rounded-tarjeta bg-white p-0 text-tinta shadow-xl backdrop:bg-tinta/40",
        ancho === "amplio" ? "max-w-3xl" : "max-w-lg",
      )}
    >
      {abierto && (
        <div className="p-5 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <h2 id="dialogo-titulo" className="text-lg font-semibold">
              {titulo}
            </h2>
            <Boton variante="fantasma" tam="icono" onClick={alCerrar} aria-label="Cerrar">
              <X aria-hidden className="size-5" />
            </Boton>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

interface ConfirmarAccionProps {
  abierto: boolean;
  titulo: string;
  mensaje: ReactNode;
  textoConfirmar: string;
  ocupado?: boolean;
  alConfirmar: () => void;
  alCerrar: () => void;
}

export function ConfirmarAccion(p: ConfirmarAccionProps) {
  return (
    <Dialogo abierto={p.abierto} alCerrar={p.alCerrar} titulo={p.titulo}>
      <div className="text-sm">{p.mensaje}</div>
      <div className="mt-6 flex justify-end gap-2">
        <Boton variante="secundario" onClick={p.alCerrar} disabled={p.ocupado}>
          Cancelar
        </Boton>
        <Boton onClick={p.alConfirmar} disabled={p.ocupado}>
          {p.ocupado ? "Procesando…" : p.textoConfirmar}
        </Boton>
      </div>
    </Dialogo>
  );
}
